// ============================================================
// Shared validity / invalidation logic cho yêu cầu đổi lịch PENDING.
// Dùng chung cho /reschedule-requests và /client-portal/sessions để
// không duy trì hai bộ quy tắc kiểm tra hiệu lực khác nhau.
// ============================================================
import type { Prisma } from '@prisma/client';
import { fromPrismaDate, getSlotDateRange } from '../sessions/date-utils';
import { SESSION_STATUS } from '../sessions/sessions.constants';
import { invalidatePendingRescheduleRequestById } from './session-invalidation';

export type RescheduleRequestLike = {
  id: number;
  clientId: number;
  status: string;
  requestedDate: Date | null;
  requestedTime: string;
  originalSessionDate: Date | null;
  originalTime: string | null;
};

export type RescheduleSessionLike = {
  id: number;
  clientId: number;
  status: string;
  sessionDateCanonical: Date | null;
  time: string;
};

export type RescheduleClientLike = {
  id: number;
  isArchived: boolean;
};

// Trả lý do yêu cầu PENDING không còn hiệu lực; null nếu vẫn hợp lệ.
export function getRescheduleRequestInvalidReason(
  request: Pick<
    RescheduleRequestLike,
    | 'clientId'
    | 'requestedDate'
    | 'requestedTime'
    | 'originalSessionDate'
    | 'originalTime'
  >,
  session: RescheduleSessionLike | null,
  client: RescheduleClientLike | null,
  now: Date,
): string | null {
  if (!client) {
    return 'Không tìm thấy hồ sơ học viên';
  }
  if (client.isArchived) {
    return 'Học viên đã bị lưu trữ';
  }
  if (!session) {
    return 'Buổi tập gốc không còn tồn tại';
  }
  if (session.clientId !== request.clientId) {
    return 'Buổi tập gốc không còn thuộc học viên';
  }
  if (session.status !== SESSION_STATUS.SCHEDULED) {
    return 'Buổi tập gốc không còn ở trạng thái Sắp tới';
  }

  const currentYmd = fromPrismaDate(session.sessionDateCanonical);
  const originalYmd = fromPrismaDate(request.originalSessionDate);
  if (
    !currentYmd ||
    !originalYmd ||
    !request.originalTime ||
    currentYmd !== originalYmd ||
    session.time !== request.originalTime
  ) {
    return 'Buổi tập gốc đã thay đổi so với thời điểm gửi yêu cầu';
  }

  let originalRange;
  try {
    originalRange = getSlotDateRange(originalYmd, request.originalTime);
  } catch {
    return 'Buổi tập gốc chưa có khung giờ hợp lệ';
  }
  if (now.getTime() >= originalRange.start.getTime()) {
    return 'Buổi tập gốc đã bắt đầu';
  }

  const requestedYmd = fromPrismaDate(request.requestedDate);
  if (!requestedYmd || !request.requestedTime) {
    return 'Ngày giờ mong muốn không hợp lệ';
  }
  try {
    const requestedRange = getSlotDateRange(
      requestedYmd,
      request.requestedTime,
    );
    if (now.getTime() >= requestedRange.start.getTime()) {
      return 'Ngày giờ mong muốn đã qua';
    }
  } catch {
    return 'Ngày giờ mong muốn không hợp lệ';
  }

  return null;
}

// Kiểm tra và lưu bền vững INVALIDATED cho các yêu cầu PENDING hết hiệu lực.
// Phải được gọi trong transaction đã có calendar lock.
export async function reconcilePendingRescheduleRequests(
  tx: Prisma.TransactionClient,
  requests: Array<
    RescheduleRequestLike & {
      session?: RescheduleSessionLike | null;
      client?: RescheduleClientLike | null;
    }
  >,
  now: Date,
  fallbackClient?: RescheduleClientLike | null,
): Promise<boolean> {
  let invalidatedAny = false;
  for (const request of requests) {
    if (request.status !== 'PENDING') continue;
    const reason = getRescheduleRequestInvalidReason(
      request,
      request.session ?? null,
      request.client ?? fallbackClient ?? null,
      now,
    );
    if (!reason) continue;
    const changed = await invalidatePendingRescheduleRequestById(
      tx,
      request.id,
      reason,
      now,
    );
    if (changed) invalidatedAny = true;
  }
  return invalidatedAny;
}
