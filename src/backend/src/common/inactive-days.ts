// ============================================================
// Helper dùng chung: tính số ngày chưa tập / chưa tương tác
// ============================================================
import {
  fromPrismaDate,
  getVietnamDateFromInstant,
  getVietnamTodayYmd,
} from '../sessions/date-utils';

const MS_PER_DAY = 86_400_000;

// Giữ hàm cũ cho tương thích: tính số ngày kể từ một mốc thời gian
export function calcInactiveDays(lastInteractionAt: Date | string): number {
  const elapsedMs = Date.now() - new Date(lastInteractionAt).getTime();
  return Math.max(0, Math.floor(elapsedMs / MS_PER_DAY));
}

function ymdToUtcMs(ymd: string): number {
  const [year, month, day] = ymd.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

// Số ngày nghiệp vụ (theo lịch Việt Nam) kể từ lần tập gần nhất.
// - Đã từng hoàn thành buổi: dùng lastWorkoutDate.
// - Chưa từng hoàn thành: dùng ngày bắt đầu theo dõi (createdAt - D11).
// Không dùng lastInteractionAt vì ghi chú/xác nhận liên hệ không phải là tập luyện.
export function calcInactiveDaysFromWorkout(
  lastWorkoutDate: Date | string | null | undefined,
  createdAt: Date | string,
  now: Date = new Date(),
): number {
  const sourceYmd = lastWorkoutDate
    ? fromPrismaDate(lastWorkoutDate)
    : getVietnamDateFromInstant(createdAt);
  if (!sourceYmd) return 0;
  const todayYmd = getVietnamTodayYmd(now);
  const diff = Math.floor(
    (ymdToUtcMs(todayYmd) - ymdToUtcMs(sourceYmd)) / MS_PER_DAY,
  );
  return Math.max(0, diff);
}
