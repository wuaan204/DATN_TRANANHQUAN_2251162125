// ============================================================
// Availability Engine dùng chung cho PT và CLIENT
// Thứ tự ưu tiên khi xét 1 khung giờ:
//   1. Ngày PT nghỉ  -> 2. Ngoài giờ làm việc
//   3. PT chặn giờ   -> 4. Đã có học viên đặt
// ============================================================
import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { UserRole } from '../auth/auth.types';
import { STANDARD_TIME_SLOTS, INACTIVE_SESSION_STATUSES } from './sessions.constants';
import { getSameDayLabels, resolveDateLabel } from './date-utils';

// Chỉ cần 3 bảng này nên dùng được cả PrismaService và transaction client
type PrismaLike = Pick<
  Prisma.TransactionClient,
  'workSchedule' | 'blockedSlot' | 'session'
>;

// Một dòng kết quả cho mỗi khung giờ chuẩn
export type SlotAvailability = {
  time: string;
  dateLabel: string;
  normalizedDate: string;
  dayOfWeek: number;
  isAvailable: boolean;
  unavailableReason: string;
  blockedSlotId: number | null;
  bookedBy: string | null;
  sessionId: number | null;
};

// ============================================================
// Tính trạng thái 7 khung giờ của một ngày.
// excludeSessionId dùng khi đổi lịch để bỏ qua chính buổi đang đổi.
// ============================================================
export async function buildSlotAvailability(
  prisma: PrismaLike,
  dateLabel: string,
  userRole: UserRole,
  excludeSessionId?: number,
): Promise<SlotAvailability[]> {
  // Bước 1: đổi nhãn ngày sang ngày chuẩn DD/MM/YYYY + thứ 0..6
  const { normalizedDate, dayOfWeek } = resolveDateLabel(dateLabel);

  // Bước 2: lấy cấu hình giờ làm, các khung bị chặn và buổi tập đang hoạt động
  const [workSchedule, blockedSlots, activeSessions] = await Promise.all([
    prisma.workSchedule.findUnique({ where: { dayOfWeek } }),
    prisma.blockedSlot.findMany({ where: { normalizedDate } }),
    prisma.session.findMany({
      where: {
        dateLabel: { in: getSameDayLabels(normalizedDate) },
        status: { notIn: INACTIVE_SESSION_STATUSES },
        ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),
      },
      include: { client: { select: { name: true } } },
    }),
  ]);

  // Bước 3: xét từng khung giờ theo đúng thứ tự ưu tiên
  return STANDARD_TIME_SLOTS.map((time) => {
    const blockedSlot =
      blockedSlots.find((item) => item.time === 'ALL') ??
      blockedSlots.find((item) => item.time === time);
    const bookedSession = activeSessions.find((item) => item.time === time);

    // 3.1 PT nghỉ cả ngày hoặc chưa cấu hình thứ này
    if (!workSchedule || !workSchedule.isWorking) {
      return buildResult(time, dateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'PT nghỉ ngày này',
      });
    }

    // 3.2 Khung giờ không nằm trong giờ làm việc của ngày đó
    if (!workSchedule.activeSlots.includes(time)) {
      return buildResult(time, dateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'Ngoài giờ làm việc',
      });
    }

    // 3.3 PT chặn cả ngày ("ALL") hoặc chặn riêng khung giờ này
    if (blockedSlot) {
      return buildResult(time, dateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: blockedSlot.reason || 'PT đã chặn giờ',
        blockedSlotId: blockedSlot.id,
      });
    }

    // 3.4 Đã có buổi tập đang hoạt động chiếm khung giờ
    if (bookedSession) {
      return buildResult(time, dateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'Đã có lịch',
        bookedBy:
          userRole === 'CLIENT' ? 'Đã có lịch' : bookedSession.client.name,
        sessionId: bookedSession.id,
      });
    }

    // 3.5 Còn trống
    return buildResult(time, dateLabel, normalizedDate, dayOfWeek, {
      unavailableReason: '',
    });
  });
}

// Tạo object kết quả với giá trị mặc định cho các field không dùng
function buildResult(
  time: string,
  dateLabel: string,
  normalizedDate: string,
  dayOfWeek: number,
  values: Partial<SlotAvailability>,
): SlotAvailability {
  return {
    time,
    dateLabel,
    normalizedDate,
    dayOfWeek,
    isAvailable: !values.unavailableReason,
    unavailableReason: values.unavailableReason ?? '',
    blockedSlotId: values.blockedSlotId ?? null,
    bookedBy: values.bookedBy ?? null,
    sessionId: values.sessionId ?? null,
  };
}

// ============================================================
// Chặn đặt lịch nếu khung giờ không trống theo Availability Engine.
// Dùng trong create() / reschedule() / tạo yêu cầu đổi lịch.
// ============================================================
export async function assertSlotBookable(
  prisma: PrismaLike,
  dateLabel: string,
  time: string,
  userRole: UserRole,
  excludeSessionId?: number,
): Promise<void> {
  const slots = await buildSlotAvailability(
    prisma,
    dateLabel,
    userRole,
    excludeSessionId,
  );

  const slot = slots.find((item) => item.time === time);
  if (!slot) {
    throw new BadRequestException('Khung giờ không hợp lệ');
  }
  if (slot.isAvailable) {
    return;
  }

  // Giữ thông báo 409 quen thuộc khi khung giờ đã có người đặt
  if (slot.unavailableReason === 'Đã có lịch') {
    throw new ConflictException('Khung giờ này đã có học viên đặt');
  }

  // PT nghỉ / ngoài giờ / bị chặn -> trả đúng lý do để frontend hiển thị
  throw new ConflictException(slot.unavailableReason);
}
