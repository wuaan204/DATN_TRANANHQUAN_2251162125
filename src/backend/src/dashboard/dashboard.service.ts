// ============================================================
// DashboardService - tổng hợp số liệu cho trang Dashboard bằng 1 lần gọi
// ============================================================
import { Injectable } from '@nestjs/common';
import { calcInactiveDays } from '../common/inactive-days';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  // Gom toàn bộ số liệu dashboard trong một hàm (frontend chỉ cần gọi 1 API)
  async getSummary() {
    // Mốc đầu tuần (thứ 2, 00:00) để đếm số buổi tập được tạo trong tuần
    const startOfWeek = new Date();
    const dayOffset = (startOfWeek.getDay() + 6) % 7;
    startOfWeek.setDate(startOfWeek.getDate() - dayOffset);
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);

    const [
      totalClients,
      activeClients,
      sessionsThisWeek,
      totalInBodyRecords,
      unreadZaloCount,
      activeClientList,
      todaySessions,
      pendingRescheduleCount,
    ] = await Promise.all([
      // Tổng số học viên chưa lưu trữ
      this.prisma.client.count({ where: { isArchived: false } }),

      // Số học viên đang tập
      this.prisma.client.count({
        where: { isArchived: false, status: 'Đang tập' },
      }),

      // Số buổi tập được tạo trong tuần hiện tại
      this.prisma.session.count({
        where: { createdAt: { gte: startOfWeek, lt: endOfWeek } },
      }),

      // Tổng số lần đo InBody
      this.prisma.inBodyRecord.count(),

      // Số khách đang chờ PT trả lời Zalo
      this.prisma.client.count({
        where: { isArchived: false, hasUnreadZalo: true },
      }),

      // Danh sách khách đang tập để tính cảnh báo vắng mặt động
      this.prisma.client.findMany({
        where: { isArchived: false, status: 'Đang tập' },
      }),

      // Các buổi tập hôm nay (không tính buổi đã hủy)
      this.prisma.session.findMany({
        where: { dateLabel: 'Hôm nay', status: { not: 'Đã hủy' } },
        include: { client: { select: { name: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
      }),

      // Số yêu cầu đổi lịch học viên đang chờ PT duyệt
      this.prisma.rescheduleRequest.count({ where: { status: 'PENDING' } }),
    ]);

    // Cảnh báo khách vắng 7 ngày trở lên, sắp xếp lâu nhất lên đầu
    const inactiveClients = activeClientList
      .map((client) => ({
        ...client,
        inactiveDays: calcInactiveDays(client.lastInteractionAt),
      }))
      .filter((client) => client.inactiveDays >= 7)
      .sort((a, b) => b.inactiveDays - a.inactiveDays);

    return {
      totalClients,
      activeClients,
      sessionsThisWeek,
      totalInBodyRecords,
      unreadZaloCount,
      inactiveClients,
      pendingRescheduleCount,
      // Làm phẳng thông tin khách để frontend hiển thị trực tiếp
      todaySessions: todaySessions.map(({ client, ...session }) => ({
        ...session,
        clientName: client.name,
        phone: client.phone,
      })),
    };
  }
}
