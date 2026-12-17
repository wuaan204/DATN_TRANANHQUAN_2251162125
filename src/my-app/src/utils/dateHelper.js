// ============================================================
// Helper ngày tháng dùng chung theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)
// - Ngày nghiệp vụ chuẩn là ngày tuyệt đối YYYY-MM-DD.
// - Không dùng ngày hardcode; "Hôm nay"/"Ngày mai" được tính tại thời điểm gọi.
// - Không dùng getDate()/getMonth() local cho ngày DATE từ API.
// ============================================================

// Việt Nam không có giờ mùa hè (DST) nên cộng cố định 7 giờ là chính xác
import {
  normalizeSessionStatus,
  REMINDER_STATUS,
  SESSION_STATUS,
} from "./sessionStatus";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_NAMES = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function pad2(value) {
  return String(value).padStart(2, "0");
}

function isRealDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseYmdParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isRealDate(year, month, day)) return null;
  return { year, month, day };
}

function parseDdMmYyyyParts(value) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(
    String(value || "").trim()
  );
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isRealDate(year, month, day)) return null;
  return { year, month, day };
}

function formatYmd(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function formatDdMmYyyy(year, month, day) {
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

function getVietnamParts(now = new Date()) {
  const shifted = new Date(now.getTime() + VIETNAM_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function getVietnamTodayYmd(now = new Date()) {
  const { year, month, day } = getVietnamParts(now);
  return formatYmd(year, month, day);
}

export function addDaysToYmd(ymd, offset) {
  const parts = parseYmdParts(ymd);
  if (!parts) return "";
  const date = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + offset)
  );
  return formatYmd(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  );
}

export function getVietnamTomorrowYmd(now = new Date()) {
  return addDaysToYmd(getVietnamTodayYmd(now), 1);
}

export function formatYmdToDisplayDate(ymd) {
  const parts = parseYmdParts(ymd);
  return parts ? formatDdMmYyyy(parts.year, parts.month, parts.day) : "";
}

export function displayDateToYmd(displayDate) {
  const parts = parseDdMmYyyyParts(displayDate);
  return parts ? formatYmd(parts.year, parts.month, parts.day) : "";
}

// Đọc ngày tuyệt đối từ API (@db.Date JSON ISO, YYYY-MM-DD, DD/MM/YYYY).
// Không diễn giải nhãn tương đối cũ để tránh tự đoán ngày dữ liệu lịch sử.
export function extractYmd(value) {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatYmd(
      value.getFullYear(),
      value.getMonth() + 1,
      value.getDate()
    );
  }
  const text = String(value).trim();
  if (!text) return "";
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/.exec(text);
  if (isoPrefix && parseYmdParts(isoPrefix[1])) return isoPrefix[1];
  const parts = parseDdMmYyyyParts(text);
  if (parts) return formatYmd(parts.year, parts.month, parts.day);
  return "";
}

// Đổi input ngày ("Hôm nay", "Ngày mai", "DD/MM/YYYY", "YYYY-MM-DD", ISO API)
// thành YYYY-MM-DD tại thời điểm now.
export function resolveInputDateToYmd(value, now = new Date()) {
  const label = String(value ?? "").trim();
  if (!label) return "";
  if (label === "Hôm nay") return getVietnamTodayYmd(now);
  if (label === "Ngày mai") return getVietnamTomorrowYmd(now);
  return extractYmd(label);
}

// Từ YYYY-MM-DD -> nhãn hiển thị Hôm nay / Ngày mai / DD/MM/YYYY.
export function formatDisplayDateLabelFromYmd(ymd, now = new Date()) {
  const parts = parseYmdParts(ymd);
  if (!parts) return "";
  const todayYmd = getVietnamTodayYmd(now);
  const tomorrowYmd = getVietnamTomorrowYmd(now);
  if (ymd === todayYmd) return "Hôm nay";
  if (ymd === tomorrowYmd) return "Ngày mai";
  return formatDdMmYyyy(parts.year, parts.month, parts.day);
}

// Format mốc thời gian tuyệt đối (InBody...) theo ngày Việt Nam (cộng cố định UTC+7).
// "YYYY-MM-DD" (ngày Việt Nam) -> ISO của 12:00 giờ VN (05:00 UTC),
// không phụ thuộc múi giờ thiết bị. Dùng cho measuredAt của InBody.
export function vnDateToNoonInstantIso(ymd) {
  const parts = parseYmdParts(ymd);
  if (!parts) return "";
  return new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day, 5, 0, 0)
  ).toISOString();
}

export function formatInstantDateVn(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const { year, month, day } = getVietnamParts(date);
  return formatDdMmYyyy(year, month, day);
}

// Hiển thị thời điểm gửi yêu cầu liên hệ: ISO mới -> DD/MM/YYYY HH:mm (giờ VN);
// dữ liệu text cũ ("Vừa xong", "2 ngày trước"...) giữ nguyên để tương thích.
export function formatZaloTimeLabel(value) {
  if (!value) return "";
  const text = String(value).trim();
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      const shifted = new Date(date.getTime() + VIETNAM_OFFSET_MS);
      const hh = pad2(shifted.getUTCHours());
      const mm = pad2(shifted.getUTCMinutes());
      return `${formatDdMmYyyy(
        shifted.getUTCFullYear(),
        shifted.getUTCMonth() + 1,
        shifted.getUTCDate()
      )} ${hh}:${mm}`;
    }
  }
  return text;
}

// Lấy ngày hiển thị cho Session: ưu tiên canonical, fallback ngày legacy dạng tuyệt đối.
// Không suy đoán nhãn tương đối của dữ liệu cũ.
export function getSessionDateYmd(session) {
  if (!session) return "";
  // Chỉ dùng ngày chuẩn hoặc ngày tuyệt đối đã chuẩn hóa; không suy đoán từ timestamp legacy.
  return (
    extractYmd(session.sessionDateCanonical) ||
    extractYmd(session.date) ||
    ""
  );
}

export function formatSessionDateDisplay(session) {
  const ymd = getSessionDateYmd(session);
  if (ymd) return formatDisplayDateLabelFromYmd(ymd);
  return session?.dateLabel || session?.date || "--";
}

export function formatRequestedDateDisplay(request) {
  const ymd = extractYmd(request?.requestedDate);
  if (ymd) return formatDisplayDateLabelFromYmd(ymd);
  return request?.requestedDateLabel || "--";
}

// Thời điểm bắt đầu/kết thúc tuyệt đối (Date JS) của ngày tập + khung giờ chuẩn
// theo múi giờ Việt Nam. Dùng để hiển thị/ẩn hành động theo thời gian ở UI;
// Backend vẫn là nơi xác nhận cuối cùng.
export function getSlotStartEndVN(ymd, timeSlot) {
  const parts = parseYmdParts(ymd);
  const match = /^(\d{2}):(\d{2}) - (\d{2}):(\d{2})$/.exec(
    String(timeSlot || "").trim()
  );
  if (!parts || !match) return null;
  const [sh, sm, eh, em] = match.slice(1).map(Number);
  if (
    sh < 0 || sh > 23 || sm < 0 || sm > 59 ||
    eh < 0 || eh > 23 || em < 0 || em > 59
  ) {
    return null;
  }
  const startMs =
    Date.UTC(parts.year, parts.month - 1, parts.day, sh, sm) -
    VIETNAM_OFFSET_MS;
  const endMs =
    Date.UTC(parts.year, parts.month - 1, parts.day, eh, em) -
    VIETNAM_OFFSET_MS;
  if (endMs <= startMs) return null;
  return { start: new Date(startMs), end: new Date(endMs) };
}

// Trạng thái thời gian của buổi tập để UI chỉ hiện hành động hợp lệ.
export function getSessionTimeEligibility(session, now = new Date()) {
  const status = normalizeSessionStatus(session?.status);
  const reminderStatus =
    session?.reminderStatus === REMINDER_STATUS.REMINDED
      ? REMINDER_STATUS.REMINDED
      : REMINDER_STATUS.NOT_REMINDED;
  const ymd = getSessionDateYmd(session);
  const range = ymd && session?.time ? getSlotStartEndVN(ymd, session.time) : null;
  const nowMs = now.getTime();
  const isStarted = range ? nowMs >= range.start.getTime() : false;
  const isEnded = range ? nowMs >= range.end.getTime() : false;

  return {
    valid: Boolean(range),
    isStarted,
    isEnded,
    isOverdue: status === SESSION_STATUS.SCHEDULED && isEnded,
    canCancel: status === SESSION_STATUS.SCHEDULED && Boolean(range) && !isStarted,
    canComplete: status === SESSION_STATUS.SCHEDULED && Boolean(range) && isEnded,
    canAbsent: status === SESSION_STATUS.SCHEDULED && Boolean(range) && isEnded,
    canRemind:
      status === SESSION_STATUS.SCHEDULED &&
      Boolean(range) &&
      !isStarted &&
      reminderStatus !== REMINDER_STATUS.REMINDED,
    canReschedule:
      status === SESSION_STATUS.SCHEDULED && Boolean(range) && !isStarted,
  };
}

// ----- Các hàm tương thích giao diện hiện có -----

// Đổi "YYYY-MM-DD" -> Date local (dùng cho input date / lưới lịch).
export function parseYMDToLocalDate(ymdString) {
  const parts = parseYmdParts(ymdString);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

// Đổi Date local -> "DD/MM/YYYY" để hiển thị
export function formatDateToDDMMYYYY(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  return formatDdMmYyyy(
    dateObj.getFullYear(),
    dateObj.getMonth() + 1,
    dateObj.getDate()
  );
}

// Đổi Date local -> "YYYY-MM-DD" cho input type="date"
export function formatDateToYYYYMMDD(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  return formatYmd(
    dateObj.getFullYear(),
    dateObj.getMonth() + 1,
    dateObj.getDate()
  );
}

// Đổi Date local -> "CN" / "T2" ... "T7"
export function getVietnameseDayName(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
  return DAY_NAMES[dateObj.getDay()];
}

export function getVietnameseDayNameFromYmd(ymd) {
  const parts = parseYmdParts(ymd);
  if (!parts) return "";
  return DAY_NAMES[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
}

// Đổi input ngày (nhãn tương đối/ngày tuyệt đối) -> Date local.
export function parseDisplayDateToLocalDate(dateLabel, now = new Date()) {
  const ymd = resolveInputDateToYmd(dateLabel, now);
  return ymd ? parseYMDToLocalDate(ymd) : null;
}

// Đổi input ngày -> "YYYY-MM-DD" để đổ vào <input type="date">
export function formatDateLabelToInputValue(dateLabel, now = new Date()) {
  return resolveInputDateToYmd(dateLabel, now);
}

// Đổi một Date local -> nhãn hiển thị theo ngày Việt Nam hiện tại
export function formatDateToDateLabel(dateObj, now = new Date()) {
  const ymd = formatDateToYYYYMMDD(dateObj);
  if (!ymd) return "";
  return formatDisplayDateLabelFromYmd(ymd, now);
}

// Tạo 7 ngày thật tiếp theo bắt đầu từ hôm nay theo giờ Việt Nam.
export function getNext7DaysCalendar(now = new Date()) {
  const baseYmd = getVietnamTodayYmd(now);
  const days = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const ymd = addDaysToYmd(baseYmd, offset);
    const parts = parseYmdParts(ymd);
    const fullDate = formatYmdToDisplayDate(ymd);
    const dayName = getVietnameseDayNameFromYmd(ymd);
    const ddmm = fullDate.slice(0, 5);

    let dateLabel = fullDate;
    let shortTitle = dayName;
    if (offset === 0) {
      dateLabel = "Hôm nay";
      shortTitle = "Hôm nay";
    } else if (offset === 1) {
      dateLabel = "Ngày mai";
      shortTitle = "Ngày mai";
    }

    days.push({
      ymd,
      dateLabel,
      ddmm,
      fullDate,
      dayName,
      shortTitle,
      weekDay: parts
        ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()
        : 0,
    });
  }

  return days;
}

// Tạo nhãn dễ đọc cho header, ví dụ:
// "Hôm nay (T5, 03/12/2026)" hoặc "CN, 06/12/2026"
export function resolveDisplayDayInfo(dateLabel, now = new Date()) {
  const ymd = resolveInputDateToYmd(dateLabel, now);
  if (!ymd) return dateLabel || "";

  const fullDate = formatYmdToDisplayDate(ymd);
  const dayName = getVietnameseDayNameFromYmd(ymd);
  const label = formatDisplayDateLabelFromYmd(ymd, now);

  if (label === "Hôm nay") return `Hôm nay (${dayName}, ${fullDate})`;
  if (label === "Ngày mai") return `Ngày mai (${dayName}, ${fullDate})`;
  return `${dayName}, ${fullDate}`;
}
