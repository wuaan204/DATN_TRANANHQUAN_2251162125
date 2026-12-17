// ============================================================
// ClientPortalService - dữ liệu self-service của học viên
// NGUYÊN TẮC BẢO MẬT: clientId LUÔN lấy từ JWT (req.user.clientId),
// không bao giờ nhận clientId từ query/body để tránh xem dữ liệu người khác.
// ============================================================
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { SendZaloMessageDto } from './dto/send-zalo-message.dto';
import {
  acquireCalendarLock,
  lockClientRow,
} from '../common/transaction-locks';
import { reconcilePendingRescheduleRequests } from '../common/reschedule-validity';
import { SESSION_STATUS } from '../sessions/sessions.constants';

@Injectable()
export class ClientPortalService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: lấy clientId của chính người đang đăng nhập -----
  private requireClientId(user: JwtUser): number {
    if (user.role !== 'CLIENT') {
      throw new ForbiddenException('Chỉ học viên được truy cập khu vực này');
    }
    if (!user.clientId) {
      throw new ForbiddenException('Tài khoản chưa liên kết hồ sơ học viên');
    }
    return user.clientId;
  }

  // Kiểm tra hồ sơ liên kết còn tồn tại và chưa bị lưu trữ ở mọi API học viên
  private async requireActiveClient(user: JwtUser): Promise<number> {
    const clientId = this.requireClientId(user);
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { id: true, isArchived: true },
    });
    if (!client || client.isArchived) {
      throw new ForbiddenException(
        'Hồ sơ học viên không còn hợp lệ hoặc đã bị lưu trữ',
      );
    }
    return clientId;
  }

  // Hồ sơ cá nhân + tiến độ gói tập + ghi chú PT gửi cho học viên
  async getProfile(user: JwtUser) {
    const clientId = await this.requireActiveClient(user);

    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      // Không trả trường note nội bộ của PT
      select: {
        id: true,
        name: true,
        phone: true,
        goal: true,
        status: true,
        packageUsed: true,
        packageTotal: true,
        lastWorkoutDate: true,
        // Trạng thái tin nhắn Zalo gần nhất để học viên biết PT đã tiếp nhận chưa
        hasUnreadZalo: true,
        lastZaloMessage: true,
        lastZaloTime: true,
        zaloRevision: true,
      },
    });

    if (!client) {
      throw new NotFoundException('Không tìm thấy hồ sơ học viên');
    }

    // Chỉ lấy ghi chú của buổi tập (bỏ ghi chú trống)
    const [sessionNotes, scheduledSessions] = await Promise.all([
      this.prisma.session.findMany({
        where: { clientId, note: { not: '' } },
        select: {
          id: true,
          dateLabel: true,
          sessionDateCanonical: true,
          reminderStatus: true,
          time: true,
          workoutType: true,
          status: true,
          note: true,
          createdAt: true,
        },
        orderBy: [{ sessionDateCanonical: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.session.count({
        where: { clientId, status: SESSION_STATUS.SCHEDULED },
      }),
    ]);

    const remainingSessions = Math.max(
      client.packageTotal - client.packageUsed,
      0,
    );
    const availableToBook = Math.max(
      0,
      client.packageTotal - client.packageUsed - scheduledSessions,
    );

    return {
      ...client,
      remainingSessions,
      scheduledSessions,
      availableToBook,
      sessionNotes,
    };
  }

  // Toàn bộ buổi tập của học viên + các yêu cầu đổi lịch đã gửi.
  // Đồng bộ hiệu lực yêu cầu PENDING với /reschedule-requests bằng shared logic.
  async getSessions(user: JwtUser, now: Date = new Date()) {
    const clientId = await this.requireActiveClient(user);

    const requestQueryArgs = {
      where: { clientId },
      include: {
        session: {
          select: {
            id: true,
            clientId: true,
            dateLabel: true,
            sessionDateCanonical: true,
            time: true,
            workoutType: true,
            status: true,
            reminderStatus: true,
          },
        },
      },
      orderBy: [{ requestedDate: 'desc' as const }, { createdAt: 'desc' as const }],
    };

    const result = await this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      const sessions = await tx.session.findMany({
        where: { clientId },
        orderBy: [{ sessionDateCanonical: 'desc' }, { time: 'desc' }],
      });

      let rescheduleRequests = await tx.rescheduleRequest.findMany(
        requestQueryArgs,
      );
      const invalidatedAny = await reconcilePendingRescheduleRequests(
        tx,
        rescheduleRequests,
        now,
        { id: clientId, isArchived: false },
      );
      if (invalidatedAny) {
        rescheduleRequests = await tx.rescheduleRequest.findMany(
          requestQueryArgs,
        );
      }

      return { sessions, rescheduleRequests };
    });

    return result;
  }

  // Chỉ số InBody của chính học viên, lần đo mới nhất trước
  async getInbody(user: JwtUser) {
    const clientId = await this.requireActiveClient(user);

    return this.prisma.inBodyRecord.findMany({
      where: { clientId },
      select: {
        id: true,
        clientId: true,
        measuredAt: true,
        weight: true,
        bodyFat: true,
        muscleMass: true,
        bmi: true,
        note: true,
        createdAt: true,
      },
      orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
    });
  }

  // Học viên gửi yêu cầu liên hệ tới PT (UC-07).
  // Luồng 1 chiều mô phỏng, không phải chat real-time/Zalo OA thật.
  async sendZaloMessage(
    user: JwtUser,
    dto: SendZaloMessageDto,
    now: Date = new Date(),
  ) {
    const clientId = this.requireClientId(user);
    const content = (dto?.messageText ?? '').trim();
    if (!content) {
      throw new BadRequestException('Nội dung tin nhắn không được để trống');
    }

    // Transaction + Client row lock: đồng bộ với lưu trữ và tránh mất zaloRevision
    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, clientId);
      if (!locked) {
        throw new ForbiddenException(
          'Hồ sơ học viên không còn hợp lệ hoặc đã bị lưu trữ',
        );
      }
      const client = await tx.client.findUnique({ where: { id: clientId } });
      if (!client || client.isArchived) {
        throw new ForbiddenException(
          'Hồ sơ học viên không còn hợp lệ hoặc đã bị lưu trữ',
        );
      }
      // Không chặn học viên Tạm nghỉ / Hết hạn gửi yêu cầu liên hệ.

      const saved = await tx.client.update({
        where: { id: clientId },
        data: {
          hasUnreadZalo: true,
          lastZaloMessage: content,
          lastZaloTime: now.toISOString(),
          lastInteractionAt: now,
          zaloRevision: { increment: 1 },
        },
      });

      await tx.interactionLog.create({
        data: {
          clientId,
          content: `[Zalo OA - Học viên nhắn]: ${content}`,
          nextAction: 'Phản hồi tin nhắn Zalo của học viên',
          kind: 'CLIENT_CONTACT',
          eventType: 'CONTACT_SENT',
          createdAt: now,
        },
      });

      return saved;
    });

    return {
      success: true,
      message: 'Đã gửi tin nhắn tới hệ thống CRM của PT',
      zaloRevision: updated.zaloRevision,
      hasUnreadZalo: updated.hasUnreadZalo,
      lastZaloMessage: updated.lastZaloMessage,
      lastZaloTime: updated.lastZaloTime,
    };
  }
}
