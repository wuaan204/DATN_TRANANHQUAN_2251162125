// ============================================================
// DashboardService - tổng hợp số liệu cho trang Dashboard bằng 1 lần gọi
// Phase 5: D11 (ngày bắt đầu theo dõi), D12 (zaloRevision), shared reschedule-validity.
// ============================================================
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { calcInactiveDaysFromWorkout } from '../common/inactive-days';
import { acquireCalendarLock } from '../common/transaction-locks';
import { reconcilePendingRescheduleRequests } from '../common/reschedule-validity';
import {
  getVietnamTodayYmd,
  getVietnamWeekRangeYmd,
  toPrismaDate,
} from '../sessions/date-utils';
import { SESSION_STATUS } from '../sessions/sessions.constants';

type DashboardClient = {
  id: number;
  name: string;
  phone: string;
  lastWorkoutDate: Date | null;
  createdAt: Date;
  lastInteractionAt: Date;
  lastZaloMessage: string;
  lastZaloTime: string;
  zaloRevision: number;
  hasUnreadZalo: boolean;
  status: string;
};

function zaloSortTimestamp(client: {
  lastZaloTime?: string | null;
  lastInteractionAt?: Date | string | null;
}): number {
  const text = String(client.lastZaloTime ?? '').trim();
  if (text) {
    const parsed = Date.parse(text);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const fallback = client.lastInteractionAt
    ? new Date(client.lastInteractionAt).getTime()
    : 0;
  return Number.isNaN(fallback) ? 0 : fallback;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  // Đếm yêu cầu đổi lịch PENDING còn hiệu lực bằng shared validity logic
  private async getValidPendingRescheduleCount(now: Date): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      await acquireCalendarLock(tx);

      // Đọc riêng từng bảng thay vì include quan hệ bắt buộc để không lỗi
      // inconsistent result nếu dữ liệu con bị xóa đồng thời (rollback test/cleanup).
      const pending = await tx.rescheduleRequest.findMany({
        where: { status: 'PENDING' },
        select: {
          id: true,
          sessionId: true,
          clientId: true,
          status: true,
          requestedDate: true,
          requestedTime: true,
          originalSessionDate: true,
          originalTime: true,
        },
      });
      if (pending.length === 0) return 0;

      const sessionIds = [...new Set(pending.map((item) => item.sessionId))];
      const clientIds = [...new Set(pending.map((item) => item.clientId))];
      const sessions = await tx.session.findMany({
        where: { id: { in: sessionIds } },
        select: {
          id: true,
          clientId: true,
          status: true,
          sessionDateCanonical: true,
          time: true,
        },
      });
      const clients = await tx.client.findMany({
        where: { id: { in: clientIds } },
        select: { id: true, isArchived: true },
      });
      const sessionById = new Map(sessions.map((item) => [item.id, item]));
      const clientById = new Map(clients.map((item) => [item.id, item]));
      const pendingWithRelations = pending.map((item) => ({
        ...item,
        session: sessionById.get(item.sessionId) ?? null,
        client: clientById.get(item.clientId) ?? null,
      }));

      const invalidatedAny = await reconcilePendingRescheduleRequests(
        tx,
        pendingWithRelations,
        now,
      );
      if (!invalidatedAny) return pendingWithRelations.length;
      return tx.rescheduleRequest.count({ where: { status: 'PENDING' } });
    });
  }

  // Gom toàn bộ số liệu dashboard trong một hàm (frontend chỉ cần gọi 1 API)
  async getSummary(now: Date = new Date()) {
    // Tuần hiện tại theo giờ Việt Nam: thứ Hai -> Chủ nhật, dùng ngày tập thực tế.
    const todayYmd = getVietnamTodayYmd(now);
    const { startYmd, endYmd } = getVietnamWeekRangeYmd(now);
    const startOfWeek = toPrismaDate(startYmd);
    const endOfWeek = toPrismaDate(endYmd);
    const todayDate = toPrismaDate(todayYmd);

    const [
      totalClients,
      activeClients,
      pausedClients,
      expiredClients,
      sessionsThisWeek,
      totalInBodyRecords,
      activeClientList,
      unreadZaloClients,
      todaySessions,
      pendingRescheduleCount,
    ] = await Promise.all([
      // Tổng số học viên chưa lưu trữ
      this.prisma.client.count({ where: { isArchived: false } }),

      // Số học viên đang tập
      this.prisma.client.count({
        where: { isArchived: false, status: 'Đang tập' },
      }),

      // Các trạng thái khác cũng chỉ tính hồ sơ chưa lưu trữ
      this.prisma.client.count({
        where: { isArchived: false, status: 'Tạm nghỉ' },
      }),
      this.prisma.client.count({
        where: { isArchived: false, status: 'Hết hạn' },
      }),

      // Số buổi tập trong tuần: theo ngày tập thực tế, không tính buổi Đã hủy
      this.prisma.session.count({
        where: {
          sessionDateCanonical: { gte: startOfWeek, lt: endOfWeek },
          status: { not: SESSION_STATUS.CANCELLED },
        },
      }),

      // Tổng số lần đo InBody chỉ tính học viên chưa lưu trữ
      this.prisma.inBodyRecord.count({
        where: { client: { isArchived: false } },
      }),

      // Danh sách khách đang tập để tính cảnh báo chưa tập động
      this.prisma.client.findMany({
        where: { isArchived: false, status: 'Đang tập' },
      }),

      // Yêu cầu liên hệ đang chờ: chỉ hồ sơ chưa lưu trữ có hasUnreadZalo
      this.prisma.client.findMany({
        where: { isArchived: false, hasUnreadZalo: true },
      }),

      // Các buổi tập hôm nay theo ngày chuẩn (không tính buổi Đã hủy)
      this.prisma.session.findMany({
        where: {
          sessionDateCanonical: todayDate,
          status: { not: SESSION_STATUS.CANCELLED },
        },
        orderBy: { time: 'asc' },
      }),

      // Chỉ đếm yêu cầu PENDING còn hiệu lực (reconcile bằng shared logic)
      this.getValidPendingRescheduleCount(now),
    ]);

    // Cảnh báo học viên chưa tập >= 7 ngày:
    // dùng lastWorkoutDate nếu đã có lịch sử hoàn thành, nếu chưa từng tập dùng createdAt.
    const inactiveClients = activeClientList
      .map((client: DashboardClient) => ({
        ...client,
        inactiveDays: calcInactiveDaysFromWorkout(
          client.lastWorkoutDate,
          client.createdAt,
          now,
        ),
      }))
      .filter((client) => client.inactiveDays >= 7)
      .sort((a, b) => {
        if (b.inactiveDays !== a.inactiveDays) {
          return b.inactiveDays - a.inactiveDays;
        }
        return a.id - b.id;
      });

    const contactRequests = [...unreadZaloClients]
      .sort((a, b) => {
        const timeDiff = zaloSortTimestamp(b) - zaloSortTimestamp(a);
        if (timeDiff !== 0) return timeDiff;
        return b.id - a.id;
      })
      .map((client) => ({
        id: client.id,
        name: client.name,
        phone: client.phone,
        status: client.status,
        hasUnreadZalo: client.hasUnreadZalo,
        lastZaloMessage: client.lastZaloMessage,
        lastZaloTime: client.lastZaloTime,
        lastInteractionAt: client.lastInteractionAt,
        zaloRevision: client.zaloRevision,
      }));

    return {
      totalClients,
      activeClients,
      pausedClients,
      expiredClients,
      sessionsThisWeek,
      totalInBodyRecords,
      unreadZaloCount: unreadZaloClients.length,
      unreadZaloClients: contactRequests,
      contactRequests,
      inactiveClients,
      pendingRescheduleCount,
      // Làm phẳng thông tin khách để frontend hiển thị trực tiếp.
      // Tra client riêng để tránh include bắt buộc bị lỗi khi cleanup đồng thời.
      todaySessions: await this.attachTodaySessionClients(todaySessions),
    };
  }

  private async attachTodaySessionClients(
    sessions: Array<{
      clientId: number;
      [key: string]: unknown;
    }>,
  ) {
    if (sessions.length === 0) return [];
    const clients = await this.prisma.client.findMany({
      where: { id: { in: [...new Set(sessions.map((s) => s.clientId))] } },
      select: { id: true, name: true, phone: true },
    });
    const clientById = new Map(clients.map((item) => [item.id, item]));
    return sessions
      .map((session) => {
        const client = clientById.get(session.clientId);
        if (!client) return null;
        return {
          ...session,
          clientName: client.name,
          phone: client.phone,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }
}
