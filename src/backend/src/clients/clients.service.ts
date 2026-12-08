// ============================================================
// ClientsService - nghiệp vụ học viên (tầng Service, gọi Prisma trực tiếp)
// ============================================================
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DEFAULT_PASSWORD } from '../common/auth-constants';
import { calcInactiveDays } from '../common/inactive-days';
import {
  DEFAULT_CLIENT_COUNT,
  seedDefaultClients,
} from '../common/seed-data';
import { PrismaService } from '../prisma/prisma.service';
import { BULK_CLIENT_NOTE, buildBulkClients } from './bulk-clients';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ZaloWebhookDto } from './dto/zalo-webhook.dto';

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: gắn inactiveDays (tính động từ lastInteractionAt) -----
  private withInactiveDays<T extends { lastInteractionAt: Date }>(client: T) {
    return {
      ...client,
      inactiveDays: calcInactiveDays(client.lastInteractionAt),
    };
  }

  // ----- Helper: tìm học viên chưa lưu trữ, ném 404 nếu không có -----
  private async findClientOrFail(id: number) {
    const client = await this.prisma.client.findFirst({
      where: { id, isArchived: false },
    });
    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }
    return client;
  }

  // Lấy danh sách học viên chưa lưu trữ:
  // ưu tiên khách đang chờ trả lời Zalo, sau đó mới theo thời gian cập nhật
  async findAll() {
    const clients = await this.prisma.client.findMany({
      where: { isArchived: false },
      orderBy: [{ hasUnreadZalo: 'desc' }, { updatedAt: 'desc' }],
    });

    return clients.map((client) => this.withInactiveDays(client));
  }

  // Chi tiết học viên kèm toàn bộ lịch sử tập luyện / InBody / ghi chú
  async findOne(id: number) {
    const client = await this.prisma.client.findFirst({
      where: { id, isArchived: false },
      include: {
        sessions: { orderBy: { createdAt: 'desc' } },
        inBodyRecords: { orderBy: { measuredAt: 'desc' } },
        interactionLogs: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }

    return this.withInactiveDays(client);
  }

  // Tạo học viên mới - không cho trùng số điện thoại
  async create(dto: CreateClientDto) {
    const existing = await this.prisma.client.findUnique({
      where: { phone: dto.phone },
    });
    if (existing) {
      throw new ConflictException('Số điện thoại đã tồn tại trong hệ thống');
    }

    // Chỉ băm 1 lần cho mật khẩu mặc định của tài khoản học viên
    const passwordHash = await hash(DEFAULT_PASSWORD, 10);

    // Transaction: hồ sơ Client + tài khoản User phải được tạo cùng lúc.
    // Nếu bước tạo User lỗi thì Client cũng được rollback -> không có hồ sơ "mồ côi".
    const client = await this.prisma.$transaction(async (tx) => {
      const created = await tx.client.create({
        data: {
          name: dto.name,
          phone: dto.phone,
          goal: dto.goal,
          packageTotal: dto.packageTotal ?? 24,
          packageUsed: dto.packageUsed ?? 0,
          status: dto.status ?? 'Đang tập',
          note: dto.note ?? '',
        },
      });

      // Cấp tài khoản đăng nhập cho học viên (role = CLIENT, mật khẩu 123456)
      await tx.user.create({
        data: {
          phone: created.phone,
          passwordHash,
          name: created.name,
          role: 'CLIENT',
          clientId: created.id,
        },
      });

      return created;
    });

    return this.withInactiveDays(client);
  }

  // Cập nhật thông tin cơ bản - nếu đổi SĐT thì phải kiểm tra trùng
  async update(id: number, dto: UpdateClientDto) {
    const client = await this.findClientOrFail(id);

    if (dto.phone && dto.phone !== client.phone) {
      const duplicate = await this.prisma.client.findUnique({
        where: { phone: dto.phone },
      });
      if (duplicate) {
        throw new ConflictException('Số điện thoại đã tồn tại trong hệ thống');
      }

      // SĐT là tài khoản đăng nhập -> không được trùng tài khoản của người khác
      const linkedUser = await this.prisma.user.findUnique({
        where: { clientId: id },
      });
      const duplicateUser = await this.prisma.user.findUnique({
        where: { phone: dto.phone },
      });
      if (duplicateUser && duplicateUser.id !== linkedUser?.id) {
        throw new ConflictException('Số điện thoại đã được dùng cho tài khoản khác');
      }
    }

    // Transaction: đổi hồ sơ học viên và tài khoản đăng nhập phải đồng bộ
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.client.update({
        where: { id },
        data: dto,
      });

      // updateMany để an toàn với học viên cũ chưa có tài khoản (không ném lỗi)
      await tx.user.updateMany({
        where: { clientId: id },
        data: {
          ...(dto.phone ? { phone: dto.phone } : {}),
          ...(dto.name ? { name: dto.name } : {}),
        },
      });

      return saved;
    });

    return this.withInactiveDays(updated);
  }

  // Xóa mềm: chỉ đánh dấu isArchived, giữ nguyên lịch sử tập & InBody
  async remove(id: number) {
    await this.findClientOrFail(id);

    await this.prisma.client.update({
      where: { id },
      data: { isArchived: true },
    });

    return { message: 'Đã lưu trữ học viên thành công' };
  }

  // Giả lập webhook Zalo: cập nhật trạng thái chưa đọc + ghi log tin nhắn đến
  async handleZaloWebhook(id: number, dto: ZaloWebhookDto) {
    await this.findClientOrFail(id);

    // Transaction: cập nhật khách và tạo log phải thành công cùng lúc
    const updated = await this.prisma.$transaction(async (tx) => {
      const client = await tx.client.update({
        where: { id },
        data: {
          hasUnreadZalo: true,
          lastZaloMessage: dto.messageText,
          lastZaloTime: 'Vừa xong',
          lastInteractionAt: new Date(),
        },
      });

      await tx.interactionLog.create({
        data: {
          clientId: id,
          content: `Khách nhắn Zalo: ${dto.messageText}`,
          nextAction: '',
        },
      });

      return client;
    });

    return this.withInactiveDays(updated);
  }

  // Đánh dấu PT đã liên hệ khách qua Zalo
  async markZaloContacted(id: number) {
    await this.findClientOrFail(id);

    const updated = await this.prisma.client.update({
      where: { id },
      data: {
        hasUnreadZalo: false,
        lastZaloTime: 'Vừa liên hệ',
        lastInteractionAt: new Date(),
      },
    });

    return this.withInactiveDays(updated);
  }

  // Sinh 500 học viên mẫu để test khả năng xử lý dữ liệu lớn.
  // skipDuplicates dựa trên unique phone nên bấm nhiều lần không bị nhân đôi.
  async seedBulkClients() {
    const result = await this.prisma.client.createMany({
      data: buildBulkClients(500),
      skipDuplicates: true,
    });

    // Cấp tài khoản đăng nhập cho học viên mẫu: băm mật khẩu ĐÚNG 1 LẦN,
    // sau đó createMany một lượt để giữ thao tác seed dưới 2 giây.
    const passwordHash = await hash(DEFAULT_PASSWORD, 10);
    const clientsWithoutUser = await this.prisma.client.findMany({
      where: { note: BULK_CLIENT_NOTE, user: { is: null } },
      select: { id: true, phone: true, name: true },
    });

    if (clientsWithoutUser.length > 0) {
      await this.prisma.user.createMany({
        data: clientsWithoutUser.map((client) => ({
          phone: client.phone,
          passwordHash,
          name: client.name,
          role: 'CLIENT',
          clientId: client.id,
        })),
        skipDuplicates: true,
      });
    }

    const totalClients = await this.prisma.client.count({
      where: { isArchived: false },
    });

    return { inserted: result.count, totalClients };
  }

  // Reset demo: xóa học viên mẫu (theo nhãn note) rồi khôi phục 5 học viên gốc
  async resetDemoData() {
    // Xóa cứng học viên mẫu; quan hệ cascade xóa luôn dữ liệu con của họ
    const deleted = await this.prisma.client.deleteMany({
      where: { note: BULK_CLIENT_NOTE },
    });

    await seedDefaultClients(this.prisma);

    const totalClients = await this.prisma.client.count({
      where: { isArchived: false },
    });

    return {
      deleted: deleted.count,
      restored: DEFAULT_CLIENT_COUNT,
      totalClients,
    };
  }
}
