// ============================================================
// Helper ngày giờ dùng chung theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)
// - Ngày nghiệp vụ chuẩn lưu dạng PostgreSQL DATE / chuỗi YYYY-MM-DD.
// - "Hôm nay"/"Ngày mai" chỉ là input/display, được quy đổi ngay khi tiếp nhận.
// - Không dùng new Date("YYYY-MM-DD") hoặc getDate()/getMonth() local cho ngày DATE.
// ============================================================
import { BadRequestException } from '@nestjs/common';

// Việt Nam không có giờ mùa hè (DST) nên cộng cố định 7 giờ là chính xác
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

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
  // Ngày hiển thị / legacy: "DD/MM/YYYY"
  normalizedDate: string;
  // Thứ của đúng ngày đó: 0..6
  dayOfWeek: number;
  dayLabel: string;
};

export type ResolvedBusinessDate = ResolvedDateLabel & {
  // Ngày tuyệt đối chuẩn: "YYYY-MM-DD"
  ymd: string;
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

// Ghép 3 số thành chuỗi "DD/MM/YYYY" (luôn đủ 2 chữ số cho ngày/tháng)
function formatDisplayDate(year: number, month: number, day: number): string {
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

// Ghép 3 số thành chuỗi "YYYY-MM-DD"
function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

// Tách năm / tháng / ngày theo giờ Việt Nam từ một mốc thời gian bất kỳ
function getVietnamParts(baseDate: Date) {
  const shifted = new Date(baseDate.getTime() + VIETNAM_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Kiểm tra ngày dương lịch có thật (chặn 31/02/2026, 00/01/2026, tháng 13...)
function assertRealDate(year: number, month: number, day: number): void {
  if (!isRealDate(year, month, day)) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
}

// Tính thứ (0..6) từ một ngày dương lịch đã biết.
// Dùng Date.UTC để không bị ảnh hưởng bởi múi giờ của server.
function getDayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// Lấy ngày hôm nay theo giờ Việt Nam dạng "YYYY-MM-DD".
// Tham số now tùy chọn giúp test dùng clock cố định.
export function getVietnamTodayYmd(now: Date = new Date()): string {
  const { year, month, day } = getVietnamParts(now);
  return formatYmd(year, month, day);
}

// Lấy ngày hôm nay theo giờ Việt Nam dạng "DD/MM/YYYY" (tương thích API cũ).
export function getVietnamToday(now: Date = new Date()): string {
  return ymdToDisplayDate(getVietnamTodayYmd(now));
}

// Cộng/trừ số ngày trên chuỗi YYYY-MM-DD, không phụ thuộc múi giờ thiết bị.
export function addDaysYmd(ymd: string, offset: number): string {
  const parts = parseYmdParts(ymd);
  if (!parts) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
  const date = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + offset),
  );
  return formatYmd(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

// Lấy ngày mai theo giờ Việt Nam dạng "YYYY-MM-DD".
export function getVietnamTomorrowYmd(now: Date = new Date()): string {
  return addDaysYmd(getVietnamTodayYmd(now), 1);
}

// Lấy ngày mai theo giờ Việt Nam dạng "DD/MM/YYYY" (tương thích API cũ).
export function getVietnamTomorrow(now: Date = new Date()): string {
  return ymdToDisplayDate(getVietnamTomorrowYmd(now));
}

function parseYmdParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isRealDate(year, month, day)) return null;
  return { year, month, day };
}

function parseDdMmYyyyParts(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(
    String(value ?? '').trim(),
  );
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isRealDate(year, month, day)) return null;
  return { year, month, day };
}

// "YYYY-MM-DD" -> "DD/MM/YYYY"
export function ymdToDisplayDate(ymd: string): string {
  const parts = parseYmdParts(ymd);
  if (!parts) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
  return formatDisplayDate(parts.year, parts.month, parts.day);
}

// "DD/MM/YYYY" -> "YYYY-MM-DD" (trả null nếu không hợp lệ)
export function displayDateToYmd(normalizedDate: string): string | null {
  const parts = parseDdMmYyyyParts(normalizedDate);
  if (!parts) return null;
  return formatYmd(parts.year, parts.month, parts.day);
}

// Từ ngày tuyệt đối YYYY-MM-DD -> nhãn hiển thị tại thời điểm now.
// Chỉ dùng để hiển thị/API; không ghi nhãn tương đối vào DB.
export function formatDisplayDateLabel(
  ymd: string,
  now: Date = new Date(),
): string {
  const parts = parseYmdParts(ymd);
  if (!parts) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
  const todayYmd = getVietnamTodayYmd(now);
  const tomorrowYmd = getVietnamTomorrowYmd(now);
  if (ymd === todayYmd) return 'Hôm nay';
  if (ymd === tomorrowYmd) return 'Ngày mai';
  return formatDisplayDate(parts.year, parts.month, parts.day);
}

// Chuyển YYYY-MM-DD (hoặc DATE Prisma) thành Date UTC nửa đêm để ghi cột PostgreSQL DATE.
// Không dùng new Date("YYYY-MM-DD") vì có thể lệch ngày do múi giờ.
export function toPrismaDate(ymd: string): Date {
  const parts = parseYmdParts(ymd);
  if (!parts) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

// Đọc cột PostgreSQL DATE (Prisma trả Date UTC nửa đêm) hoặc chuỗi ISO/YYYY-MM-DD
// thành YYYY-MM-DD. Không dùng getDate()/getMonth() local.
export function fromPrismaDate(
  value: Date | string | null | undefined,
): string | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    const candidate = value.trim().slice(0, 10);
    if (!parseYmdParts(candidate)) return null;
    return candidate;
  }
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
  const ymd = formatYmd(
    value.getUTCFullYear(),
    value.getUTCMonth() + 1,
    value.getUTCDate(),
  );
  return parseYmdParts(ymd) ? ymd : null;
}

// Chuyển một mốc thời gian tuyệt đối (timestamp) sang ngày lịch Việt Nam.
export function getVietnamDateFromInstant(
  value: Date | string | null | undefined,
): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const { year, month, day } = getVietnamParts(date);
  return formatYmd(year, month, day);
}

// Quy đổi input nghiệp vụ ("Hôm nay", "Ngày mai", "DD/MM/YYYY", "YYYY-MM-DD")
// thành ngày tuyệt đối YYYY-MM-DD ngay tại thời điểm tiếp nhận.
export function resolveBusinessDate(
  input: string,
  now: Date = new Date(),
): ResolvedBusinessDate {
  const label = (input ?? '').trim();
  let ymd: string;

  if (label === 'Hôm nay') {
    ymd = getVietnamTodayYmd(now);
  } else if (label === 'Ngày mai') {
    ymd = getVietnamTomorrowYmd(now);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(label)) {
    if (!parseYmdParts(label)) {
      throw new BadRequestException('Ngày không hợp lệ');
    }
    ymd = label;
  } else {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label);
    if (!match) {
      throw new BadRequestException(
        'Ngày phải là "Hôm nay", "Ngày mai", "DD/MM/YYYY" hoặc "YYYY-MM-DD"',
      );
    }
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    if (!isRealDate(year, month, day)) {
      throw new BadRequestException('Ngày không hợp lệ');
    }
    ymd = formatYmd(year, month, day);
  }

  return buildBusinessResult(ymd);
}

// Hàm tương thích cũ: chỉ nhận "Hôm nay" | "Ngày mai" | "DD/MM/YYYY" và trả đúng shape cũ.
export function resolveDateLabel(
  dateLabel: string,
  now: Date = new Date(),
): ResolvedDateLabel {
  const label = (dateLabel ?? '').trim();

  if (label === 'Hôm nay') {
    return buildLegacyResult(ymdToDisplayDate(getVietnamTodayYmd(now)));
  }
  if (label === 'Ngày mai') {
    return buildLegacyResult(ymdToDisplayDate(getVietnamTomorrowYmd(now)));
  }

  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label);
  if (!match) {
    throw new BadRequestException(
      'Nhãn ngày phải là "Hôm nay", "Ngày mai" hoặc "DD/MM/YYYY"',
    );
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isRealDate(year, month, day)) {
    throw new BadRequestException('Ngày không hợp lệ');
  }

  return buildLegacyResult(formatDisplayDate(year, month, day));
}

function buildBusinessResult(ymd: string): ResolvedBusinessDate {
  const [year, month, day] = ymd.split('-').map(Number);
  const dayOfWeek = getDayOfWeek(year, month, day);
  return {
    ymd,
    normalizedDate: formatDisplayDate(year, month, day),
    dayOfWeek,
    dayLabel: DAY_LABELS[dayOfWeek],
  };
}

function buildLegacyResult(normalizedDate: string): ResolvedDateLabel {
  const [day, month, year] = normalizedDate.split('/').map(Number);
  const dayOfWeek = getDayOfWeek(year, month, day);
  return {
    normalizedDate,
    dayOfWeek,
    dayLabel: DAY_LABELS[dayOfWeek],
  };
}

// Khoảng ngày của tuần hiện tại theo giờ Việt Nam: thứ Hai -> Chủ nhật.
export function getVietnamWeekRangeYmd(now: Date = new Date()): {
  startYmd: string;
  endYmd: string;
} {
  const todayYmd = getVietnamTodayYmd(now);
  const [year, month, day] = todayYmd.split('-').map(Number);
  const dayOfWeek = getDayOfWeek(year, month, day);
  const offsetFromMonday = (dayOfWeek + 6) % 7;
  const startYmd = addDaysYmd(todayYmd, -offsetFromMonday);
  return { startYmd, endYmd: addDaysYmd(startYmd, 7) };
}

// Xác định thời điểm bắt đầu/kết thúc tuyệt đối (UTC Date) của 1 khung giờ chuẩn
// trên ngày tập theo lịch Việt Nam. Ví dụ 06:30 VN = 23:30 UTC ngày hôm trước.
export function getSlotDateRange(
  ymd: string,
  timeSlot: string,
): { start: Date; end: Date } {
  const parts = parseYmdParts(ymd);
  if (!parts) {
    throw new BadRequestException('Ngày không hợp lệ');
  }
  const match = /^(\d{2}):(\d{2}) - (\d{2}):(\d{2})$/.exec(
    String(timeSlot ?? '').trim(),
  );
  if (!match) {
    throw new BadRequestException('Khung giờ không hợp lệ');
  }
  const [startHour, startMinute, endHour, endMinute] = match
    .slice(1)
    .map(Number);
  const validTime = (hour: number, minute: number) =>
    hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
  if (!validTime(startHour, startMinute) || !validTime(endHour, endMinute)) {
    throw new BadRequestException('Khung giờ không hợp lệ');
  }

  const startUtcMs =
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      startHour,
      startMinute,
    ) - VIETNAM_OFFSET_MS;
  const endUtcMs =
    Date.UTC(parts.year, parts.month - 1, parts.day, endHour, endMinute) -
    VIETNAM_OFFSET_MS;

  if (endUtcMs <= startUtcMs) {
    throw new BadRequestException('Khung giờ không hợp lệ');
  }

  return { start: new Date(startUtcMs), end: new Date(endUtcMs) };
}

// Các nhãn dateLabel cũ có thể cùng trỏ tới một ngày cụ thể (chỉ dùng tương thích/test;
// Availability Engine mới KHÔNG dùng hàm này để truy vấn nghiệp vụ).
export function getSameDayLabels(
  normalizedDate: string,
  now: Date = new Date(),
): string[] {
  const labels = [normalizedDate];
  if (normalizedDate === getVietnamToday(now)) {
    labels.push('Hôm nay');
  }
  if (normalizedDate === getVietnamTomorrow(now)) {
    labels.push('Ngày mai');
  }
  return labels;
}
