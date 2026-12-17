// ============================================================
// Hằng số dùng chung cho nghiệp vụ buổi tập
// ============================================================

// 7 khung giờ dạy chuẩn trong ngày - khớp STANDARD_TIME_SLOTS bên frontend
export const STANDARD_TIME_SLOTS = [
  '06:30 - 07:30',
  '07:45 - 08:45',
  '09:00 - 10:00',
  '14:00 - 15:00',
  '16:00 - 17:00',
  '18:00 - 19:00',
  '19:30 - 20:30',
];

// Trạng thái nghiệp vụ buổi tập (giá trị hiển thị/API tương thích hiện tại)
export const SESSION_STATUS = {
  SCHEDULED: 'Sắp tới',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  ABSENT: 'Vắng mặt',
} as const;

// Trạng thái nhắc lịch tách riêng khỏi trạng thái nghiệp vụ
export const REMINDER_STATUS = {
  NOT_REMINDED: 'Chưa nhắc',
  REMINDED: 'Đã nhắc',
} as const;

// Giá trị legacy chỉ dùng để đọc/tương thích dữ liệu cũ; không ghi mới.
export const LEGACY_REMINDER_STATUS = 'Cần nhắc lịch';

// Các trạng thái cũ được coi là còn đang lên lịch (gồm legacy Cần nhắc lịch)
export const SCHEDULED_COMPAT_STATUSES = [
  SESSION_STATUS.SCHEDULED,
  LEGACY_REMINDER_STATUS,
];

// Các trạng thái được coi là "không còn chiếm khung giờ"
export const INACTIVE_SESSION_STATUSES = [
  SESSION_STATUS.CANCELLED,
  SESSION_STATUS.ABSENT,
];
