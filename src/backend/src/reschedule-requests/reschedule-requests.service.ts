// ============================================================
// RescheduleRequestsService - luồng học viên xin đổi lịch, PT duyệt
// Vòng đời: PENDING -> APPROVED (đổi lịch thật) | REJECTED
// ============================================================
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { assertSlotBookable } from '../sessions/slot-availability';
import { CreateRescheduleRequestDto } from './dto/create-reschedule-request.dto';
import { ResolveRescheduleRequestDto } from './dto/resolve-reschedule-request.dto';

// Hai trạng thái buổi tập không còn được phép xin đổi lịch
const CLOSED_SESSION_STATUSES = ['Đã hoàn thành', 'Đã hủy'];

@Injectable()
export class RescheduleRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: lấy clientId từ JWT (không tin clientId do client gửi) -----
  private requireClientId(user: JwtUser): number {
    if (!user.clientId) {
      throw new ForbiddenException('Tài khoản chưa liên kết hồ sơ học viên');
    }
    return user.clientId;
  }

  // ----- CLIENT: gửi yêu cầu đổi lịch cho buổi tập của chính mình -----
  async create(user: JwtUser, dto: CreateRescheduleRequestDto) {
    const clientId = this.requireClientId(user);

    const session = await this.prisma.session.findUnique({
      where: { id: dto.sessionId },
    });

    // Không tìm thấy HOẶC buổi tập của người khác -> cùng trả 404 để không lộ dữ liệu
    if (!session || session.clientId !== clientId) {
      throw new NotFoundException('Không tìm thấy buổi tập');
    }

    if (CLOSED_SESSION_STATUSES.includes(session.status)) {
      throw new BadRequestException(
        'Không thể đổi lịch buổi tập đã hoàn thành hoặc đã hủy',
      );
    }

    // Kiểm tra khung giờ mong muốn bằng Availability Engine
    // (bỏ qua chính buổi tập đang đổi)
    await assertSlotBookable(
      this.prisma,
      dto.requestedDateLabel,
      dto.requestedTime,
      'CLIENT',
      session.id,
    );

    return this.prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: dto.requestedDateLabel,
        requestedTime: dto.requestedTime,
        reason: dto.reason ?? '',
        status: 'PENDING',
      },
      include: {
        session: {
          select: {
            id: true,
            dateLabel: true,
            time: true,
            workoutType: true,
            status: true,
          },
        },
      },
    });
  }

  // ----- Danh sách yêu cầu: PT thấy tất cả, CLIENT chỉ thấy của mình -----
  async findAll(user: JwtUser) {
    const where = user.role === 'CLIENT' ? { clientId: this.requireClientId(user) } : {};

    const requests = await this.prisma.rescheduleRequest.findMany({
      where,
      include: {
        client: { select: { id: true, name: true, phone: true } },
        session: {
          select: {
            id: true,
            dateLabel: true,
            time: true,
            workoutType: true,
            status: true,
          },
        },
      },
    });

    // PENDING lên đầu, sau đó mới nhất trước
    return requests.sort((a, b) => {
      const aPending = a.status === 'PENDING';
      const bPending = b.status === 'PENDING';
      if (aPending !== bPending) {
        return aPending ? -1 : 1;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  // ----- PT duyệt: đổi lịch thật trong 1 transaction nguyên tử -----
  async approve(id: number, dto: ResolveRescheduleRequestDto) {
    return this.prisma.$transaction(async (tx) => {
      // Bước 1: lấy yêu cầu + buổi tập ngay trong transaction
      const request = await tx.rescheduleRequest.findUnique({
        where: { id },
        include: { session: true },
      });
      if (!request) {
        throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
      }
      if (request.status !== 'PENDING') {
        throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
      }

      // Bước 2: kiểm tra lại khung giờ (có thể PT vừa chặn hoặc client khác vừa đặt)
      await assertSlotBookable(
        tx,
        request.requestedDateLabel,
        request.requestedTime,
        'PT',
        request.sessionId,
      );

      // Bước 3: dời buổi tập sang khung giờ được duyệt
      const updatedSession = await tx.session.update({
        where: { id: request.sessionId },
        data: {
          dateLabel: request.requestedDateLabel,
          time: request.requestedTime,
          status: 'Sắp tới',
        },
      });

      // Bước 4: chốt trạng thái yêu cầu
      const updatedRequest = await tx.rescheduleRequest.update({
        where: { id },
        data: {
          status: 'APPROVED',
          ptNote: dto.ptNote ?? '',
        },
      });

      // Bước 5: đồng bộ trạng thái Zalo CRM của học viên
      await tx.client.update({
        where: { id: request.clientId },
        data: {
          hasUnreadZalo: false,
          lastInteractionAt: new Date(),
          lastZaloTime: 'Đã duyệt đổi lịch',
          lastZaloMessage:
            'PT đã duyệt đổi lịch sang ' +
            request.requestedTime +
            ' (' +
            request.requestedDateLabel +
            ')',
        },
      });

      // Bước 6: ghi lịch sử tương tác để PT tra cứu lại
      await tx.interactionLog.create({
        data: {
          clientId: request.clientId,
          content: `PT đã duyệt đổi lịch buổi tập sang ${request.requestedTime} (${request.requestedDateLabel})`,
          nextAction: '',
        },
      });

      return { request: updatedRequest, session: updatedSession };
    });
  }

  // ----- PT từ chối: giữ nguyên lịch cũ, lưu ghi chú phản hồi -----
  async reject(id: number, dto: ResolveRescheduleRequestDto) {
    const request = await this.prisma.rescheduleRequest.findUnique({
      where: { id },
    });
    if (!request) {
      throw new NotFoundException('Không tìm thấy yêu cầu đổi lịch');
    }
    if (request.status !== 'PENDING') {
      throw new BadRequestException('Yêu cầu này đã được xử lý trước đó');
    }

    return this.prisma.rescheduleRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        ptNote: dto.ptNote ?? '',
      },
    });
  }
}
