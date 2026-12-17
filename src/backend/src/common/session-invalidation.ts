// ============================================================
// Helper dùng chung: đóng các yêu cầu đổi lịch PENDING của một buổi tập.
// Phải được gọi trong cùng transaction với thao tác thay đổi Session.
// ============================================================
import type { Prisma } from '@prisma/client';

export async function invalidatePendingRescheduleRequests(
  tx: Prisma.TransactionClient,
  sessionId: number,
  reason: string,
  now: Date = new Date(),
): Promise<number> {
  const result = await tx.rescheduleRequest.updateMany({
    where: { sessionId, status: 'PENDING' },
    data: {
      status: 'INVALIDATED',
      invalidatedAt: now,
      invalidatedReason: reason,
    },
  });
  return result.count;
}

// Đóng đúng một yêu cầu PENDING; dùng conditional update để tránh ghi đè
// yêu cầu đã được xử lý bởi thao tác đồng thời.
export async function invalidatePendingRescheduleRequestById(
  tx: Prisma.TransactionClient,
  requestId: number,
  reason: string,
  now: Date = new Date(),
): Promise<boolean> {
  const result = await tx.rescheduleRequest.updateMany({
    where: { id: requestId, status: 'PENDING' },
    data: {
      status: 'INVALIDATED',
      invalidatedAt: now,
      invalidatedReason: reason,
    },
  });
  return result.count === 1;
}

// Đóng toàn bộ yêu cầu PENDING của một học viên (dùng khi lưu trữ hồ sơ).
export async function invalidatePendingRescheduleRequestsByClient(
  tx: Prisma.TransactionClient,
  clientId: number,
  reason: string,
  now: Date = new Date(),
): Promise<number> {
  const result = await tx.rescheduleRequest.updateMany({
    where: { clientId, status: 'PENDING' },
    data: {
      status: 'INVALIDATED',
      invalidatedAt: now,
      invalidatedReason: reason,
    },
  });
  return result.count;
}
