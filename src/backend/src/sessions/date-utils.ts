// ============================================================
// Helper ngày giờ theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)
// Mọi so sánh ngày trong hệ thống dùng chuỗi "DD/MM/YYYY" để tránh
// lệch ngày do server chạy ở múi giờ khác.
// ============================================================
import { BadRequestException } from '@nestjs/common';

// Việt Nam không có giờ mùa hè (DST) nên cộng cố định 7 giờ là chính xác
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Nhãn thứ theo đúng quy ước JS Date.getDay(): 0 = CN, 1 = T2 ... 6 = T7
export const DAY_LABELS: Record<number, string> = {
  0: 'CN',
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

export type ResolvedDateLabel = {
  // Ngày chuẩn để lưu / so sánh: "DD/MM/YYYY"
  normalizedDate: string;
  // Thứ của đúng ngày đó: 0..6
  dayOfWeek: number;
  dayLabel: string;
};

// Tách năm / tháng / ngày theo giờ Việt Nam từ một mốc thời gian bất kỳ
function getVietnamParts(baseDate: Date) {
  const shifted = new Date(baseDate.getTime() + VIETNAM_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

// Ghép 3 số thành chuỗi "DD/MM/YYYY" (luôn đủ 2 chữ số cho ngày/tháng)
function formatDisplayDate(year: number, month: number, day: number): string {
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${dd}/${mm}/${year}`;
}

// Lấy ngày hôm nay theo giờ Việt Nam dạng "DD/MM/YYYY"
export function getVietnamToday(): string {
  const { year, month, day } = getVietnamParts(new Date());
  return formatDisplayDate(year, month, day);
}

// Lấy ngày mai theo giờ Việt Nam dạng "DD/MM/YYYY"
export function getVietnamTomorrow(): string {
  const { year, month, day } = getVietnamParts(
    new Date(Date.now() + ONE_DAY_MS),
  );
  return formatDisplayDate(year, month, day);
}

// Tính thứ (0..6) từ một ngày dương lịch đã biết.
// Dùng Date.UTC để không bị ảnh hưởng bởi múi giờ của server.
function getDayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// Kiểm tra ngày có thật (chặn 31/02/2026, 00/01/2026, tháng 13...)
function assertRealDate(year: number, month: number, day: number): void {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  if (!isReal) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
}

// ============================================================
// Hàm trung tâm: đổi "Hôm nay" | "Ngày mai" | "DD/MM/YYYY"
// thành { normalizedDate, dayOfWeek, dayLabel } theo giờ Việt Nam.
// Nhờ vậy chặn "03/12/2026" sẽ khớp cả khi người dùng chọn "Ngày mai".
// ============================================================
export function resolveDateLabel(dateLabel: string): ResolvedDateLabel {
  const label = (dateLabel ?? '').trim();

  // 1) Nhãn tương đối "Hôm nay"
  if (label === 'Hôm nay') {
    return buildResult(getVietnamToday());
  }

  // 2) Nhãn tương đối "Ngày mai"
  if (label === 'Ngày mai') {
    return buildResult(getVietnamTomorrow());
  }

  // 3) Ngày cụ thể "DD/MM/YYYY"
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label);
  if (!match) {
    throw new BadRequestException(
      'Nhãn ngày phải là "Hôm nay", "Ngày mai" hoặc "DD/MM/YYYY"',
    );
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  assertRealDate(year, month, day);

  return buildResult(formatDisplayDate(year, month, day));
}

// Từ chuỗi "DD/MM/YYYY" đã chuẩn hóa -> tính thứ và nhãn thứ
function buildResult(normalizedDate: string): ResolvedDateLabel {
  const [day, month, year] = normalizedDate.split('/').map(Number);
  const dayOfWeek = getDayOfWeek(year, month, day);

  return {
    normalizedDate,
    dayOfWeek,
    dayLabel: DAY_LABELS[dayOfWeek],
  };
}

// Các nhãn dateLabel có thể cùng trỏ tới một ngày cụ thể.
// Ví dụ hôm nay là 03/12/2026 -> ["03/12/2026", "Hôm nay"]
// và nếu 04/12/2026 là ngày mai -> ["04/12/2026", "Ngày mai"].
export function getSameDayLabels(normalizedDate: string): string[] {
  const labels = [normalizedDate];

  if (normalizedDate === getVietnamToday()) {
    labels.push('Hôm nay');
  }
  if (normalizedDate === getVietnamTomorrow()) {
    labels.push('Ngày mai');
  }

  return labels;
}
