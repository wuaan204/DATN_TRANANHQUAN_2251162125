// ============================================================
// SessionsService - nghiệp vụ lịch tập, điểm danh, đổi lịch
// ============================================================
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UserRole } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CancelSessionDto } from './dto/cancel-session.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { RescheduleSessionDto } from './dto/reschedule-session.dto';
import {
  assertSlotBookable,
  buildSlotAvailability,
} from './slot-availability';

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: tìm buổi tập, ném 404 nếu không có -----
  private async findSessionOrFail(id: number) {
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi tập');
    }
    return session;
  }

  // Danh sách toàn bộ buổi tập kèm thông tin học viên (làm phẳng để frontend dễ dùng)
  async findAll() {
    const sessions = await this.prisma.session.findMany({
      include: {
        client: {
          select: {
            name: true,
            phone: true,
            packageUsed: true,
            packageTotal: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map(({ client, ...session }) => ({
      ...session,
      clientName: client.name,
      phone: client.phone,
      packageUsed: client.packageUsed,
      packageTotal: client.packageTotal,
    }));
  }

  // Kiểm tra 7 khung giờ theo đúng ngày + giờ làm việc + ngày nghỉ + lịch đã đặt.
  // CLIENT chỉ được biết khung giờ đó "đã có lịch", không thấy tên học viên khác.
  async getSlotAvailability(dateLabel = 'Hôm nay', role: UserRole = 'PT') {
    return buildSlotAvailability(this.prisma, dateLabel, role);
  }

  // Tạo buổi tập mới: kiểm tra trùng khung giờ và tự tính tiến độ gói
  async create(dto: CreateSessionDto) {
    const client = await this.prisma.client.findFirst({
      where: { id: dto.clientId, isArchived: false },
    });
    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }

    await assertSlotBookable(this.prisma, dto.dateLabel, dto.time, 'PT');

    // Tiến độ hiển thị = số buổi đã hoàn thành thực tế (client mới sẽ là 0/24)
    const progressText = `Buổi ${client.packageUsed}/${client.packageTotal}`;

    const session = await this.prisma.session.create({
      data: {
        clientId: client.id,
        dateLabel: dto.dateLabel,
        sessionDate: dto.sessionDate ? new Date(dto.sessionDate) : null,
        time: dto.time,
        workoutType: dto.workoutType,
        exercises: dto.exercises ?? [],
        progressText,
        note: dto.note ?? '',
      },
    });

    return {
      ...session,
      clientName: client.name,
      phone: client.phone,
      packageUsed: client.packageUsed,
      packageTotal: client.packageTotal,
    };
  }

  // Hoàn thành buổi tập - dùng interactive transaction để đảm bảo
  // buổi tập và gói của học viên luôn được cập nhật đồng bộ
  async complete(id: number) {
    return this.prisma.$transaction(async (tx) => {
      // Bước 1: lấy buổi tập kèm học viên (chỉ dùng tx trong transaction)
      const session = await tx.session.findUnique({
        where: { id },
        include: { client: true },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }

      // Bước 2: chặn điểm danh trùng
      if (session.status === 'Đã hoàn thành') {
        throw new BadRequestException(
          'Buổi tập này đã được hoàn thành trước đó',
        );
      }

      // Bước 3: tính tiến độ mới của gói trước khi cập nhật buổi tập
      const newPackageUsed = session.client.packageUsed + 1;
      const progressText = `Buổi ${newPackageUsed}/${session.client.packageTotal}`;

      // Bước 4: đánh dấu hoàn thành + cập nhật luôn tiến độ hiển thị "Buổi X/Y"
      const updatedSession = await tx.session.update({
        where: { id },
        data: { status: 'Đã hoàn thành', progressText },
      });

      // Bước 5: đồng bộ progressText cho các buổi chưa hoàn thành còn lại của khách
      await tx.session.updateMany({
        where: {
          clientId: session.clientId,
          id: { not: id },
          status: { in: ['Sắp tới', 'Cần nhắc lịch'] },
        },
        data: { progressText },
      });

      // Bước 6: dùng hết gói thì tự chuyển "Hết hạn"
      const newStatus =
        newPackageUsed >= session.client.packageTotal
          ? 'Hết hạn'
          : session.client.status;

      // Bước 7: cập nhật học viên trong cùng transaction
      const updatedClient = await tx.client.update({
        where: { id: session.clientId },
        data: {
          packageUsed: newPackageUsed,
          status: newStatus,
          lastWorkoutDate: new Date(),
          lastInteractionAt: new Date(),
        },
      });

      return { session: updatedSession, client: updatedClient };
    });
  }

  // Hủy buổi tập / đánh dấu vắng mặt -> khung giờ được trả tự do ngay
  async cancel(id: number, dto: CancelSessionDto) {
    const session = await this.findSessionOrFail(id);

    if (session.status === 'Đã hoàn thành') {
      throw new BadRequestException(
        'Không thể hủy buổi tập đã hoàn thành',
      );
    }

    return this.prisma.session.update({
      where: { id },
      data: { status: dto.status ?? 'Đã hủy' },
    });
  }

  // Nhắc lịch: chuyển "Cần nhắc lịch" -> "Sắp tới" và ghi nhận vừa tương tác
  async remind(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.session.findUnique({ where: { id } });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      if (session.status === 'Đã hoàn thành') {
        throw new BadRequestException(
          'Không thể nhắc lịch buổi tập đã hoàn thành',
        );
      }

      const updated = await tx.session.update({
        where: { id },
        data: { status: 'Sắp tới' },
      });

      await tx.client.update({
        where: { id: session.clientId },
        data: { lastInteractionAt: new Date() },
      });

      return updated;
    });
  }

  // Đổi lịch: kiểm tra khung giờ mới, cập nhật buổi tập + trạng thái Zalo của khách
  async reschedule(id: number, dto: RescheduleSessionDto) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.session.findUnique({
        where: { id },
        include: { client: true },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi tập');
      }
      if (session.status === 'Đã hoàn thành') {
        throw new BadRequestException(
          'Không thể đổi lịch buổi tập đã hoàn thành',
        );
      }

      // Kiểm tra khung giờ mới bằng Availability Engine (bỏ qua chính buổi đang đổi)
      await assertSlotBookable(tx, dto.dateLabel, dto.time, 'PT', id);

      const updatedSession = await tx.session.update({
        where: { id },
        data: {
          dateLabel: dto.dateLabel,
          time: dto.time,
          status: 'Sắp tới',
        },
      });

      // Tin nhắn xác nhận sẵn sàng để PT copy gửi khách qua Zalo
      const confirmationMessage =
        `Chào ${session.client.name}, mình đã kiểm tra lịch trống và đổi buổi tập ` +
        `của bạn sang khung giờ ${dto.time} (${dto.dateLabel}) nhé!`;

      const updatedClient = await tx.client.update({
        where: { id: session.clientId },
        data: {
          hasUnreadZalo: false,
          lastZaloTime: 'Vừa đổi lịch',
          lastZaloMessage: `Đã chốt đổi lịch sang ${dto.time} (${dto.dateLabel})`,
          lastInteractionAt: new Date(),
        },
      });

      return {
        session: updatedSession,
        client: updatedClient,
        confirmationMessage,
      };
    });
  }
}
