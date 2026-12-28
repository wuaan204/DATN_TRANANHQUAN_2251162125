// ============================================================
// Tính thời điểm bắt đầu/kết thúc và điều kiện thao tác theo giờ Việt Nam.
// Tách thành .mjs thuần để unit test gọi trực tiếp, không phụ thuộc DOM.
// Backend vẫn là nơi kiểm tra nghiệp vụ cuối cùng.
// ============================================================
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const SESSION_STATUS_SCHEDULED = "Sắp tới";
const REMINDER_STATUS_REMINDED = "Đã nhắc";
const REMINDER_STATUS_NOT_REMINDED = "Chưa nhắc";
const LEGACY_REMINDER_STATUS = "Cần nhắc lịch";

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

function extractYmd(value) {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(
      value.getDate()
    )}`;
  }
  const text = String(value).trim();
  if (!text) return "";
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/.exec(text);
  if (isoPrefix && parseYmdParts(isoPrefix[1])) return isoPrefix[1];
  const parts = parseDdMmYyyyParts(text);
  if (parts) {
    return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  }
  return "";
}

function getSessionDateYmd(session) {
  if (!session) return "";
  // Chỉ dùng ngày chuẩn hoặc ngày tuyệt đối đã chuẩn hóa; không suy đoán từ timestamp legacy.
  return (
    extractYmd(session.sessionDateCanonical) ||
    extractYmd(session.date) ||
    ""
  );
}

function normalizeSessionStatus(status) {
  if (status === LEGACY_REMINDER_STATUS) return SESSION_STATUS_SCHEDULED;
  return status || SESSION_STATUS_SCHEDULED;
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
// Hoàn thành chỉ khả dụng khi buổi còn Sắp tới và đã đến/quá thời điểm kết thúc.
export function getSessionTimeEligibility(session, now = new Date()) {
  const status = normalizeSessionStatus(session?.status);
  const reminderStatus =
    session?.reminderStatus === REMINDER_STATUS_REMINDED
      ? REMINDER_STATUS_REMINDED
      : REMINDER_STATUS_NOT_REMINDED;
  const ymd = getSessionDateYmd(session);
  const range = ymd && session?.time ? getSlotStartEndVN(ymd, session.time) : null;
  const nowMs = now.getTime();
  const isStarted = range ? nowMs >= range.start.getTime() : false;
  const isEnded = range ? nowMs >= range.end.getTime() : false;

  return {
    valid: Boolean(range),
    isStarted,
    isEnded,
    isOverdue: status === SESSION_STATUS_SCHEDULED && isEnded,
    canCancel: status === SESSION_STATUS_SCHEDULED && Boolean(range) && !isStarted,
    canComplete:
      status === SESSION_STATUS_SCHEDULED && Boolean(range) && isEnded,
    canAbsent: status === SESSION_STATUS_SCHEDULED && Boolean(range) && isEnded,
    canRemind:
      status === SESSION_STATUS_SCHEDULED &&
      Boolean(range) &&
      !isStarted &&
      reminderStatus !== REMINDER_STATUS_REMINDED,
    canReschedule:
      status === SESSION_STATUS_SCHEDULED && Boolean(range) && !isStarted,
  };
}
