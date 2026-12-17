// ============================================================
// Availability Engine dùng chung cho PT và CLIENT
// Thứ tự kiểm tra:
//   1. Ngày/giờ hợp lệ và chưa qua
//   2. Ngày PT nghỉ
//   3. Ngoài khung giờ làm việc
//   4. Khung giờ bị chặn
//   5. Đang có buổi tập Sắp tới chiếm chỗ
//   6. Khả dụng
// ============================================================
import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { UserRole } from '../auth/auth.types';
import {
  INACTIVE_SESSION_STATUSES,
  STANDARD_TIME_SLOTS,
} from './sessions.constants';
import {
  formatDisplayDateLabel,
  getSlotDateRange,
  resolveBusinessDate,
  toPrismaDate,
} from './date-utils';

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
// now tùy chọn giúp test dùng clock cố định.
// ============================================================
export async function buildSlotAvailability(
  prisma: PrismaLike,
  dateLabel: string,
  userRole: UserRole,
  excludeSessionId?: number,
  now: Date = new Date(),
): Promise<SlotAvailability[]> {
  // Bước 1: quy đổi input ngày thành ngày tuyệt đối chuẩn (YYYY-MM-DD)
  const { ymd, normalizedDate, dayOfWeek } = resolveBusinessDate(
    dateLabel,
    now,
  );
  const canonicalDate = toPrismaDate(ymd);
  const displayDateLabel = formatDisplayDateLabel(ymd, now);

  // Bước 2: lấy cấu hình giờ làm, khung bị chặn và các buổi đang chiếm khung
  // (Sắp tới hoặc Đã hoàn thành); chỉ buổi Đã hủy/Vắng mặt không chiếm khung.
  const [workSchedule, blockedSlots, activeSessions] = await Promise.all([
    prisma.workSchedule.findUnique({ where: { dayOfWeek } }),
    prisma.blockedSlot.findMany({ where: { blockedDate: canonicalDate } }),
    prisma.session.findMany({
      where: {
        sessionDateCanonical: canonicalDate,
        status: { notIn: [...INACTIVE_SESSION_STATUSES] },
        ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),
      },
      include: { client: { select: { name: true } } },
    }),
  ]);

  // Bước 3: xét từng khung giờ theo đúng thứ tự ưu tiên
  return STANDARD_TIME_SLOTS.map((time) => {
    const timeRange = getSlotDateRange(ymd, time);

    // 3.0 Ngày/giờ đã qua hoặc đã bắt đầu
    if (timeRange.start.getTime() <= now.getTime()) {
      return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'Thời gian đã qua',
      });
    }

    const blockedSlot =
      blockedSlots.find((item) => item.time === 'ALL') ??
      blockedSlots.find((item) => item.time === time);
    const bookedSession = activeSessions.find((item) => item.time === time);

    // 3.1 PT nghỉ cả ngày hoặc chưa cấu hình thứ này
    if (!workSchedule || !workSchedule.isWorking) {
      return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'PT nghỉ ngày này',
      });
    }

    // 3.2 Khung giờ không nằm trong giờ làm việc của ngày đó
    if (!workSchedule.activeSlots.includes(time)) {
      return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'Ngoài giờ làm việc',
      });
    }

    // 3.3 PT chặn cả ngày ("ALL") hoặc chặn riêng khung giờ này
    if (blockedSlot) {
      if (userRole === 'CLIENT') {
        return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
          unavailableReason: 'PT đã chặn giờ',
          // Không lộ ID/lý do nội bộ cho CLIENT
          blockedSlotId: null,
        });
      }
      return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: blockedSlot.reason || 'PT đã chặn giờ',
        blockedSlotId: blockedSlot.id,
      });
    }

    // 3.4 Đã có buổi tập chiếm khung giờ (Sắp tới hoặc Đã hoàn thành)
    if (bookedSession) {
      if (userRole === 'CLIENT') {
        return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
          unavailableReason: 'Đã có lịch',
          bookedBy: 'Đã có lịch',
          // Không lộ ID/tên học viên khác cho CLIENT
          sessionId: null,
        });
      }
      return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
        unavailableReason: 'Đã có lịch',
        bookedBy: bookedSession.client.name,
        sessionId: bookedSession.id,
      });
    }

    // 3.5 Còn trống
    return buildResult(time, displayDateLabel, normalizedDate, dayOfWeek, {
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
  now: Date = new Date(),
): Promise<void> {
  const slots = await buildSlotAvailability(
    prisma,
    dateLabel,
    userRole,
    excludeSessionId,
    now,
  );

  const slot = slots.find((item) => item.time === time);
  if (!slot) {
    throw new BadRequestException('Khung giờ không hợp lệ');
  }
  if (slot.isAvailable) {
    return;
  }

  if (slot.unavailableReason === 'Thời gian đã qua') {
    throw new BadRequestException('Thời gian đã qua');
  }

  // Giữ thông báo 409 quen thuộc khi khung giờ đã có người đặt
  if (slot.unavailableReason === 'Đã có lịch') {
    throw new ConflictException('Khung giờ này đã có học viên đặt');
  }

  // PT nghỉ / ngoài giờ / bị chặn -> trả đúng lý do (CLIENT chỉ nhận lý do an toàn)
  throw new ConflictException(slot.unavailableReason);
}
