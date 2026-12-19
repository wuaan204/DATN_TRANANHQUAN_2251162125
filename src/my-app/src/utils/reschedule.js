// ============================================================
// Helper hiển thị yêu cầu đổi lịch & trạng thái khung giờ dùng chung
// Chỉ xử lý hiển thị — không thay đổi dữ liệu hay logic nghiệp vụ.
// ============================================================
import {
  extractYmd,
  formatYmdToDisplayDate,
  formatSessionDateDisplay,
  getSessionDateYmd,
} from "./dateHelper";
import { REQUEST_STATUS } from "./sessionStatus";

// Badge trạng thái yêu cầu đổi lịch: thống nhất nhãn + màu với design system
export function getRequestStatusBadge(status) {
  if (status === REQUEST_STATUS.APPROVED) {
    return { label: "Đã duyệt", tone: "success", className: "app-badge app-badge--success" };
  }
  if (status === REQUEST_STATUS.REJECTED) {
    return { label: "Từ chối", tone: "danger", className: "app-badge app-badge--danger" };
  }
  if (status === REQUEST_STATUS.INVALIDATED) {
    return { label: "Không còn hiệu lực", tone: "neutral", className: "app-badge app-badge--neutral" };
  }
  if (status === REQUEST_STATUS.PENDING) {
    return { label: "Chờ PT duyệt", tone: "warning", className: "app-badge app-badge--warning" };
  }
  return { label: "Không xác định", tone: "neutral", className: "app-badge app-badge--neutral" };
}

// Ngày tuyệt đối DD/MM/YYYY: rõ ràng khi xem lịch sử, không phụ thuộc "Hôm nay/Ngày mai"
function formatExplicitDate(value) {
  const ymd = extractYmd(value);
  return ymd ? formatYmdToDisplayDate(ymd) : "";
}

// Lịch gốc lưu trong snapshot của yêu cầu (originalSessionDate + originalTime)
export function getOriginalScheduleText(request) {
  if (!request) return "";
  const dateText = formatExplicitDate(request.originalSessionDate);
  if (!dateText || !request.originalTime) return "";
  return `${dateText} · ${request.originalTime}`;
}

// Lịch học viên đề xuất (requestedDate + requestedTime)
export function getRequestedScheduleText(request) {
  if (!request) return "";
  const dateText =
    formatExplicitDate(request.requestedDate) || request.requestedDateLabel || "";
  if (!dateText || !request.requestedTime) return "";
  return `${dateText} · ${request.requestedTime}`;
}

// Lịch hiện tại của buổi tập (sau khi duyệt sẽ trùng lịch đề xuất)
export function getCurrentScheduleText(request) {
  if (!request || !request.session) return "";
  const ymd = getSessionDateYmd(request.session);
  const dateText = ymd
    ? formatYmdToDisplayDate(ymd)
    : formatSessionDateDisplay(request.session);
  if (!dateText || !request.session.time) return "";
  return `${dateText} · ${request.session.time}`;
}

// Phân loại màu khung giờ dựa trên dữ liệu backend trả về (chỉ để hiển thị)
export function getSlotTone(slot) {
  if (!slot) return "off";
  if (slot.isAvailable) return "available";
  if (slot.sessionId) return "booked";
  if (slot.blockedSlotId) return "blocked";
  const reason = String(slot.unavailableReason || "");
  if (reason.includes("chặn")) return "blocked";
  if (reason.includes("Đã có lịch")) return "booked";
  return "off";
}
