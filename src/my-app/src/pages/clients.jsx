import { Page, Text, useNavigate } from "zmp-ui";
import React, { useState, useEffect, useRef } from "react";
import { BackButton, SearchIcon } from "../components/icons";
import {
  useAppContext,
  formatDateInputToDisplay,
  formatDisplayDateToInput,
  markForwardNavigation,
} from "../context/AppContext";
import { saveScroll, restoreScroll } from "../utils/scroll";
import {
  formatSessionDateDisplay,
  formatZaloTimeLabel,
  getSessionTimeEligibility,
} from "../utils/dateHelper";
import { fetchSlotAvailability } from "../services/api";
import {
  normalizeSessionStatus,
  SESSION_STATUS,
} from "../utils/sessionStatus";
import { getSlotTone } from "../utils/reschedule";
import { isEqualData } from "../utils/dataEqual.mjs";
import { useDataSyncSubscription } from "../utils/useDataSyncSubscription";

// ============================================
// Dữ liệu học viên nằm trong src/context/AppContext.jsx
// Cấu trúc file: (1) Hàm hỗ trợ, (2) Panel đổi lịch nhanh, (3) Thẻ học viên,
// (4) Form thêm học viên, (5) Trang chi tiết, (6) Trang danh sách + phễu lọc + giả lập Zalo
// ============================================

// ----- (1) HÀM HỖ TRỢ -----

// Badge theo trạng thái học viên (dùng class design system)
function getStatusBadge(status) {
  switch (status) {
    case "Đang tập": return { className: "app-badge app-badge--success", text: "Đang tập" };
    case "Tạm nghỉ": return { className: "app-badge app-badge--warning", text: "Tạm nghỉ" };
    case "Hết hạn": return { className: "app-badge app-badge--danger", text: "Hết hạn" };
    default: return { className: "app-badge app-badge--neutral", text: status };
  }
}

// Hiển thị ngày + giờ của một ghi chú tương tác (backend trả createdAt dạng ISO)
function formatLogTime(log) {
  const value = log.createdAt || log.date;
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Nhãn "bao lâu chưa tương tác" dùng chung cho thẻ và trang chi tiết
function inactiveLabel(days) {
  if (days === 0) return "Hôm nay";
  return `${days} ngày trước`;
}

// Màu các pill: mục tiêu (xanh dương), gói tập (tím), liên hệ (đỏ nếu >= 7 ngày)
function pillClasses(type, inactiveDays) {
  if (type === "goal") return "bg-blue-50 text-blue-700 border border-blue-200";
  if (type === "package") return "bg-indigo-50 text-indigo-700 border border-indigo-200";
  if (inactiveDays >= 7) return "bg-red-50 text-red-700 border border-red-200";
  return "bg-emerald-50 text-emerald-700 border border-emerald-200";
}

// Nhãn loại lịch sử tương tác theo kind/eventType (D13).
// Log legacy kind/eventType = null không bị tự suy diễn phân loại.
function getInteractionKindBadge(log) {
  const eventType = log?.eventType;
  if (eventType === "NOTE_CREATED") {
    return { label: "Ghi chú nội bộ", className: "app-badge app-badge--neutral" };
  }
  if (eventType === "CONTACT_SENT") {
    return { label: "Yêu cầu liên hệ", className: "app-badge app-badge--info" };
  }
  if (eventType === "CONTACT_CONFIRMED") {
    return { label: "Đã xác nhận liên hệ", className: "app-badge app-badge--success" };
  }
  if (eventType === "SESSION_COMPLETED") {
    return { label: "Hoàn thành buổi tập", className: "app-badge app-badge--success" };
  }
  if (eventType === "REMINDER_CONFIRMED") {
    return { label: "Xác nhận nhắc lịch", className: "app-badge app-badge--purple" };
  }
  if (eventType === "RESCHEDULE_APPROVED") {
    return { label: "Duyệt đổi lịch", className: "app-badge app-badge--success" };
  }
  if (eventType === "RESCHEDULE_REJECTED") {
    return { label: "Từ chối đổi lịch", className: "app-badge app-badge--danger" };
  }
  return { label: "Chưa phân loại", className: "app-badge app-badge--neutral" };
}

// 3 tin nhắn mẫu để bấm nhanh trong bộ giả lập webhook
const quickMessages = [
  "Xin đổi lịch tập tối nay",
  "Gửi ảnh thực đơn bữa trưa",
  "Hỏi gia hạn gói tập mới",
];

// Định dạng lý do không khả dụng của slot do backend trả về (không bao giờ hiện "null")
function formatSlotUnavailable(slot) {
  if (slot.unavailableReason === "Đã có lịch" && slot.bookedBy) {
    return `Đã có lịch (${slot.bookedBy})`;
  }
  return slot.unavailableReason || "Không khả dụng";
}

// ============================================
// (2) PANEL "ĐỔI LỊCH NHANH" (INLINE TRONG THẺ HỌC VIÊN)
// ============================================
function ReschedulePanel({ client, onClose }) {
  // Lấy danh sách học viên, buổi tập và các hàm xử lý từ Context dùng chung
  const {
    clients,
    sessions,
    rescheduleClientSession,
    contactClientViaZalo,
    subscribeDataSync,
  } = useAppContext();

  // Ngày đang chọn trong panel: "Hôm nay" hoặc "Ngày mai"
  const [selectedRescheduleDay, setSelectedRescheduleDay] = useState("Hôm nay");

  // Thông báo sau khi chốt đổi lịch (kèm tin nhắn xác nhận đã copy)
  const [rescheduleNotice, setRescheduleNotice] = useState(null);

  // Lỗi backend (khung giờ đã kín, mất kết nối...) hiển thị ngay trong panel
  const [rescheduleError, setRescheduleError] = useState("");

  // 7 khung giờ lấy trực tiếp từ backend Availability Engine theo ngày đang chọn
  const [slots, setSlots] = useState([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [isSubmittingSlot, setIsSubmittingSlot] = useState(false);
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);
  const slotsRequestRef = useRef(0);
  const slotsInFlightRef = useRef(false);

  useEffect(() => {
    let isActive = true;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;

    async function loadSlots() {
      try {
        setIsLoadingSlots(true);
        setSlotError("");
        setSlots([]);
        const data = await fetchSlotAvailability(selectedRescheduleDay);
        if (isActive && slotsRequestRef.current === requestId) {
          setSlots(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isActive && slotsRequestRef.current === requestId) {
          setSlots([]);
          setSlotError(
            error.message || "Không tải được lịch trống của PT."
          );
        }
      } finally {
        if (slotsRequestRef.current === requestId) {
          slotsInFlightRef.current = false;
          if (isActive) setIsLoadingSlots(false);
        }
      }
    }
    loadSlots();
    return () => {
      isActive = false;
    };
  }, [selectedRescheduleDay, slotsRefreshKey]);

  // Polling âm thầm khung giờ khi có chu kỳ đồng bộ (không loading, không xóa slot cũ)
  useDataSyncSubscription(subscribeDataSync, () => {
    if (isSubmittingSlot || slotsInFlightRef.current) return;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;
    const day = selectedRescheduleDay;
    fetchSlotAvailability(day)
      .then((data) => {
        if (slotsRequestRef.current !== requestId) return;
        const nextSlots = Array.isArray(data) ? data : [];
        setSlots((previous) =>
          isEqualData(previous, nextSlots) ? previous : nextSlots
        );
        setSlotError((previous) => (previous ? "" : previous));
      })
      .catch(() => {
        // Lỗi khi refresh âm thầm: giữ nguyên danh sách đang hiển thị
      })
      .finally(() => {
        if (slotsRequestRef.current === requestId) {
          slotsInFlightRef.current = false;
        }
      });
  });

  // Buổi Sắp tới chưa bắt đầu hiện tại của học viên (nếu đã có lịch)
  const currentSession =
    sessions
      .filter(
        (s) =>
          String(s.clientId) === String(client.id) &&
          normalizeSessionStatus(s.status) === SESSION_STATUS.SCHEDULED &&
          getSessionTimeEligibility(s).canReschedule
      )
      .sort((a, b) => {
        const dateDiff = String(a.date || "").localeCompare(String(b.date || ""));
        if (dateDiff !== 0) return dateDiff;
        return String(a.time || "").localeCompare(String(b.time || ""));
      })[0] || null;

  // Ngày cụ thể (không phải 2 pill Hôm nay / Ngày mai) thì highlight ô lịch
  const isCustomRescheduleDay =
    selectedRescheduleDay !== "Hôm nay" && selectedRescheduleDay !== "Ngày mai";

  // Tìm học viên thật trong Context để lấy đúng ID và số điện thoại mới nhất
  const targetClient = clients.find((c) => String(c.id) === String(client.id));
  const targetClientId = targetClient ? targetClient.id : client.id;
  // Số điện thoại sạch (chỉ giữ 10 chữ số) để mở chat Zalo
  const targetPhone = String(
    (targetClient && targetClient.phone) || client.phone || ""
  ).replace(/\D/g, "");

  // Chạm vào 1 khung giờ trống: gọi API đổi lịch + lấy tin nhắn xác nhận
  const handlePickSlot = async (slot) => {
    if (isSubmittingSlot || isLoadingSlots || slotError || !slot.isAvailable) {
      return;
    }
    setRescheduleError("");
    setRescheduleNotice(null);
    try {
      setIsSubmittingSlot(true);
      const message = await rescheduleClientSession(
        client.id,
        selectedRescheduleDay,
        slot.time
      );
      if (!message) return;
      setRescheduleNotice({
        time: slot.time,
        day: selectedRescheduleDay,
        message: message,
      });
      setSlotsRefreshKey((previous) => previous + 1);
    } catch (error) {
      // Hiện đúng message từ NestJS, ví dụ "Khung giờ này đã có học viên đặt"
      setRescheduleNotice(null);
      setRescheduleError(error.message || "Không thể đổi lịch. Vui lòng thử lại.");
      setSlotsRefreshKey((previous) => previous + 1);
    } finally {
      setIsSubmittingSlot(false);
    }
  };

  return (
    <div className="border-t border-slate-200 bg-slate-50 p-3">
      {/* Tiêu đề panel + nút đóng */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-xs font-bold text-slate-800 leading-snug app-break">
          Chọn khung giờ trống để đổi lịch cho {client.name}
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="app-btn app-btn--secondary app-btn--xs shrink-0"
          >
            Đóng
          </button>
        )}
      </div>

      {/* Pills Hôm nay / Ngày mai + ô chọn ngày cụ thể */}
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <div className="flex gap-2 flex-1 min-w-[180px]">
          {["Hôm nay", "Ngày mai"].map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={selectedRescheduleDay === day}
              onClick={() => setSelectedRescheduleDay(day)}
              className="app-chip flex-1"
            >
              {day}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={formatDisplayDateToInput(selectedRescheduleDay)}
          onChange={(event) => {
            if (!event.target.value) return;
            setSelectedRescheduleDay(formatDateInputToDisplay(event.target.value));
          }}
          aria-label="Chọn ngày đổi lịch"
          className={`app-input--compact ${
            isCustomRescheduleDay ? "app-input--active" : ""
          }`}
        />
      </div>

      {/* Lịch hiện tại của học viên */}
      <p className="text-[11px] text-slate-500 mb-2">
        {currentSession
          ? `Lịch hiện tại: ${formatSessionDateDisplay(currentSession)} | ${currentSession.time}`
          : "Lịch hiện tại: Chưa có buổi tập sắp tới"}
      </p>

      {/* Lưới khung giờ: chỉ dùng dữ liệu chính thức từ Availability Engine */}
      {isLoadingSlots ? (
        <p className="text-xs text-slate-400 py-2 text-center">
          Đang tải lịch trống...
        </p>
      ) : slotError ? (
        <p className="text-xs text-red-600 font-medium py-2 text-center">
          {slotError}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {slots.map((slot) => {
            const tone = getSlotTone(slot);
            return slot.isAvailable ? (
              <button
                key={slot.time}
                type="button"
                disabled={isSubmittingSlot}
                onClick={() => handlePickSlot(slot)}
                className={`slot-tile slot-tile--available ${
                  isSubmittingSlot ? "opacity-50 cursor-not-allowed" : ""
                }`}
              >
                <span className="slot-tile__time">{slot.time}</span>
                <span className="slot-tile__meta">
                  {isSubmittingSlot ? "Đang xử lý..." : "Còn trống · Chạm để chốt"}
                </span>
              </button>
            ) : (
              <div
                key={slot.time}
                className={`slot-tile slot-tile--${tone} cursor-not-allowed`}
              >
                <span className="slot-tile__time">{slot.time}</span>
                <span className="slot-tile__meta">
                  {formatSlotUnavailable(slot)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Lỗi từ backend khi đổi lịch (khoảng giờ đã kín / mất kết nối) */}
      {rescheduleError && (
        <div className="app-alert app-alert--danger mt-3">
          {rescheduleError}
        </div>
      )}

      {/* Banner xác nhận + nút gửi Zalo ngay */}
      {rescheduleNotice && (
        <div className="app-alert app-alert--success mt-3 text-left">
          <p className="text-[11px] font-semibold text-emerald-800 text-center">
            Đã đổi lịch sang {rescheduleNotice.time} ({rescheduleNotice.day}) &amp; copy tin nhắn xác nhận!
          </p>
          <p className="text-[11px] text-emerald-700 mt-1 leading-snug app-break whitespace-pre-line">{rescheduleNotice.message}</p>
          {/* Thẻ <a> thật: iOS/Zalo WebView luôn mở thẳng cuộc trò chuyện Zalo.
              Chỉ stopPropagation + copy tin nhắn, TUYỆT ĐỐI KHÔNG preventDefault */}
          <a
            href={"https://zalo.me/" + targetPhone}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              event.stopPropagation();
              // Copy lại tin nhắn xác nhận để PT dán vào cửa sổ chat
              if (rescheduleNotice.message && navigator.clipboard) {
                navigator.clipboard.writeText(rescheduleNotice.message).catch(() => {});
              }
              contactClientViaZalo(targetClientId, targetPhone);
            }}
            className="app-btn app-btn--primary app-btn--sm app-btn--block mt-2 no-underline"
          >
            Gửi xác nhận qua Zalo ngay
          </a>
        </div>
      )}
    </div>
  );
}

// ============================================
// (3) DÒNG HỌC VIÊN CRM (LEFT-RIGHT, MẬT ĐỘ CAO)
// ============================================
function ClientRow({
  client,
  onClick,
  onContactZalo,
  onConfirmContact,
  isRescheduling,
  onToggleReschedule,
}) {
  // Số buổi còn lại + số điện thoại sạch để tạo link zalo.me
  const remainingSessions = Math.max(0, client.packageTotal - client.packageUsed);
  const cleanPhone = String(client.phone || "").replace(/\D/g, "");
  const [isConfirming, setIsConfirming] = useState(false);

  // Ưu tiên trạng thái: yêu cầu liên hệ mới -> vắng lâu -> số buổi còn lại
  let statusText = `Còn ${remainingSessions}/${client.packageTotal} buổi`;
  let statusClass = "app-badge app-badge--success";
  if (client.hasUnreadZalo === true) {
    statusText = `Chờ liên hệ (#${client.zaloRevision})`;
    statusClass = "app-badge app-badge--info";
  } else if (client.inactiveDays >= 7) {
    statusText = `Vắng ${client.inactiveDays} ngày`;
    statusClass = "app-badge app-badge--danger";
  }

  const handleConfirmContact = async (event) => {
    event.stopPropagation();
    if (isConfirming || !onConfirmContact) return;
    try {
      setIsConfirming(true);
      await onConfirmContact(client.id, client.zaloRevision);
    } catch (error) {
      // Lỗi đã được Context hiển thị ở banner chung
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 mb-2 overflow-hidden shadow-sm">
      {/* Dòng chính: thông tin học viên + các nút thao tác nhanh */}
      <div
        className="p-3 cursor-pointer"
        onClick={() => onClick(client)}
      >
        <div className="flex items-start justify-between gap-2">
          {/* Bên trái: tên + mục tiêu, bên dưới là tin nhắn Zalo gần nhất */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-slate-800 text-sm truncate">{client.name}</span>
              <span className="text-xs text-slate-500 truncate">{client.goal}</span>
            </div>
            <p className={`truncate text-xs mt-1 ${client.hasUnreadZalo === true ? "text-blue-700 font-medium" : "text-slate-500"}`}>
              {client.lastZaloMessage || "Chưa có tin nhắn Zalo"}
            </p>
          </div>

          {/* Badge trạng thái ưu tiên */}
          <span className={`${statusClass} shrink-0`}>
            {statusText}
          </span>
        </div>

        {/* Hàng thao tác riêng để không bị tràn ngang trên màn hình 320px */}
        <div className="mt-2.5 flex flex-wrap gap-2">
          {/* Nút mở/đóng panel chọn khung giờ trống ngay trong thẻ */}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleReschedule(client.id);
            }}
            className="app-btn app-btn--soft app-btn--sm flex-1"
          >
            Đổi lịch nhanh
          </button>
          {/* Thẻ <a> thật để iOS/Zalo WebView mở link ngay khi chạm.
              Chỉ stopPropagation, KHÔNG gọi e.preventDefault() để link luôn hoạt động */}
          <a
            href={"https://zalo.me/" + cleanPhone}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              // Chỉ mở Zalo, không tự động xác nhận liên hệ
              event.stopPropagation();
              onContactZalo(client.id, client.phone);
            }}
            className="app-btn app-btn--primary app-btn--sm flex-1 no-underline"
          >
            Mở Zalo
          </a>
          {client.hasUnreadZalo === true && (
            <button
              type="button"
              disabled={isConfirming}
              onClick={handleConfirmContact}
              className="app-btn app-btn--success-soft app-btn--sm flex-1"
            >
              {isConfirming ? "Đang xác nhận..." : "Đã liên hệ"}
            </button>
          )}
        </div>
      </div>

      {/* Panel đổi lịch mở ngay bên dưới đúng thẻ của học viên đó */}
      {isRescheduling && (
        <ReschedulePanel client={client} onClose={() => onToggleReschedule(client.id)} />
      )}
    </div>
  );
}

// ============================================
// (4) Trang form thêm học viên (route "/client-add")
// ============================================
export function ClientAddView() {
  const navigate = useNavigate();
  const { addClient } = useAppContext();

  // Scroll ref riêng biệt cho màn hình này
  const scrollRef = useRef(null);

  // Màn hình thêm mới luôn bắt đầu từ đầu trang (scrollTop = 0)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, []);

  // Dữ liệu đang nhập trong form
  const [formData, setFormData] = useState({
    name: "", phone: "", goal: "Giảm mỡ", packageTotal: 24, note: "",
  });

  // Lỗi backend (trùng SĐT, validation...) hiển thị ngay trên form
  const [submitError, setSubmitError] = useState("");
  // Trạng thái đang gửi để chặn submit lặp
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Tài khoản vừa tạo: chỉ giữ trong bộ nhớ tạm để hiển thị mật khẩu đúng một lần
  const [createdAccount, setCreatedAccount] = useState(null);
  const [copiedAccount, setCopiedAccount] = useState(false);

  // Danh sách lựa chọn cho ô Mục tiêu và Gói tập
  const goals = ["Giảm mỡ", "Tăng cơ", "Duy trì vóc dáng", "Phục hồi chấn thương"];
  const packages = [12, 24, 36, 48];

  // Bấm "Thêm học viên": gọi API, lỗi 409 trùng SĐT sẽ hiện ngay trên form
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!formData.name.trim() || !formData.phone.trim()) {
      setSubmitError("Vui lòng nhập họ tên và số điện thoại.");
      return;
    }

    // Gói tập phải là số nguyên dương trước khi gửi backend
    const packageTotal = Number(formData.packageTotal);
    if (!Number.isInteger(packageTotal) || packageTotal < 1) {
      setSubmitError("Tổng số buổi phải là số nguyên lớn hơn 0.");
      return;
    }

    try {
      setSubmitError("");
      setIsSubmitting(true);
      const created = await addClient({ ...formData, packageTotal: packageTotal });
      setCopiedAccount(false);
      setCreatedAccount({
        name: created.name,
        phone: created.phone,
        initialPassword: created.initialPassword,
      });
    } catch (error) {
      setSubmitError(error.message || "Không thể thêm học viên. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Sao chép thông tin đăng nhập vừa tạo (không lưu vào persistent storage)
  const handleCopyAccount = async () => {
    if (!createdAccount) return;
    const text = `Số điện thoại: ${createdAccount.phone}\nMật khẩu: ${createdAccount.initialPassword}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedAccount(true);
      }
    } catch (error) {
      setCopiedAccount(false);
    }
  };

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: chừa safe-area trên + capsule phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title truncate">Thêm học viên mới</h1>
            <p className="app-page-header__subtitle">Điền thông tin cơ bản của học viên</p>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-4 md:px-8">
      {createdAccount ? (
        <div className="app-card space-y-4 border-emerald-200">
          <div className="text-center">
            <p className="text-base font-bold text-emerald-700">
              Đã tạo học viên thành công
            </p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Mật khẩu khởi tạo chỉ hiển thị một lần. Hãy sao chép và gửi cho học viên ngay bây giờ.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <p className="text-xs text-slate-700 app-break">
              <span className="font-semibold">Họ tên:</span> {createdAccount.name}
            </p>
            <p className="text-xs text-slate-700 app-break">
              <span className="font-semibold">Số điện thoại:</span> {createdAccount.phone}
            </p>
            <div>
              <label className="app-label" htmlFor="created-initial-password">Mật khẩu khởi tạo</label>
              <div className="flex gap-2">
                <input
                  id="created-initial-password"
                  type="text"
                  readOnly
                  value={createdAccount.initialPassword || ""}
                  aria-label="Mật khẩu khởi tạo"
                  className="app-input flex-1 min-w-0 font-mono"
                />
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="app-btn app-btn--soft app-btn--sm shrink-0"
                >
                  {copiedAccount ? "Đã sao chép" : "Sao chép"}
                </button>
              </div>
            </div>
          </div>
          <div className="app-form-actions">
            <button
              type="button"
              onClick={() => {
                setCreatedAccount(null);
                setCopiedAccount(false);
                setSubmitError("");
                setFormData({ name: "", phone: "", goal: "Giảm mỡ", packageTotal: 24, note: "" });
              }}
              className="app-btn app-btn--secondary"
            >
              Thêm học viên khác
            </button>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="app-btn app-btn--primary"
            >
              Về danh sách học viên
            </button>
          </div>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="app-card space-y-3.5">
        <div>
          <label className="app-label" htmlFor="client-add-name">
            Họ tên <span className="app-required">*</span>
          </label>
          {/* Native input: đơn giản, ổn định trên Zalo WebView */}
          <input
            id="client-add-name"
            type="text"
            value={formData.name}
            onChange={(e) =>
              setFormData((previous) => ({ ...previous, name: e.target.value }))
            }
            placeholder="Nguyễn Văn A"
            className="app-input"
          />
        </div>
        <div>
          <label className="app-label" htmlFor="client-add-phone">
            Số điện thoại <span className="app-required">*</span>
          </label>
          <input
            id="client-add-phone"
            type="tel"
            inputMode="tel"
            value={formData.phone}
            onChange={(e) =>
              setFormData((previous) => ({ ...previous, phone: e.target.value }))
            }
            placeholder="0901 234 567"
            className="app-input"
          />
          {/* Thông báo tài khoản học viên được tạo tự động với mật khẩu ngẫu nhiên */}
          <p className="app-helper">
            Tài khoản học viên sẽ được tạo tự động bằng số điện thoại này. Hệ thống sinh mật khẩu ngẫu nhiên và hiển thị một lần sau khi tạo.
          </p>
        </div>
        <div>
          <p className="app-label">Mục tiêu tập</p>
          {/* Pill native HTML: bấm là đổi state ngay; type="button" để không submit form */}
          <div className="flex flex-wrap gap-2">
            {goals.map((goalOption) => (
              <button
                key={goalOption}
                type="button"
                aria-pressed={formData.goal === goalOption}
                onClick={() =>
                  setFormData((previous) => ({ ...previous, goal: goalOption }))
                }
                className="app-chip"
              >
                {goalOption}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="app-label">Gói tập</p>
          {/* Chọn nhanh các gói chuẩn, lưu đúng kiểu Number vào packageTotal */}
          <div className="flex flex-wrap gap-2">
            {packages.map((packageOption) => (
              <button
                key={packageOption}
                type="button"
                aria-pressed={formData.packageTotal === packageOption}
                onClick={() =>
                  setFormData((previous) => ({
                    ...previous,
                    packageTotal: packageOption,
                  }))
                }
                className="app-chip"
              >
                {packageOption} buổi
              </button>
            ))}
          </div>
          <div className="mt-3">
            <label className="app-label" htmlFor="client-add-package-custom">Hoặc nhập số buổi tùy chỉnh</label>
            <input
              id="client-add-package-custom"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={formData.packageTotal}
              onChange={(e) =>
                setFormData((previous) => ({
                  ...previous,
                  packageTotal:
                    e.target.value === "" ? "" : Number(e.target.value),
                }))
              }
              placeholder="24"
              className="app-input"
            />
          </div>
        </div>
        <div>
          <label className="app-label" htmlFor="client-add-note">Ghi chú</label>
          <textarea
            id="client-add-note"
            value={formData.note}
            onChange={(e) => setFormData({ ...formData, note: e.target.value })}
            rows={3}
            className="app-textarea"
            placeholder="Ghi chú thêm về học viên..."
          />
        </div>
        {/* Lỗi từ backend: "Số điện thoại đã tồn tại trong hệ thống"... */}
        {submitError && (
          <div className="app-alert app-alert--danger">{submitError}</div>
        )}
        <div className="app-form-actions pt-1">
          <button
            className="app-btn app-btn--secondary"
            type="button"
            onClick={() => navigate(-1)}
            disabled={isSubmitting}
          >
            Hủy
          </button>
          <button className="app-btn app-btn--primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Đang tạo..." : "Thêm học viên"}
          </button>
        </div>
      </form>
      )}
      </div>
      </div>
    </Page>
  );
}

// ============================================
// (5) Trang chi tiết học viên (route "/client-detail")
// ============================================
export function ClientDetailView() {
  const navigate = useNavigate();
  const {
    selectedClient: client,
    updateClient,
    renewClientPackage,
    archiveClient,
    addInteractionLog,
    toggleInteractionAction,
    deleteInteractionLog,
    contactClientViaZalo,
    confirmClientContact,
  } = useAppContext();

  // Scroll ref riêng biệt cho màn hình này
  const scrollRef = useRef(null);

  // Màn hình chi tiết luôn bắt đầu từ đầu trang (scrollTop = 0)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, []);

  // Nội dung ghi chú tương tác đang nhập
  const [newInteraction, setNewInteraction] = useState({ content: "", nextAction: "" });
  const [isAddingInteraction, setIsAddingInteraction] = useState(false);

  // Bật/tắt panel đổi lịch nhanh ngay trong trang chi tiết
  const [showReschedule, setShowReschedule] = useState(false);

  // Lỗi backend khi thêm ghi chú / cộng buổi tập / sửa hồ sơ
  const [actionError, setActionError] = useState("");

  // Xác nhận liên hệ Zalo theo zaloRevision
  const [isConfirmingContact, setIsConfirmingContact] = useState(false);
  const [contactError, setContactError] = useState("");

  // ----- CHỈNH SỬA HỒ SƠ HỌC VIÊN -----
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    goal: "",
    status: "Đang tập",
    note: "",
  });
  const [editError, setEditError] = useState("");

  // ----- GIA HẠN GÓI TẬP -----
  const [showRenewForm, setShowRenewForm] = useState(false);
  const [renewAdditional, setRenewAdditional] = useState("");
  const [renewError, setRenewError] = useState("");
  const [isRenewing, setIsRenewing] = useState(false);
  const [renewNotice, setRenewNotice] = useState("");

  // Xác nhận lưu trữ (xóa mềm) ngay trong trang chi tiết
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveAffectedSessions, setArchiveAffectedSessions] = useState([]);

  // Ghi chú đang xử lý toggle/xóa + lỗi tương tác
  const [busyLogId, setBusyLogId] = useState(null);
  const [interactionError, setInteractionError] = useState("");

  // Mở form chỉnh sửa với dữ liệu hiện tại của học viên
  const openEditProfile = () => {
    setEditForm({
      name: client.name || "",
      phone: client.phone || "",
      goal: client.goal || "",
      status: client.status || "Đang tập",
      note: client.note || "",
    });
    setEditError("");
    setShowArchiveConfirm(false);
    setShowRenewForm(false);
    setRenewError("");
    setIsEditingProfile(true);
  };

  // Cập nhật 1 trường trong form chỉnh sửa
  const setEditField = (field, value) => {
    setEditForm((previous) => ({ ...previous, [field]: value }));
    setEditError("");
  };

  // Lưu hồ sơ: chỉ cập nhật các trường whitelist (không sửa gói trực tiếp)
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (isSavingProfile) return;

    if (!editForm.name.trim() || !editForm.phone.trim()) {
      setEditError("Vui lòng nhập họ tên và số điện thoại.");
      return;
    }

    try {
      setEditError("");
      setIsSavingProfile(true);
      await updateClient(client.id, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        goal: editForm.goal.trim() || "Giảm mỡ",
        status: editForm.status,
        note: editForm.note.trim(),
      });
      setIsEditingProfile(false);
    } catch (error) {
      // Hiện lỗi 409 trùng SĐT hoặc lỗi validate từ NestJS
      setEditError(error.message || "Không thể cập nhật hồ sơ học viên.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Gia hạn gói: gọi endpoint riêng, backend cộng atomic packageTotal
  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (isRenewing) return;
    const amount = Number(renewAdditional);
    if (!Number.isInteger(amount) || amount <= 0) {
      setRenewError("Số buổi mua thêm phải là số nguyên dương.");
      return;
    }

    try {
      setRenewError("");
      setIsRenewing(true);
      await renewClientPackage(client.id, amount);
      setShowRenewForm(false);
      setRenewAdditional("");
      setRenewNotice(`Đã gia hạn thêm ${amount} buổi cho học viên.`);
    } catch (error) {
      setRenewError(error.message || "Không thể gia hạn gói tập.");
    } finally {
      setIsRenewing(false);
    }
  };

  // Xác nhận lưu trữ mềm rồi quay về danh sách học viên
  const handleArchiveClient = async () => {
    if (isArchiving) return;
    try {
      setActionError("");
      setArchiveAffectedSessions([]);
      setIsArchiving(true);
      await archiveClient(client.id);
      navigate("/clients");
    } catch (error) {
      setActionError(error.message || "Không thể lưu trữ học viên.");
      const affected = error?.data?.affectedSessions;
      setArchiveAffectedSessions(Array.isArray(affected) ? affected : []);
    } finally {
      setIsArchiving(false);
    }
  };

  // Lưu ghi chú tương tác mới (POST /api/interactions rồi tải lại hồ sơ)
  const handleAddInteraction = async (e) => {
    e.preventDefault();
    if (isAddingInteraction) return;
    if (!newInteraction.content.trim()) {
      setInteractionError("Vui lòng nhập nội dung trao đổi.");
      return;
    }

    try {
      setInteractionError("");
      setIsAddingInteraction(true);
      await addInteractionLog({
        clientId: client.id,
        content: newInteraction.content.trim(),
        nextAction: newInteraction.nextAction.trim(),
      });
      setNewInteraction({ content: "", nextAction: "" });
    } catch (error) {
      setInteractionError(error.message || "Không thể lưu ghi chú. Vui lòng thử lại.");
    } finally {
      setIsAddingInteraction(false);
    }
  };

  // Xác nhận đã liên hệ thủ công theo đúng zaloRevision đang xem
  const handleConfirmContact = async () => {
    if (isConfirmingContact) return;
    try {
      setContactError("");
      setIsConfirmingContact(true);
      await confirmClientContact(client.id, client.zaloRevision);
    } catch (error) {
      setContactError(
        error.message || "Không thể xác nhận liên hệ. Vui lòng tải lại dữ liệu."
      );
    } finally {
      setIsConfirmingContact(false);
    }
  };

  // Đảo trạng thái "Cần làm" / "Đã xong" của việc tiếp theo
  const handleToggleAction = async (logId) => {
    try {
      setInteractionError("");
      setBusyLogId(logId);
      await toggleInteractionAction(logId);
    } catch (error) {
      setInteractionError(error.message || "Không thể cập nhật trạng thái việc cần làm.");
    } finally {
      setBusyLogId(null);
    }
  };

  // Xóa 1 ghi chú tương tác
  const handleDeleteInteraction = async (logId) => {
    try {
      setInteractionError("");
      setBusyLogId(logId);
      await deleteInteractionLog(logId);
    } catch (error) {
      setInteractionError(error.message || "Không thể xóa ghi chú.");
    } finally {
      setBusyLogId(null);
    }
  };

  // Chưa chọn học viên (ví dụ tải lại trang): hiện nút quay lại
  if (!client) {
    return (
      <Page className="bg-slate-100 p-4">
        <BackButton onClick={() => navigate(-1)} />
      </Page>
    );
  }

  const isArchived = Boolean(client.isArchived);
  const progress = Math.round((client.packageUsed / client.packageTotal) * 100);
  const remainingSessions = Math.max(0, client.packageTotal - client.packageUsed);
  const additionalPreview = Number(renewAdditional);
  const renewPreviewTotal =
    Number.isInteger(additionalPreview) && additionalPreview > 0
      ? client.packageTotal + additionalPreview
      : client.packageTotal;
  const statusInfo = getStatusBadge(client.status);
  // Số điện thoại chỉ giữ chữ số để tạo link zalo.me chính xác
  const cleanPhone = String(client.phone || "").replace(/\D/g, "");

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: nút quay lại + tên/SĐT + badge trạng thái, chừa capsule phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title line-clamp-2">{client.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="app-page-header__subtitle">{client.phone}</span>
              <span className={statusInfo.className}>{statusInfo.text}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Nội dung cuộn bên dưới header */}
      <div className="p-3 sm:p-4 md:px-8 space-y-4">
      {/* Lỗi API hiển thị ngay trên cùng nội dung */}
      {actionError && (
        <div className="app-alert app-alert--danger space-y-2">
          <p>{actionError}</p>
          {archiveAffectedSessions.length > 0 && (
            <div className="text-left bg-white border border-red-200 rounded-xl p-2.5 space-y-1">
              <p className="text-[11px] font-bold text-red-700">
                Buổi tập cần xử lý trước khi lưu trữ:
              </p>
              {archiveAffectedSessions.map((session) => (
                <p key={session.id} className="text-[11px] text-red-700 leading-snug app-break">
                  • {formatSessionDateDisplay(session)} · {session.time} – {session.workoutType}: {session.reason}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      {isArchived && (
        <div className="app-alert bg-slate-100 border-slate-300 text-slate-700">
          Học viên đã được lưu trữ. Hồ sơ chỉ còn xem lịch sử, không thể chỉnh sửa hoặc gia hạn.
        </div>
      )}
      {/* 3 ô tóm tắt: mục tiêu, gói tập, số ngày chưa tương tác */}
      <div className="grid grid-cols-3 gap-2 w-full">
        <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${pillClasses("goal")}`}>
          <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">Mục tiêu</span>
          <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{client.goal}</span>
        </div>
        <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${pillClasses("package")}`}>
          <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">Gói tập</span>
          <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">Gói {client.packageTotal} buổi</span>
        </div>
        <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${pillClasses("contact", client.inactiveDays)}`}>
          <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">Liên hệ</span>
          <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{inactiveLabel(client.inactiveDays)}</span>
        </div>
      </div>

      {/* Hành động hồ sơ: chỉnh sửa thông tin hoặc lưu trữ mềm */}
      {!isArchived && (
      <div className="app-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              isEditingProfile ? setIsEditingProfile(false) : openEditProfile()
            }
            className="app-btn app-btn--soft app-btn--sm"
          >
            {isEditingProfile ? "Đóng chỉnh sửa" : "Chỉnh sửa hồ sơ"}
          </button>
          {!isEditingProfile && (
            <button
              type="button"
              onClick={() => {
                setShowArchiveConfirm(true);
                setArchiveAffectedSessions([]);
                setActionError("");
              }}
              className="app-btn app-btn--danger-soft app-btn--sm"
            >
              Lưu trữ học viên
            </button>
          )}
        </div>

        {/* Xác nhận lưu trữ ngay trong trang, không dùng Modal */}
        {showArchiveConfirm && !isEditingProfile && (
          <div className="app-alert app-alert--danger bg-red-50 space-y-2.5 text-left">
            <p className="text-xs font-semibold text-red-700 text-center leading-relaxed">
              Xác nhận lưu trữ? Học viên sẽ không thể đăng nhập, các buổi tập tương lai chưa bắt đầu sẽ bị hủy và yêu cầu đổi lịch chờ duyệt sẽ hết hiệu lực. Lịch sử tập và InBody vẫn được giữ lại.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleArchiveClient}
                disabled={isArchiving}
                className="app-btn app-btn--danger app-btn--sm"
              >
                {isArchiving ? "Đang lưu trữ..." : "Xác nhận lưu trữ"}
              </button>
              <button
                type="button"
                onClick={() => setShowArchiveConfirm(false)}
                disabled={isArchiving}
                className="app-btn app-btn--secondary app-btn--sm"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        {isEditingProfile && (
          <form onSubmit={handleEditSubmit} className="space-y-3.5 border-t border-slate-100 pt-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="app-label" htmlFor="client-edit-name">Họ tên</label>
                <input
                  id="client-edit-name"
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditField("name", e.target.value)}
                  className="app-input"
                />
              </div>
              <div>
                <label className="app-label" htmlFor="client-edit-phone">Số điện thoại</label>
                <input
                  id="client-edit-phone"
                  type="tel"
                  inputMode="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditField("phone", e.target.value)}
                  className="app-input"
                />
              </div>
            </div>

            <div>
              <label className="app-label" htmlFor="client-edit-goal">Mục tiêu tập</label>
              <input
                id="client-edit-goal"
                type="text"
                value={editForm.goal}
                onChange={(e) => setEditField("goal", e.target.value)}
                className="app-input"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Gói tập: đã dùng {client.packageUsed}/{client.packageTotal} buổi. Tổng số buổi chỉ thay đổi qua chức năng Gia hạn gói, số buổi đã dùng chỉ tăng khi hoàn thành buổi tập.
              </p>
            </div>

            <div>
              <p className="app-label">Trạng thái</p>
              <div className="flex flex-wrap gap-2">
                {["Đang tập", "Tạm nghỉ", "Hết hạn"].map((statusOption) => (
                  <button
                    key={statusOption}
                    type="button"
                    aria-pressed={editForm.status === statusOption}
                    onClick={() => setEditField("status", statusOption)}
                    className="app-chip"
                  >
                    {statusOption}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="app-label" htmlFor="client-edit-note">Ghi chú</label>
              <textarea
                id="client-edit-note"
                value={editForm.note}
                onChange={(e) => setEditField("note", e.target.value)}
                rows={3}
                className="app-textarea"
                placeholder="Ghi chú về học viên..."
              />
            </div>

            {editError && (
              <div className="app-alert app-alert--danger">{editError}</div>
            )}

            <div className="app-form-actions">
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                disabled={isSavingProfile}
                className="app-btn app-btn--secondary"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="app-btn app-btn--primary"
              >
                {isSavingProfile ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        )}
      </div>
      )}

      {/* Khối Zalo: yêu cầu liên hệ + 2 hành động tách biệt (mở Zalo / xác nhận) */}
      <div className={`app-card ${client.hasUnreadZalo ? "border-blue-300" : ""}`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="app-section-title">Yêu cầu liên hệ Zalo</h2>
          <span className="app-badge app-badge--neutral shrink-0">
            {formatZaloTimeLabel(client.lastZaloTime) || "Chưa có"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            className={`app-badge ${
              client.hasUnreadZalo
                ? "app-badge--warning"
                : "app-badge--success"
            }`}
          >
            {client.hasUnreadZalo ? "Đang chờ liên hệ" : "Đã xác nhận liên hệ"}
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            Yêu cầu #{client.zaloRevision ?? 0}
          </span>
        </div>
        <p className="text-sm text-slate-700 mb-3 leading-relaxed app-break whitespace-pre-line">
          {client.lastZaloMessage || "Chưa có tin nhắn nào."}
        </p>
        {contactError && (
          <div className="app-alert app-alert--danger mb-2">{contactError}</div>
        )}
        {!isArchived && (
          <>
            {/* Thẻ <a> thật: chỉ mở Zalo, KHÔNG tự động xác nhận liên hệ */}
            <a
              href={"https://zalo.me/" + cleanPhone}
              target="_blank"
              rel="noopener noreferrer"
              className="app-btn app-btn--primary app-btn--block no-underline"
              onClick={() => contactClientViaZalo(client.id, client.phone)}
            >
              Mở Zalo
            </a>
            {client.hasUnreadZalo && (
              <button
                type="button"
                onClick={handleConfirmContact}
                disabled={isConfirmingContact}
                className="app-btn app-btn--success app-btn--block mt-2"
              >
                {isConfirmingContact
                  ? "Đang xác nhận..."
                  : "Xác nhận đã liên hệ"}
              </button>
            )}

            {/* Nút đổi lịch nhanh: mở panel chọn khung giờ trống ngay bên dưới */}
            <button
              type="button"
              aria-expanded={showReschedule}
              onClick={() => setShowReschedule(!showReschedule)}
              className="app-btn app-btn--soft app-btn--block mt-2"
            >
              {showReschedule ? "Đóng đổi lịch nhanh" : "Đổi lịch nhanh"}
            </button>

            {showReschedule && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                <ReschedulePanel client={client} onClose={() => setShowReschedule(false)} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Tiến độ buổi tập */}
      <div className="app-card">
        <div className="flex items-center justify-between mb-2">
          <h2 className="app-section-title">Tiến độ buổi tập</h2>
          <span className="font-semibold text-slate-900">{client.packageUsed}/{client.packageTotal}</span>
        </div>
        <div
          className="h-2.5 bg-slate-200 rounded-full overflow-hidden"
          role="progressbar"
          aria-label="Tiến độ buổi tập"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div className="h-full bg-blue-600 rounded-full transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-slate-500 mt-1.5 text-right">
          {progress}% hoàn thành · còn {remainingSessions} buổi
        </p>
      </div>

      {/* Gia hạn gói tập: thao tác riêng, không sửa trực tiếp packageTotal/packageUsed */}
      {!isArchived && (
        <div className="app-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="app-section-title">Gia hạn gói tập</h2>
              <p className="text-xs text-slate-500 block mt-0.5">
                Hiện tại: {client.packageTotal} buổi · đã dùng {client.packageUsed} · còn {remainingSessions}
              </p>
            </div>
            <button
              type="button"
              aria-expanded={showRenewForm}
              onClick={() => {
                setShowRenewForm(!showRenewForm);
                setRenewError("");
                setRenewNotice("");
                setRenewAdditional("");
                setShowArchiveConfirm(false);
                setIsEditingProfile(false);
              }}
              className="app-btn app-btn--soft app-btn--sm shrink-0"
            >
              {showRenewForm ? "Đóng gia hạn" : "Gia hạn gói"}
            </button>
          </div>

          {renewNotice && (
            <div className="app-alert app-alert--success">{renewNotice}</div>
          )}

          {showRenewForm && (
            <form onSubmit={handleRenewSubmit} className="border-t border-slate-100 pt-3 space-y-3">
              <div>
                <label className="app-label" htmlFor="client-renew-amount">
                  Số buổi mua thêm
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {[12, 24].map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={String(renewAdditional) === String(option)}
                      onClick={() => {
                        setRenewAdditional(String(option));
                        setRenewError("");
                      }}
                      className="app-chip"
                    >
                      +{option} buổi
                    </button>
                  ))}
                </div>
                <input
                  id="client-renew-amount"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={renewAdditional}
                  onChange={(e) => {
                    setRenewAdditional(e.target.value);
                    setRenewError("");
                  }}
                  placeholder="Ví dụ: 12"
                  className="app-input"
                />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                <p>Tổng hiện tại: <span className="font-semibold">{client.packageTotal}</span> buổi</p>
                <p>Mua thêm: <span className="font-semibold">{Number.isInteger(additionalPreview) && additionalPreview > 0 ? additionalPreview : 0}</span> buổi</p>
                <p>Tổng sau gia hạn: <span className="font-semibold text-indigo-700">{renewPreviewTotal}</span> buổi</p>
              </div>
              {renewError && (
                <div className="app-alert app-alert--danger">{renewError}</div>
              )}
              <div className="app-form-actions">
                <button
                  type="button"
                  onClick={() => setShowRenewForm(false)}
                  disabled={isRenewing}
                  className="app-btn app-btn--secondary"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isRenewing}
                  className="app-btn app-btn--primary"
                >
                  {isRenewing ? "Đang gia hạn..." : "Xác nhận gia hạn"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Ghi chú chung của học viên */}
      {client.note && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-700 mb-1">Ghi chú chung</p>
          <p className="text-sm text-blue-800 leading-relaxed app-break whitespace-pre-line">{client.note}</p>
        </div>
      )}

      {/* Lịch sử tương tác & Việc cần làm (Tính năng #4 của luận văn) */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Lịch sử tương tác &amp; Việc cần làm
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Ghi lại trao đổi với học viên và theo dõi việc cần làm tiếp theo.
          </p>
        </div>

        {/* Form thêm ghi chú chỉ hiển thị với học viên chưa lưu trữ */}
        {!isArchived ? (
          <form onSubmit={handleAddInteraction} className="app-card space-y-3">
            <div>
              <label className="app-label" htmlFor="interaction-content">
                Nội dung trao đổi <span className="app-required">*</span>
              </label>
              <textarea
                id="interaction-content"
                value={newInteraction.content}
                onChange={(e) =>
                  setNewInteraction({ ...newInteraction, content: e.target.value })
                }
                rows={2}
                className="app-textarea"
                placeholder="Nội dung trao đổi / tình trạng học viên, VD: Báo đau khớp gối..."
                required
              />
            </div>
            <div>
              <label className="app-label" htmlFor="interaction-next-action">
                Việc cần làm tiếp theo
              </label>
              <textarea
                id="interaction-next-action"
                value={newInteraction.nextAction}
                onChange={(e) =>
                  setNewInteraction({ ...newInteraction, nextAction: e.target.value })
                }
                rows={2}
                className="app-textarea"
                placeholder="Việc cần làm tiếp theo, VD: Giảm 20% mức tạ buổi tới"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isAddingInteraction}
                className="app-btn app-btn--primary w-full sm:w-auto"
              >
                {isAddingInteraction ? "Đang lưu..." : "Lưu ghi chú"}
              </button>
            </div>
          </form>
        ) : (
          <div className="app-alert bg-slate-100 border-slate-200 text-slate-600">
            Học viên đã lưu trữ: lịch sử tương tác chỉ được xem, không thể thêm/sửa/xóa.
          </div>
        )}

        {interactionError && (
          <div className="app-alert app-alert--danger">{interactionError}</div>
        )}

        {client.interactionLogs.length === 0 ? (
          <div className="app-card p-6 text-center">
            <p className="text-sm font-medium text-slate-500">
              Chưa có lịch sử tương tác nào
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {client.interactionLogs.map((log) => {
              const isDone = Boolean(log.isActionDone);
              const isBusy = String(busyLogId) === String(log.id);
              const kindBadge = getInteractionKindBadge(log);
              const canMutateLog =
                !isArchived &&
                log.kind === "INTERNAL_NOTE" &&
                log.eventType === "NOTE_CREATED";

              return (
                <div key={log.id} className="app-card">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <span className={`${kindBadge.className} mb-1`}>
                        {kindBadge.label}
                      </span>
                      <p className="text-xs text-slate-500 font-medium">
                        {formatLogTime(log)}
                      </p>
                    </div>
                    {canMutateLog && (
                      <button
                        type="button"
                        onClick={() => handleDeleteInteraction(log.id)}
                        disabled={isBusy}
                        className="app-btn app-btn--danger-soft app-btn--xs shrink-0"
                      >
                        Xóa
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-slate-900 leading-relaxed app-break whitespace-pre-line">
                    {log.content}
                  </p>

                  {log.nextAction ? (
                    <div
                      className={`mt-2.5 rounded-xl border p-3 ${
                        isDone
                          ? "bg-emerald-50 border-emerald-200"
                          : "bg-amber-50 border-amber-200"
                      }`}
                    >
                      {canMutateLog ? (
                        <button
                          type="button"
                          onClick={() => handleToggleAction(log.id)}
                          disabled={isBusy}
                          className="w-full flex items-start gap-2 text-left disabled:opacity-50"
                        >
                          <span
                            className={`mt-0.5 shrink-0 w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-bold ${
                              isDone
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-white border-amber-400 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                          <span className="flex-1 min-w-0">
                            <span
                              className={`block text-xs font-medium leading-snug app-break ${
                                isDone
                                  ? "text-emerald-800 line-through"
                                  : "text-amber-900"
                              }`}
                            >
                              {log.nextAction}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 app-badge ${
                              isDone
                                ? "app-badge--success"
                                : "app-badge--warning"
                            }`}
                          >
                            {isDone ? "Đã xong" : "Cần làm"}
                          </span>
                        </button>
                      ) : (
                        <div className="w-full flex items-start gap-2 text-left">
                          <span className="flex-1 min-w-0 block text-xs font-medium leading-snug text-slate-700 app-break">
                            {log.nextAction}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 mt-2">
                      Không có việc cần làm tiếp theo.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
      </div>
    </Page>
  );
}

// ============================================
// (6) Trang chính: Danh sách học viên (route "/clients")
// ============================================
export default function ClientsPage() {
  const navigate = useNavigate();

  // Lấy học viên + bộ lọc ưu tiên dùng chung từ Context
  const {
    clients,
    setSelectedClient,
    activeClientFilter: activeFilter,
    setActiveClientFilter: setActiveFilter,
    simulateIncomingZaloWebhook,
    contactClientViaZalo,
    confirmClientContact,
  } = useAppContext();

  // Scroll ref riêng biệt cho danh sách học viên
  const scrollRef = useRef(null);

  // Ref trỏ tới đầu danh sách để cuộn xuống ngay sau khi giả lập webhook
  const listTopRef = useRef(null);

  // ----- (2) STATE -----

  // Từ khóa tìm kiếm
  const [searchQuery, setSearchQuery] = useState("");

  // Số học viên đang hiển thị: mỗi lần bấm "Tải thêm" sẽ tăng thêm 20
  const [visibleCount, setVisibleCount] = useState(20);

  // Bật/tắt bảng "Công cụ Demo Đồ Án"
  const [showDemoPanel, setShowDemoPanel] = useState(false);

  // Học viên + nội dung tin nhắn đang chọn trong bộ giả lập webhook
  const [demoClientId, setDemoClientId] = useState(clients.length > 0 ? String(clients[0].id) : "");
  const [demoMessage, setDemoMessage] = useState("");

  // ID học viên đang mở panel "Đổi lịch nhanh" (null = không mở panel nào)
  const [reschedulingClientId, setReschedulingClientId] = useState(null);

  // Thông báo xác nhận sau khi tạo dữ liệu / nhận webhook
  const [demoNotice, setDemoNotice] = useState("");

  // Lỗi backend khi tạo dữ liệu mẫu / giả lập webhook
  const [demoError, setDemoError] = useState("");

  // Khi vào trang: khôi phục vị trí cuộn đã lưu (nếu có)
  useEffect(() => {
    return restoreScroll("scroll_clients", scrollRef);
  }, []);

  // Danh sách đổi (tạo 500 / khôi phục) thì tự chọn lại học viên đầu tiên cho dropdown
  useEffect(() => {
    if (clients.length > 0 && !clients.some((c) => String(c.id) === demoClientId)) {
      setDemoClientId(String(clients[0].id));
    }
  }, [clients]);

  // Đổi bộ lọc hoặc từ khóa tìm kiếm thì hiển thị lại từ 20 học viên đầu
  useEffect(() => {
    setVisibleCount(20);
  }, [activeFilter, searchQuery]);

  // ID hiển thị trên dropdown giả lập: luôn là học viên còn tồn tại,
  // nếu chưa chọn gì thì mặc định lấy học viên đầu tiên (clients[0])
  const demoSelectedId = clients.some((c) => String(c.id) === demoClientId)
    ? demoClientId
    : clients.length > 0
      ? String(clients[0].id)
      : "";

  // ----- SỐ LIỆU CHO PHỄU LỌC ƯU TIÊN -----

  // Số khách đang chờ PT trả lời Zalo
  const unreadCount = clients.filter((c) => c.hasUnreadZalo === true).length;

  // Số khách vắng mặt từ 7 ngày trở lên
  const inactiveCount = clients.filter((c) => c.inactiveDays >= 7).length;

  // Số khách sắp hết gói (còn 1 -> 3 buổi)
  const lowSessionCount = clients.filter((c) => {
    const remaining = c.packageTotal - c.packageUsed;
    return remaining <= 3 && remaining > 0;
  }).length;

  // Các nút phễu lọc kèm số lượng thực tế
  const filters = [
    { key: "all", label: "Tất cả", count: clients.length },
    { key: "unread", label: "Chờ phản hồi Zalo", count: unreadCount },
    { key: "inactive", label: "Vắng mặt >= 7 ngày", count: inactiveCount },
    { key: "lowSession", label: "Sắp hết gói", count: lowSessionCount },
    { key: "active", label: "Đang tập", count: clients.filter((c) => c.status === "Đang tập").length },
  ];

  // ----- (3) LỌC + SẮP XẾP ƯU TIÊN -----

  // 1) Lọc theo từ khóa tìm kiếm (tên hoặc số điện thoại)
  let filteredClients = clients;
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    const qPhone = q.replace(/\s/g, "");
    filteredClients = filteredClients.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.replace(/\s/g, "").includes(qPhone)
    );
  }

  // 2) Lọc theo phễu ưu tiên đang chọn
  if (activeFilter === "unread") {
    filteredClients = filteredClients.filter((c) => c.hasUnreadZalo === true);
  } else if (activeFilter === "inactive") {
    filteredClients = filteredClients.filter((c) => c.inactiveDays >= 7);
  } else if (activeFilter === "lowSession") {
    filteredClients = filteredClients.filter((c) => {
      const remaining = c.packageTotal - c.packageUsed;
      return remaining <= 3 && remaining > 0;
    });
  } else if (activeFilter === "active") {
    filteredClients = filteredClients.filter((c) => c.status === "Đang tập");
  }

  // 3) Luôn giữ học viên đang mở panel "Đổi lịch nhanh" trong danh sách.
  //    Nhờ vậy banner xác nhận không biến mất khi trạng thái Zalo vừa đổi.
  if (reschedulingClientId !== null) {
    const reschedulingClient = clients.find(
      (c) => String(c.id) === String(reschedulingClientId)
    );
    const isVisible = filteredClients.some(
      (c) => String(c.id) === String(reschedulingClientId)
    );
    if (reschedulingClient && !isVisible) {
      filteredClients = [reschedulingClient, ...filteredClients];
    }
  }

  // 4) Ưu tiên: khách có tin Zalo chưa trả lời luôn đứng đầu.
  //    Trong nhóm đó, ai vừa nhắn gần nhất (unreadTimestamp lớn nhất) đứng trước.
  //    Các khách còn lại xếp theo số ngày vắng mặt giảm dần.
  const sortedClients = [...filteredClients].sort((a, b) => {
    if (a.hasUnreadZalo !== b.hasUnreadZalo) {
      return a.hasUnreadZalo ? -1 : 1;
    }
    if (a.hasUnreadZalo && b.hasUnreadZalo) {
      const timeDiff = (b.unreadTimestamp || 0) - (a.unreadTimestamp || 0);
      if (timeDiff !== 0) return timeDiff;
      return b.inactiveDays - a.inactiveDays;
    }
    return b.inactiveDays - a.inactiveDays;
  });

  // 5) Chỉ render 20 học viên mỗi lần để 500+ học viên vẫn mượt
  const visibleClients = sortedClients.slice(0, visibleCount);

  // ----- (4) HANDLERS -----

  // Bấm vào 1 học viên: lưu vị trí cuộn, chọn học viên rồi sang trang chi tiết
  const handleOpenDetail = (client) => {
    saveScroll("scroll_clients", scrollRef);
    setSelectedClient(client);
    markForwardNavigation();
    navigate("/client-detail");
  };

  // Bấm nút "+ Thêm HV": lưu vị trí cuộn rồi sang form thêm học viên
  const handleOpenAdd = () => {
    saveScroll("scroll_clients", scrollRef);
    markForwardNavigation();
    navigate("/client-add");
  };

  // Mở Zalo trả lời + đánh dấu đã liên hệ (xử lý trong Context)
  const handleContactZalo = (clientId, phone) => {
    contactClientViaZalo(clientId, phone);
  };

  // Giả lập webhook "user_send_text" do Zalo Official Account gửi về khi khách nhắn tin
  const handleSimulateWebhook = async (e) => {
    e.preventDefault();
    // Nếu chưa chọn hoặc ID đã cũ sau khi tạo 500 KH thì lấy học viên đầu tiên
    const targetId = demoSelectedId || (clients[0] && clients[0].id);
    // Nếu PT chưa nhập tin nhắn thì dùng tin nhắn mặc định để nút luôn chạy được ngay
    const messageText = demoMessage.trim() || "Thầy ơi tối nay em xin đổi lịch tập nhé!";
    if (!targetId) return;

    const target = clients.find((c) => String(c.id) === String(targetId));
    try {
      setDemoError("");
      setDemoClientId(String(targetId));
      await simulateIncomingZaloWebhook(targetId, messageText);
      // Reset bộ lọc + từ khóa + số thẻ đang hiển thị để học viên vừa nhắn
      // chắc chắn nằm ở vị trí #1 ngay dưới bảng demo
      setActiveFilter("all");
      setSearchQuery("");
      setVisibleCount(20);
      setDemoNotice(
        `Đã nhận webhook "user_send_text" từ ${target ? target.name : "học viên"}: "${messageText}"`
      );
      setDemoMessage("");
      // Cuộn xuống đầu danh sách để PT thấy ngay thẻ đang nhấp nháy màu xanh
      setTimeout(() => {
        if (listTopRef.current) {
          listTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    } catch (error) {
      setDemoNotice("");
      setDemoError(error.message || "Không thể giả lập webhook Zalo.");
    }
  };

  // Bật/tắt panel đổi lịch nhanh của đúng học viên vừa chạm
  const handleToggleReschedule = (clientId) => {
    setReschedulingClientId((currentId) =>
      String(currentId) === String(clientId) ? null : clientId
    );
  };

  // ----- (5) GIAO DIỆN -----
  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: chừa safe-area trên + capsule Zalo bên phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title">Học viên</h1>
            <p className="app-page-header__subtitle">Quản lý học viên</p>
          </div>
        </div>

        {/* Nút bật/tắt bảng công cụ demo */}
        <div className="w-full mt-3">
          <button
            type="button"
            aria-expanded={showDemoPanel}
            className="app-btn app-btn--soft app-btn--sm app-btn--block flex-col gap-0 py-2 whitespace-normal"
            onClick={() => setShowDemoPanel(!showDemoPanel)}
          >
            <span className="text-xs font-bold">Công cụ Demo Zalo</span>
            <span className="text-[10px] font-medium text-blue-600">
              {showDemoPanel ? "Đang mở — nhấn để đóng" : "Nhấn để mở"}
            </span>
          </button>
        </div>
      </div>

      <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-3">
        {/* ----- BẢNG CÔNG CỤ DEMO: TẠO DỮ LIỆU LỚN + GIẢ LẬP WEBHOOK ZALO ----- */}
        {showDemoPanel && (
          <div className="bg-white rounded-xl border border-blue-200 shadow-sm p-4 space-y-4">
            {/* Giả lập khách nhắn tin từ Zalo OA */}
            <form onSubmit={handleSimulateWebhook} className="space-y-2">
              <Text.Title size="medium" className="font-bold text-gray-900 mb-1">Giả lập khách nhắn tin từ Zalo OA</Text.Title>
              <Text className="text-xs text-gray-500 mb-2 block">Chọn học viên, chọn tin nhắn mẫu rồi bấm giả lập.</Text>

              <select
                value={demoSelectedId}
                onChange={(e) => setDemoClientId(e.target.value)}
                className="app-select"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.phone}</option>
                ))}
              </select>

              <div className="flex flex-wrap gap-2">
                {quickMessages.map((message) => (
                  <button
                    key={message}
                    type="button"
                    className="min-h-[36px] rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-medium text-blue-700"
                    onClick={() => setDemoMessage(message)}
                  >
                    {message}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={demoMessage}
                onChange={(e) => setDemoMessage(e.target.value)}
                placeholder="Hoặc nhập tin nhắn khách gửi..."
                className="app-input"
              />

              {/* Dùng <button type="submit"> gốc của HTML: zmp-ui Button dùng htmlType
                  nên type="submit" không kích hoạt submit form */}
              <button
                type="submit"
                disabled={clients.length === 0}
                className="app-btn app-btn--primary app-btn--block"
              >
                Giả lập khách nhắn qua Zalo
              </button>
            </form>

            {/* Thông báo xác nhận webhook / tạo dữ liệu */}
            {demoNotice && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                <Text className="text-xs text-emerald-800 leading-relaxed">{demoNotice}</Text>
              </div>
            )}

            {/* Lỗi backend khi demo (mất kết nối / trùng dữ liệu...) */}
            {demoError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <Text className="text-xs text-red-700 leading-relaxed">{demoError}</Text>
              </div>
            )}
          </div>
        )}

        {/* Ô tìm kiếm và nút thêm học viên */}
        <div className="flex gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <SearchIcon />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc SĐT..."
              className="app-input app-input--search"
            />
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="app-btn app-btn--primary app-btn--sm shrink-0 px-3"
          >
            + Thêm HV
          </button>
        </div>

        {/* Phễu lọc ưu tiên CRM — cùng một kiểu pill sáng, badge số nổi bật */}
        <div className="flex items-center gap-2 overflow-x-auto w-full pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={activeFilter === f.key}
              onClick={() => setActiveFilter(f.key)}
              className="app-chip shrink-0"
            >
              {f.label}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] leading-none flex items-center justify-center text-center whitespace-nowrap ${
                  activeFilter === f.key
                    ? "font-bold bg-white text-blue-700"
                    : "font-semibold bg-white text-slate-700 border border-slate-200/90"
                }`}
              >
                {f.count}
              </span>
            </button>
          ))}
        </div>

        {/* Gợi ý thứ tự ưu tiên để PT biết nên liên hệ ai trước */}
        <Text className="text-[11px] text-gray-500 text-center">
          Thứ tự ưu tiên: khách vừa nhắn Zalo → đang chờ trả lời → vắng mặt lâu nhất
        </Text>

        {/* Danh sách học viên ưu tiên (mỗi dòng gọn, tối đa 20 dòng mỗi lần) */}
        <div ref={listTopRef} className="flex flex-col scroll-mt-40">
          {visibleClients.length > 0 ? (
            visibleClients.map((c) => (
              <ClientRow
                key={c.id}
                client={c}
                onClick={handleOpenDetail}
                onContactZalo={handleContactZalo}
                onConfirmContact={confirmClientContact}
                isRescheduling={String(reschedulingClientId) === String(c.id)}
                onToggleReschedule={handleToggleReschedule}
              />
            ))
          ) : (
            <div className="app-card p-8 text-center">
              <p className="text-base font-bold text-slate-900 mb-1">Không tìm thấy học viên</p>
              <p className="text-sm text-slate-500">
                {searchQuery ? "Thử từ khóa khác hoặc xóa bộ lọc" : "Chưa có học viên nào trong nhóm này."}
              </p>
            </div>
          )}

          {/* Nút tải thêm: chỉ hiện khi còn học viên chưa render */}
          {visibleCount < sortedClients.length && (
            <button
              type="button"
              className="app-btn app-btn--secondary app-btn--block"
              onClick={() => setVisibleCount(visibleCount + 20)}
            >
              Tải thêm học viên ({visibleClients.length}/{sortedClients.length})
            </button>
          )}
        </div>
      </div>
      </div>
    </Page>
  );
}
