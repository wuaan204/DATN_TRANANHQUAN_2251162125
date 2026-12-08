// ============================================================
// ClientPortalService - dữ liệu self-service của học viên
// NGUYÊN TẮC BẢO MẬT: clientId LUÔN lấy từ JWT (req.user.clientId),
// không bao giờ nhận clientId từ query/body để tránh xem dữ liệu người khác.
// ============================================================
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { SendZaloMessageDto } from './dto/send-zalo-message.dto';

@Injectable()
export class ClientPortalService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: lấy clientId của chính người đang đăng nhập -----
  private requireClientId(user: JwtUser): number {
    if (!user.clientId) {
      throw new ForbiddenException('Tài khoản chưa liên kết hồ sơ học viên');
    }
    return user.clientId;
  }

  // Hồ sơ cá nhân + tiến độ gói tập + ghi chú PT gửi cho học viên
  async getProfile(user: JwtUser) {
    const clientId = this.requireClientId(user);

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
      },
    });

    if (!client) {
      throw new NotFoundException('Không tìm thấy hồ sơ học viên');
    }

    // Chỉ lấy ghi chú của buổi tập (bỏ ghi chú trống)
    const sessionNotes = await this.prisma.session.findMany({
      where: { clientId, note: { not: '' } },
      select: {
        id: true,
        dateLabel: true,
        time: true,
        workoutType: true,
        status: true,
        note: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      ...client,
      remainingSessions: Math.max(client.packageTotal - client.packageUsed, 0),
      sessionNotes,
    };
  }

  // Toàn bộ buổi tập của học viên + các yêu cầu đổi lịch đã gửi
  async getSessions(user: JwtUser) {
    const clientId = this.requireClientId(user);

    const sessions = await this.prisma.session.findMany({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
    });

    const rescheduleRequests = await this.prisma.rescheduleRequest.findMany({
      where: { clientId },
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
      orderBy: { createdAt: 'desc' },
    });

    return { sessions, rescheduleRequests };
  }

  // Chỉ số InBody của chính học viên, lần đo mới nhất trước
  async getInbody(user: JwtUser) {
    const clientId = this.requireClientId(user);

    return this.prisma.inBodyRecord.findMany({
      where: { clientId },
      orderBy: { measuredAt: 'desc' },
    });
  }

  // Giả lập Webhook Zalo OA: học viên gửi tin nhắn -> đẩy thẳng vào CRM của PT.
  // Luồng 1 chiều (không phải chat real-time) để phù hợp phạm vi đồ án.
  async sendZaloMessage(user: JwtUser, dto: SendZaloMessageDto) {
    const clientId = this.requireClientId(user);

    // Transaction: cập nhật trạng thái Zalo của học viên + tạo log phải cùng thành công
    await this.prisma.$transaction(async (tx) => {
      // 1. Đánh dấu học viên đang chờ PT trả lời + lưu tin nhắn mới nhất
      await tx.client.update({
        where: { id: clientId },
        data: {
          hasUnreadZalo: true,
          lastZaloMessage: dto.messageText,
          lastZaloTime: 'Vừa xong',
          lastInteractionAt: new Date(),
        },
      });

      // 2. Ghi vào lịch sử tương tác để PT thấy việc cần làm trên Dashboard
      await tx.interactionLog.create({
        data: {
          clientId,
          content: '[Zalo OA - Học viên nhắn]: ' + dto.messageText,
          nextAction: 'Phản hồi tin nhắn Zalo của học viên',
        },
      });
    });

    return {
      success: true,
      message: 'Đã gửi tin nhắn tới hệ thống CRM của PT',
    };
  }
}
