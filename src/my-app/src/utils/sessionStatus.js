// ============================================================
// Hằng số trạng thái buổi tập / nhắc lịch / yêu cầu đổi lịch
// - Trạng thái nghiệp vụ tách khỏi trạng thái nhắc lịch.
// - "Cần nhắc lịch" chỉ còn là giá trị legacy cần đọc tương thích,
//   không dùng làm trạng thái nghiệp vụ cho bản ghi mới.
// ============================================================

export const SESSION_STATUS = {
  SCHEDULED: "Sắp tới",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã hủy",
  ABSENT: "Vắng mặt",
};

export const REMINDER_STATUS = {
  NOT_REMINDED: "Chưa nhắc",
  REMINDED: "Đã nhắc",
};

export const LEGACY_REMINDER_STATUS = "Cần nhắc lịch";

export const REQUEST_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  INVALIDATED: "INVALIDATED",
};

// Chuyển giá trị legacy khi đọc sang trạng thái nghiệp vụ hiện tại.
export function normalizeSessionStatus(status) {
  if (status === LEGACY_REMINDER_STATUS) return SESSION_STATUS.SCHEDULED;
  return status || SESSION_STATUS.SCHEDULED;
}

export function getReminderStatus(session) {
  return session && session.reminderStatus === REMINDER_STATUS.REMINDED
    ? REMINDER_STATUS.REMINDED
    : REMINDER_STATUS.NOT_REMINDED;
}
