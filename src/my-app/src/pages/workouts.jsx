import { Page, Text, Button, useNavigate, Avatar } from "zmp-ui";
import React, { useState, useEffect, useRef } from "react";
import { BackButton, SearchIcon } from "../components/icons";
import WorkSchedulePanel from "../components/work-schedule-panel";
import {
  useAppContext,
  STANDARD_TIME_SLOTS,
  markForwardNavigation,
  markBackNavigation,
} from "../context/AppContext";
import { fetchSlotAvailability } from "../services/api";
import {
  extractYmd,
  formatDateLabelToInputValue,
  formatDateToDateLabel,
  formatDateToDDMMYYYY,
  formatDisplayDateLabelFromYmd,
  formatRequestedDateDisplay,
  formatSessionDateDisplay,
  getNext7DaysCalendar,
  getSessionDateYmd,
  getSessionTimeEligibility,
  getVietnamTodayYmd,
  getVietnamTomorrowYmd,
  parseYMDToLocalDate,
  resolveDisplayDayInfo,
} from "../utils/dateHelper";
import {
  getReminderStatus,
  normalizeSessionStatus,
  REMINDER_STATUS,
  REQUEST_STATUS,
  SESSION_STATUS,
} from "../utils/sessionStatus";
import { saveScroll, restoreScroll } from "../utils/scroll";

// ============================================
// Cấu trúc file: (1) Hàm hỗ trợ + dữ liệu mẫu, (2) State, (3) Handlers, (4) Giao diện
// Danh sách buổi tập nằm trong src/context/AppContext.jsx
// ============================================

// Các hàm hỗ trợ (helpers)
function formatDateLabel(dateStr, fallbackLabel) {
  const ymd = extractYmd(dateStr);
  if (ymd) return formatDisplayDateLabelFromYmd(ymd);
  return fallbackLabel || dateStr || "--";
}

function getStatusStyle(status) {
  switch (normalizeSessionStatus(status)) {
    case SESSION_STATUS.COMPLETED:
      return { bg: "bg-green-100 text-green-800", dot: "bg-green-500" };
    case SESSION_STATUS.SCHEDULED:
      return { bg: "bg-blue-100 text-blue-800", dot: "bg-blue-500" };
    case SESSION_STATUS.CANCELLED:
      return { bg: "bg-red-50 text-red-700", dot: "bg-red-500" };
    case SESSION_STATUS.ABSENT:
      return { bg: "bg-slate-100 text-slate-600", dot: "bg-slate-400" };
    default:
      return { bg: "bg-gray-100 text-gray-800", dot: "bg-gray-500" };
  }
}

function getFocusPillStyle() {
  return "bg-purple-50 text-purple-700 border border-purple-200";
}

function getProgressPillStyle() {
  return "bg-indigo-50 text-indigo-700 border border-indigo-200";
}

function getDatePillStyle() {
  return "bg-teal-50 text-teal-700 border border-teal-200";
}

// Nhãn hiển thị cho 4 trạng thái yêu cầu đổi lịch
function getRequestStatusBadge(status) {
  if (status === REQUEST_STATUS.APPROVED) {
    return {
      label: "Đã duyệt",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (status === REQUEST_STATUS.REJECTED) {
    return {
      label: "Từ chối",
      className: "bg-red-50 text-red-700 border-red-200",
    };
  }
  if (status === REQUEST_STATUS.INVALIDATED) {
    return {
      label: "Không còn hiệu lực",
      className: "bg-slate-100 text-slate-600 border-slate-200",
    };
  }
  return {
    label: "Chờ PT duyệt",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  };
}

function getDayGroup(session) {
  const todayYmd = getVietnamTodayYmd();
  const tomorrowYmd = getVietnamTomorrowYmd();
  const isoDate = getSessionDateYmd(session) || extractYmd(session.date);
  if (!isoDate) return "other";
  if (isoDate === todayYmd) return "today";
  if (isoDate === tomorrowYmd) return "tomorrow";
  if (isoDate < todayYmd) return "past";
  return "other";
}

// Quy định thứ tự ưu tiên hiển thị: chưa hoàn thành lên đầu, đã hoàn thành xuống cuối
const getSessionSortWeight = (status) => {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.SCHEDULED) return 1;
  if (normalized === SESSION_STATUS.COMPLETED) return 2;
  return 3; // "Vắng mặt" hoặc "Đã hủy"
};

// ============================================
// Dải 7 ngày thật tiếp theo (Hôm nay -> +6 ngày)
// Dùng chung cho bảng ca trống, panel đổi lịch và form thêm buổi.
// ============================================
function RealDayStrip({ selectedDateLabel, onSelect }) {
  const days = getNext7DaysCalendar();

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {days.map((day) => {
        const isSelected = selectedDateLabel === day.dateLabel;
        return (
          <button
            key={day.dateLabel}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(day.dateLabel)}
            className={`shrink-0 w-[72px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isSelected
                ? "bg-blue-600 border-blue-600 text-white"
                : "bg-white border-slate-300 text-slate-700"
            }`}
          >
            <span className="text-[11px] font-bold leading-tight">
              {day.shortTitle}
            </span>
            <span
              className={`text-[10px] mt-0.5 ${
                isSelected ? "text-blue-100" : "text-slate-500"
              }`}
            >
              {day.ddmm}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// Ô chọn ngày thật bên ngoài dải 7 ngày
function OtherDatePicker({ selectedDateLabel, onChange }) {
  return (
    <label className="inline-flex items-center justify-center text-center gap-2 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 whitespace-nowrap">
      <span>Chọn ngày khác</span>
      <input
        type="date"
        value={formatDateLabelToInputValue(selectedDateLabel)}
        onChange={onChange}
        aria-label="Chọn ngày khác"
        className="bg-white text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      />
    </label>
  );
}

// Nhãn trạng thái ca trống / ca kín cho PT
function getPtSlotLabel(slot) {
  if (slot.sessionId) {
    return slot.bookedBy ? `Đã có lịch (${slot.bookedBy})` : "Đã có lịch";
  }
  return slot.unavailableReason || "Không khả dụng";
}

// ============================================
// Panel "Đổi lịch nhanh" ngay trong thẻ buổi tập
// ============================================
function RescheduleWorkoutPanel({ session, onClose }) {
  const {
    clients,
    rescheduleSessionById,
    contactClientViaZalo,
  } = useAppContext();
  const [isSubmittingSlot, setIsSubmittingSlot] = useState(false);
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);

  // Ngày đang chọn trong panel (mặc định theo ngày chuẩn của buổi tập)
  const initialSessionYmd = getSessionDateYmd(session);
  const [selectedDay, setSelectedDay] = useState(
    initialSessionYmd
      ? formatDisplayDateLabelFromYmd(initialSessionYmd)
      : "Hôm nay"
  );

  // Thông báo sau khi chuyển lịch thành công
  const [notice, setNotice] = useState(null);

  // Lỗi backend (khung giờ đã kín / mất kết nối) hiển thị ngay trong panel
  const [rescheduleError, setRescheduleError] = useState("");

  // 7 khung giờ thật của ngày đang chọn, tải trực tiếp từ backend
  const [slots, setSlots] = useState([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);

  // Mỗi lần đổi ngày -> gọi GET /sessions/availability để lấy đúng lịch làm việc
  useEffect(() => {
    let isActive = true;

    async function loadSlots() {
      try {
        setIsLoadingSlots(true);
        setRescheduleError("");
        setSlots([]);
        const data = await fetchSlotAvailability(selectedDay);
        if (isActive) setSlots(Array.isArray(data) ? data : []);
      } catch (error) {
        if (isActive) {
          setSlots([]);
          setRescheduleError(
            error.message || "Không tải được lịch trống của PT."
          );
        }
      } finally {
        if (isActive) setIsLoadingSlots(false);
      }
    }

    loadSlots();
    return () => {
      isActive = false;
    };
  }, [selectedDay, slotsRefreshKey]);

  // Tìm học viên thật trong Context để lấy đúng ID và số điện thoại mới nhất
  const targetClient =
    clients.find((c) => String(c.id) === String(session.clientId)) ||
    clients.find((c) => c.name === session.clientName);
  const targetClientId = targetClient ? targetClient.id : session.clientId;
  // Số điện thoại sạch (chỉ giữ chữ số) để mở chat Zalo
  const targetPhone = String(
    (targetClient && targetClient.phone) || session.phone || ""
  ).replace(/\D/g, "");

  // Đổi ngày từ ô lịch thật -> đổi luôn nhãn ngày gửi backend
  const handlePickDate = (event) => {
    if (!event.target.value) return;
    const pickedDate = parseYMDToLocalDate(event.target.value);
    if (pickedDate) setSelectedDay(formatDateToDateLabel(pickedDate));
  };

  // Bấm 1 ca trống: gọi API đổi lịch đúng buổi tập này
  const handlePickSlot = async (slot) => {
    if (isSubmittingSlot || isLoadingSlots || !slot.isAvailable) return;
    setRescheduleError("");
    setNotice(null);
    try {
      setIsSubmittingSlot(true);
      const message = await rescheduleSessionById(
        session.id,
        selectedDay,
        slot.time
      );
      if (!message) return;
      setNotice({ time: slot.time, day: selectedDay, message: message });
      setSlotsRefreshKey((previous) => previous + 1);
    } catch (error) {
      // Hiện message từ NestJS, ví dụ "Khung giờ này đã có học viên đặt"
      setNotice(null);
      setRescheduleError(
        error.message || "Không thể đổi lịch. Vui lòng thử lại."
      );
      setSlotsRefreshKey((previous) => previous + 1);
    } finally {
      setIsSubmittingSlot(false);
    }
  };

  return (
    <div
      className="border-t border-slate-200 bg-slate-50 p-3 mt-3 rounded-b-xl"
      onClick={(event) => event.stopPropagation()}
    >
      {/* Tiêu đề panel + nút đóng */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-xs font-bold text-slate-800 leading-snug">
          Đổi lịch cho {session.clientName}
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 px-2 py-0.5 rounded-md bg-white border border-slate-300 text-slate-600 text-[11px] font-semibold flex items-center justify-center text-center"
          >
            Đóng
          </button>
        )}
      </div>

      {/* Lịch hiện tại + ngày đang chọn theo lịch thật */}
      <p className="text-[11px] text-slate-500 mb-1">
        Lịch hiện tại: {formatSessionDateDisplay(session)} | {session.time}
      </p>
      <p className="text-[11px] font-bold text-blue-700 mb-2">
        {resolveDisplayDayInfo(selectedDay)}
      </p>

      {/* Dải 7 ngày thật + ô chọn ngày khác */}
      <div className="space-y-2 mb-2">
        <RealDayStrip selectedDateLabel={selectedDay} onSelect={setSelectedDay} />
        <OtherDatePicker
          selectedDateLabel={selectedDay}
          onChange={handlePickDate}
        />
      </div>

      {/* Lưới khung giờ: xanh = trống, xám = đã kín / PT nghỉ / bị chặn */}
      {isLoadingSlots ? (
        <p className="text-xs text-slate-400 py-2 text-center">
          Đang tải lịch trống...
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {slots.map((slot) =>
            slot.isAvailable ? (
              <button
                key={slot.time}
                type="button"
                disabled={isSubmittingSlot}
                onClick={() => handlePickSlot(slot)}
                className={`bg-emerald-50 hover:bg-emerald-100 active:bg-emerald-200 border border-emerald-300 text-emerald-800 rounded-lg p-2 text-xs font-semibold flex flex-col items-center justify-center text-center ${
                  isSubmittingSlot ? "opacity-50 cursor-not-allowed" : ""
                }`}
              >
                <span className="font-bold">{slot.time}</span>
                <span className="text-[10px] mt-0.5">
                  {isSubmittingSlot ? "Đang xử lý..." : "Còn trống - Chạm để chốt"}
                </span>
              </button>
            ) : (
              <div
                key={slot.time}
                className="bg-slate-100 border border-slate-200 text-slate-400 rounded-lg p-2 text-xs flex flex-col items-center justify-center text-center cursor-not-allowed"
              >
                <span className="font-bold">{slot.time}</span>
                <span className="text-[10px] mt-0.5 line-clamp-2">
                  {getPtSlotLabel(slot)}
                </span>
              </div>
            )
          )}
        </div>
      )}

      {/* Lỗi backend khi đổi lịch */}
      {rescheduleError && (
        <div className="mt-3 bg-red-50 border border-red-300 text-red-700 text-[11px] font-semibold rounded-lg p-2.5 text-center">
          {rescheduleError}
        </div>
      )}

      {/* Banner xác nhận + nút báo khách qua Zalo */}
      {notice && (
        <div className="mt-3 bg-emerald-50 border border-emerald-300 rounded-lg p-2.5">
          <p className="text-[11px] font-semibold text-emerald-800 text-center">
            Đã chuyển lịch sang {notice.time} ({notice.day}) &amp; copy tin nhắn!
          </p>
          <p className="text-[11px] text-emerald-700 mt-1 leading-snug">{notice.message}</p>
          {/* Thẻ <a> thật: iOS/Zalo WebView luôn mở thẳng cuộc trò chuyện Zalo.
              Chỉ stopPropagation + copy tin nhắn, TUYỆT ĐỐI KHÔNG preventDefault */}
          <a
            href={"https://zalo.me/" + targetPhone}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              event.stopPropagation();
              // Copy lại tin nhắn xác nhận để PT dán vào cửa sổ chat
              if (notice.message && navigator.clipboard) {
                navigator.clipboard.writeText(notice.message).catch(() => {});
              }
              contactClientViaZalo(targetClientId, targetPhone);
            }}
            className="mt-2 w-full py-2 px-3 rounded-lg bg-blue-600 active:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center text-center no-underline"
          >
            Báo khách qua Zalo
          </a>
        </div>
      )}
    </div>
  );
}

// ============================================
// Session Card Component
// ============================================
function SessionCard({
  session,
  client,
  onClick,
  onComplete,
  onRemindDone,
  onCancel,
  isRescheduling,
  onToggleReschedule,
  isBusy = false,
}) {
  const businessStatus = normalizeSessionStatus(session.status);
  const statusStyle = getStatusStyle(businessStatus);
  const reminderStatus = getReminderStatus(session);
  const isUpcoming = businessStatus === SESSION_STATUS.SCHEDULED;
  const eligibility = getSessionTimeEligibility(session);

  // Khóa thao tác với buổi đã chốt lịch sử (hoàn thành / hủy / vắng)
  const isLocked =
    businessStatus === SESSION_STATUS.COMPLETED ||
    businessStatus === SESSION_STATUS.CANCELLED ||
    businessStatus === SESSION_STATUS.ABSENT;

  // Trạng thái mở xác nhận hủy và cảnh báo hết buổi
  const [showCancelOptions, setShowCancelOptions] = useState(false);
  const [actionWarning, setActionWarning] = useState("");

  // Buổi chưa hoàn thành luôn lấy số buổi thực tế của học viên -> đồng bộ tức thì
  const progressLabel =
    isUpcoming && client
      ? `Buổi ${client.packageUsed}/${client.packageTotal}`
      : session.progressText || session.sessionNumber;

  // Chặn hoàn thành khi gói đã hết buổi và hiện cảnh báo ngay trong thẻ
  const handleCompleteClick = () => {
    if (isBusy) return;
    if (
      client &&
      Number(client.packageUsed) >= Number(client.packageTotal)
    ) {
      setActionWarning(
        "Gói tập đã hết buổi, vui lòng gia hạn trong hồ sơ học viên nếu cần."
      );
      return;
    }
    setActionWarning("");
    onComplete(session.id);
  };

  return (
    <div
      className="bg-white rounded-xl border border-slate-300 shadow-sm p-4 cursor-pointer hover:bg-slate-50 transition-colors"
      onClick={(e) => {
        if (!e.target.closest('button')) onClick(session);
      }}
    >
      <div className="flex items-start gap-3">
        <Avatar size="medium" src={`https://i.pravatar.cc/150?u=${session.id}`} alt={session.clientName} />
        <div className="flex-1 min-w-0">
          {/* Top row: Time badge + Status + trạng thái nhắc lịch riêng */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="inline-flex items-center justify-center px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold flex-shrink-0">
              {session.time}
            </div>
            <div className="flex items-center justify-end gap-1.5 flex-wrap">
              <span className={`justify-center text-center inline-flex items-center whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-full ${statusStyle.bg} flex-shrink-0`}>
                {businessStatus}
              </span>
              {isUpcoming && (
                <span
                  className={`inline-flex items-center justify-center whitespace-nowrap px-2 py-1 text-[10px] font-semibold rounded-full border ${
                    reminderStatus === REMINDER_STATUS.REMINDED
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  {reminderStatus}
                </span>
              )}
            </div>
          </div>
          {isUpcoming && eligibility.isOverdue && (
            <div className="mb-2 text-[11px] font-semibold text-amber-700">
              Quá giờ chưa ghi nhận kết quả
            </div>
          )}

          {/* Client Name & Phone */}
          <div className="flex flex-col items-start gap-1 mb-2">
            <Text.Title size="medium" className="font-semibold text-gray-900 truncate">{session.clientName}</Text.Title>
            <Text className="text-xs text-slate-500">{session.phone}</Text>
          </div>

          {/* Colored Pill Boxes: Focus, Progress, Date — strict grid-cols-3, never wraps */}
          <div className="grid grid-cols-3 gap-2 w-full mt-3">
            <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getFocusPillStyle()}`}>
              <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NỘI DUNG</span>
              <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{session.workoutType || session.focus}</span>
            </div>
            <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getProgressPillStyle()}`}>
              <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">TIẾN ĐỘ</span>
              <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{progressLabel}</span>
            </div>
            <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getDatePillStyle()}`}>
              <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NGÀY TẬP</span>
              <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{formatDateLabel(session.date, session.dateLabel)}</span>
            </div>
          </div>

          {/* Thao tác chỉ hiện với buổi chưa chốt lịch sử */}
          {!isLocked && (
            <>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {isUpcoming && eligibility.canComplete && (
                  <Button
                    variant="primary"
                    size="small"
                    disabled={isBusy}
                    className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCompleteClick();
                    }}
                  >
                    Hoàn thành
                  </Button>
                )}
                {isUpcoming && eligibility.canRemind && (
                  <Button
                    variant="outline"
                    size="small"
                    disabled={isBusy}
                    className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isBusy) onRemindDone(session.id);
                    }}
                  >
                    Đã nhắc lịch
                  </Button>
                )}
                {isUpcoming && (eligibility.canCancel || eligibility.canAbsent) && (
                  <Button
                    variant="outline"
                    size="small"
                    disabled={isBusy}
                    className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isBusy) return;
                      setActionWarning("");
                      setShowCancelOptions((previous) => !previous);
                    }}
                  >
                    Hủy / Vắng
                  </Button>
                )}
                {isUpcoming && eligibility.canReschedule && (
                  <Button
                    variant="outline"
                    size="small"
                    className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleReschedule(session.id);
                    }}
                  >
                    Đổi lịch nhanh
                  </Button>
                )}
              </div>

              {/* Cảnh báo gói tập đã hết buổi */}
              {actionWarning && (
                <div className="mt-2 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium rounded-lg p-2.5 text-center">
                  {actionWarning}
                </div>
              )}

              {/* Xác nhận hủy buổi / khách vắng mặt ngay trong thẻ */}
              {showCancelOptions && (
                <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold text-red-700 text-center">
                    Chọn cách xử lý buổi tập
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {eligibility.canCancel && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isBusy) return;
                          setShowCancelOptions(false);
                          onCancel(session.id, "Đã hủy");
                        }}
                        className="inline-flex items-center justify-center text-center px-3 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        Hủy buổi (Trả lịch trống)
                      </button>
                    )}
                    {eligibility.canAbsent && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isBusy) return;
                          setShowCancelOptions(false);
                          onCancel(session.id, "Vắng mặt");
                        }}
                        className="inline-flex items-center justify-center text-center px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        Khách vắng mặt (No-show)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowCancelOptions(false);
                      }}
                      className="inline-flex items-center justify-center text-center px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Notes preview for completed/rescheduled */}
          {!isUpcoming && session.notes && session.notes.length > 0 && (
            <div className="pt-2">
              <Text className="text-xs text-gray-500 line-clamp-2">
                {session.notes[session.notes.length - 1].time} - {session.notes[session.notes.length - 1].text}
              </Text>
            </div>
          )}
        </div>
      </div>

      {/* Panel đổi lịch mở ngay trong thẻ buổi tập (không cho buổi đã chốt) */}
      {isRescheduling && !isLocked && !isBusy && (
        <RescheduleWorkoutPanel
          session={session}
          onClose={() => onToggleReschedule(session.id)}
        />
      )}
    </div>
  );
}

// ============================================
// Trang form thêm buổi tập (route "/workout-add")
// ============================================
export function WorkoutAddView() {
  const navigate = useNavigate();
  const {
    clients,
    sessions,
    addSession,
    prefillWorkoutSlot,
    setPrefillWorkoutSlot,
  } = useAppContext();

  // Scroll ref riêng biệt cho màn hình này
  const scrollRef = useRef(null);

  // Màn hình thêm buổi tập luôn bắt đầu từ đầu trang (scrollTop = 0)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, []);

  // Kiểm tra điều kiện đặt lịch giống backend (học viên Đang tập + còn buổi trống)
  const getClientBookingState = (client) => {
    if (!client) {
      return { eligible: false, reason: "Không tìm thấy học viên", remaining: 0, scheduled: 0, available: 0 };
    }
    const remainingRaw =
      Number(client.packageTotal) - Number(client.packageUsed);
    const scheduled = sessions.filter(
      (session) =>
        String(session.clientId) === String(client.id) &&
        normalizeSessionStatus(session.status) === SESSION_STATUS.SCHEDULED
    ).length;
    const availableRaw = remainingRaw - scheduled;
    const remaining = Math.max(0, remainingRaw);
    const available = Math.max(0, availableRaw);
    if (client.status !== "Đang tập") {
      return {
        eligible: false,
        reason: `Học viên đang ở trạng thái "${client.status}"`,
        remaining,
        scheduled,
        available,
      };
    }
    if (availableRaw <= 0) {
      return {
        eligible: false,
        reason: "Học viên không còn buổi có thể đặt",
        remaining,
        scheduled,
        available,
      };
    }
    return { eligible: true, reason: "", remaining, scheduled, available };
  };

  // Học viên đang chọn: mặc định học viên đầu tiên đủ điều kiện
  const [selectedClientId, setSelectedClientId] = useState(() => {
    const firstEligible = clients.find(
      (client) => getClientBookingState(client).eligible
    );
    return firstEligible ? String(firstEligible.id) : "";
  });

  const selectedClient = clients.find(
    (client) => String(client.id) === String(selectedClientId)
  );
  const selectedBookingState = getClientBookingState(selectedClient);
  const remainingSessions = selectedBookingState.remaining;
  const scheduledSessions = selectedBookingState.scheduled;
  const availableToBook = selectedBookingState.available;

  // Ngày tập + khung giờ lấy từ ca trống PT vừa bấm
  const [dateLabel, setDateLabel] = useState(prefillWorkoutSlot?.dateLabel || "Hôm nay");
  const [timeSlot, setTimeSlot] = useState(prefillWorkoutSlot?.time || STANDARD_TIME_SLOTS[0]);

  // Nội dung buổi tập và ghi chú / bài tập chi tiết
  const [workoutType, setWorkoutType] = useState("");
  const [note, setNote] = useState("");

  // Thông báo lỗi nhỏ khi thiếu dữ liệu
  const [formError, setFormError] = useState("");
  // Chặn submit lặp
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Gợi ý nội dung buổi tập để PT bấm nhanh, không cần gõ
  const workoutPresets = [
    "Thân trên - Ngực & Tay sau",
    "Thân dưới - Chân & Mông",
    "Lưng - Xô & Tay trước",
    "Cardio & Core giảm mỡ",
    "Full Body tổng hợp",
  ];

  // Giữ lựa chọn là học viên đủ điều kiện; nếu không còn thì chọn người đầu tiên đủ điều kiện
  useEffect(() => {
    const currentStillEligible = clients.some(
      (client) =>
        String(client.id) === String(selectedClientId) &&
        getClientBookingState(client).eligible
    );
    if (currentStillEligible) return;
    const firstEligible = clients.find(
      (client) => getClientBookingState(client).eligible
    );
    setSelectedClientId(firstEligible ? String(firstEligible.id) : "");
  }, [clients, sessions, selectedClientId]);

  // Khi PT bấm ca trống ở trang Lịch -> cập nhật lại ngày + giờ trong form
  useEffect(() => {
    if (prefillWorkoutSlot) {
      setDateLabel(prefillWorkoutSlot.dateLabel);
      setTimeSlot(prefillWorkoutSlot.time);
    }
  }, [prefillWorkoutSlot]);

  // 7 khung giờ thật của ngày đang chọn (tải trực tiếp từ backend)
  const [slots, setSlots] = useState([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState("");

  // Đổi ngày -> tải đúng ca trống, đồng thời tự chọn ca trống đầu tiên nếu ca cũ đã kín
  useEffect(() => {
    let isActive = true;

    async function loadSlots() {
      try {
        setIsLoadingSlots(true);
        setSlotError("");
        const data = await fetchSlotAvailability(dateLabel);
        const nextSlots = Array.isArray(data) ? data : [];
        if (!isActive) return;

        setSlots(nextSlots);
        setTimeSlot((currentTime) => {
          const currentSlot = nextSlots.find(
            (slot) => slot.time === currentTime
          );
          if (currentSlot && currentSlot.isAvailable) return currentTime;
          const firstFreeSlot = nextSlots.find((slot) => slot.isAvailable);
          return firstFreeSlot ? firstFreeSlot.time : currentTime;
        });
      } catch (error) {
        if (isActive) {
          setSlots([]);
          setSlotError(error.message || "Không tải được lịch trống của PT.");
        }
      } finally {
        if (isActive) setIsLoadingSlots(false);
      }
    }

    loadSlots();
    return () => {
      isActive = false;
    };
  }, [dateLabel]);

  // Đổi ngày từ ô lịch thật -> đổi luôn nhãn ngày gửi backend
  const handlePickDate = (event) => {
    if (!event.target.value) return;
    const pickedDate = parseYMDToLocalDate(event.target.value);
    if (pickedDate) setDateLabel(formatDateToDateLabel(pickedDate));
  };

  // Lưu buổi tập: kiểm tra dữ liệu -> gọi API -> quay lại trang Lịch
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!selectedClientId || !selectedClient) {
      setFormError("Vui lòng chọn học viên.");
      return;
    }
    const bookingState = getClientBookingState(selectedClient);
    if (!bookingState.eligible) {
      setFormError(bookingState.reason || "Học viên không đủ điều kiện đặt lịch.");
      return;
    }
    if (!workoutType.trim()) {
      setFormError("Vui lòng chọn hoặc nhập nội dung buổi tập.");
      return;
    }

    // Không cho lưu vào khung giờ đã có người đặt
    const selectedSlot = slots.find((slot) => slot.time === timeSlot);
    if (!selectedSlot || !selectedSlot.isAvailable) {
      setFormError("Khung giờ này đã kín. Vui lòng chọn khung giờ còn trống.");
      return;
    }

    try {
      setFormError("");
      setIsSubmitting(true);
      await addSession({
        clientId: selectedClientId,
        dateLabel: dateLabel,
        time: timeSlot,
        workoutType: workoutType.trim(),
        note: note.trim(),
      });

      // Giữ lại ngày + giờ vừa lưu để bảng Ca trống quay về đúng ngày đó
      setPrefillWorkoutSlot({ dateLabel: dateLabel, time: timeSlot });
      markBackNavigation();
      navigate(-1);
    } catch (error) {
      // Hiện lỗi 409 "Khung giờ này đã có học viên đặt" ngay trên form
      setFormError(error.message || "Không thể lưu buổi tập. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-28 bg-slate-100">
      {/* Header nền trắng đặc, sticky từ mép trên để chặn nội dung lọt qua tai thỏ */}
      <div
        className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full flex items-center gap-3 px-3 sm:px-4 md:px-8 pb-3 pr-24"
        style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 36px)' }}
      >
        <BackButton onClick={() => navigate(-1)} />
        <Text.Title size="xLarge" className="font-bold text-gray-900">Thêm buổi tập mới</Text.Title>
      </div>

      <div className="p-3 sm:p-4 md:px-8">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1) Chọn học viên */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Học viên <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="w-full h-10 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {!selectedClientId && (
              <option value="" disabled>
                Không có học viên đủ điều kiện đặt lịch
              </option>
            )}
            {clients.map((c) => {
              const state = getClientBookingState(c);
              return (
                <option
                  key={c.id}
                  value={String(c.id)}
                  disabled={!state.eligible}
                >
                  {c.name} - {c.phone}
                  {state.eligible ? "" : ` (${state.reason})`}
                </option>
              );
            })}
          </select>
          {selectedClient && selectedBookingState.eligible && (
            <p className="text-[11px] text-slate-500 leading-snug">
              Còn {remainingSessions} buổi chưa dùng · Đã đặt {scheduledSessions} buổi sắp tới · Có thể đặt thêm {availableToBook} buổi
            </p>
          )}
          {selectedClient && !selectedBookingState.eligible && (
            <p className="text-[11px] text-amber-700 leading-snug">
              Không thể đặt lịch: {selectedBookingState.reason}
            </p>
          )}
          {clients.length > 0 && !clients.some((c) => getClientBookingState(c).eligible) && (
            <p className="text-[11px] text-amber-700 leading-snug">
              Chỉ học viên Đang tập và còn buổi trống mới được đặt lịch.
            </p>
          )}
        </div>

        {/* 2) Chọn ngày tập theo lịch thật 7 ngày */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Ngày tập <span className="text-red-500">*</span>
          </label>
          <RealDayStrip
            selectedDateLabel={dateLabel}
            onSelect={setDateLabel}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-blue-700">
              {resolveDisplayDayInfo(dateLabel)}
            </p>
            <OtherDatePicker
              selectedDateLabel={dateLabel}
              onChange={handlePickDate}
            />
          </div>
        </div>

        {/* 3) Chọn khung giờ còn trống */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Khung giờ <span className="text-red-500">*</span>
          </label>
          {isLoadingSlots ? (
            <p className="text-xs text-slate-400 py-2 text-center">
              Đang tải lịch trống...
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {slots.map((slot) => {
                const isSelected = slot.time === timeSlot;
                return (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={!slot.isAvailable}
                    onClick={() => {
                      if (slot.isAvailable) setTimeSlot(slot.time);
                    }}
                    className={`rounded-lg p-2 text-xs font-semibold flex flex-col items-center justify-center text-center border ${
                      !slot.isAvailable
                        ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                        : isSelected
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "bg-emerald-50 border-emerald-300 text-emerald-800 active:bg-emerald-100"
                    }`}
                  >
                    <span className="font-bold">{slot.time}</span>
                    <span className="text-[10px] mt-0.5">
                      {!slot.isAvailable
                        ? getPtSlotLabel(slot)
                        : isSelected
                          ? "Đang chọn"
                          : "Còn trống"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {slotError && (
            <p className="text-[11px] text-red-600 font-medium text-center">
              {slotError}
            </p>
          )}
        </div>

        {/* 4) Chọn nội dung buổi tập: pill gợi ý + ô nhập tự do */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <label className="text-sm font-semibold text-slate-700 block">
            Nội dung buổi tập <span className="text-red-500">*</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {workoutPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setWorkoutType(preset)}
                className={`flex items-center justify-center text-center whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold border ${
                  workoutType === preset
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={workoutType}
            onChange={(e) => setWorkoutType(e.target.value)}
            placeholder="Hoặc nhập nội dung khác..."
            className="w-full h-10 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* 5) Ghi chú / bài tập chi tiết */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <label className="text-sm font-semibold text-slate-700 block">
            Ghi chú / Bài tập chi tiết
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white text-gray-900"
            placeholder="Ví dụ: Khởi động 10 phút, bench press 4x8..."
          />
        </div>

        {/* Thông báo lỗi khi thiếu dữ liệu */}
        {formError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-3 text-center">
            {formError}
          </div>
        )}

        {/* Nút Hủy / Lưu buổi tập */}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => navigate(-1)}
            className="inline-flex items-center justify-center text-center h-10 px-4 rounded-lg border border-gray-300 bg-white text-sm font-semibold text-gray-700 active:bg-gray-50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={
              isSubmitting ||
              !selectedClientId ||
              !selectedBookingState.eligible
            }
            className={`inline-flex items-center justify-center text-center h-10 px-4 rounded-lg text-sm font-semibold text-white shadow-sm ${
              isSubmitting ||
              !selectedClientId ||
              !selectedBookingState.eligible
                ? "bg-blue-300"
                : "bg-blue-600 active:bg-blue-700"
            }`}
          >
            {isSubmitting ? "Đang lưu..." : "Lưu buổi tập"}
          </button>
        </div>
      </form>
      </div>
      </div>
    </Page>
  );
}

// ============================================
// Trang chi tiết buổi tập (route "/workout-detail")
// ============================================
export function WorkoutDetailView() {
  const navigate = useNavigate();
  const {
    selectedSession: session,
    clients,
    completeSession,
    cancelSession,
    remindSession,
  } = useAppContext();

  // Scroll ref riêng biệt cho màn hình này
  const scrollRef = useRef(null);

  // Màn hình chi tiết buổi tập luôn bắt đầu từ đầu trang (scrollTop = 0)
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, []);

  // Bản sao buổi tập đang xem
  const [localSession, setLocalSession] = useState(session);

  // Lỗi backend khi đổi trạng thái buổi tập
  const [detailError, setDetailError] = useState('');
  // Chặn double submit khi hoàn thành / hủy / nhắc lịch
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    setLocalSession(session);
  }, [session]);

  // Chưa chọn buổi tập (ví dụ tải lại trang): hiện nút quay lại
  if (!localSession) {
    return (
      <Page className="bg-slate-100 p-4">
        <BackButton onClick={() => navigate(-1)} />
      </Page>
    );
  }

  const client =
    clients.find((c) => String(c.id) === String(localSession.clientId)) ||
    clients.find((c) => c.name === localSession.clientName);

  const businessStatus = normalizeSessionStatus(localSession.status);
  const statusStyle = getStatusStyle(businessStatus);
  const reminderStatus = getReminderStatus(localSession);
  const eligibility = getSessionTimeEligibility(localSession);

  // Buổi chưa hoàn thành hiển thị tiến độ thực tế của học viên
  const isUpcomingDetail = businessStatus === SESSION_STATUS.SCHEDULED;
  const detailProgressLabel =
    isUpcomingDetail && client
      ? `Buổi ${client.packageUsed}/${client.packageTotal}`
      : localSession.progressText || localSession.sessionNumber;

  // Đổi trạng thái buổi tập: hoàn thành / nhắc lịch / hủy gọi đúng API nghiệp vụ
  const handleStatusChange = async (newStatus) => {
    if (isUpdatingStatus) return;
    setDetailError('');

    // Chặn hoàn thành khi gói đã hết buổi
    if (
      newStatus === SESSION_STATUS.COMPLETED &&
      client &&
      Number(client.packageUsed) >= Number(client.packageTotal)
    ) {
      setDetailError(
        'Gói tập đã hết buổi, vui lòng gia hạn trong hồ sơ học viên nếu cần.'
      );
      return;
    }

    try {
      setIsUpdatingStatus(true);
      if (newStatus === SESSION_STATUS.COMPLETED) {
        await completeSession(localSession.id);
        setLocalSession((previous) => ({ ...previous, status: SESSION_STATUS.COMPLETED }));
      } else if (newStatus === SESSION_STATUS.SCHEDULED) {
        // Nút "Đã nhắc lịch": chỉ cập nhật reminderStatus, giữ nguyên business status
        await remindSession(localSession.id);
        setLocalSession((previous) => ({
          ...previous,
          status: SESSION_STATUS.SCHEDULED,
          reminderStatus: REMINDER_STATUS.REMINDED,
        }));
      } else if (
        newStatus === SESSION_STATUS.CANCELLED ||
        newStatus === SESSION_STATUS.ABSENT
      ) {
        await cancelSession(localSession.id, newStatus);
        setLocalSession((previous) => ({ ...previous, status: newStatus }));
      }
    } catch (error) {
      setDetailError(
        error.message || 'Không thể cập nhật trạng thái buổi tập.'
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-28 bg-slate-100">
      {/* Header nền trắng đặc, sticky từ mép trên để chặn nội dung lọt qua tai thỏ */}
      <div
        className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full flex items-center gap-3 px-3 sm:px-4 md:px-8 pb-3 pr-24"
        style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 36px)' }}
      >
        <BackButton onClick={() => navigate(-1)} />
        <div className="flex-1 min-w-0">
          <Text.Title size="xLarge" className="font-bold text-gray-900 truncate">Chi tiết buổi tập</Text.Title>
          <Text className="text-sm text-gray-500">{localSession.clientName} • {formatDateLabel(localSession.date, localSession.dateLabel)}</Text>
        </div>
      </div>

      {/* Nội dung cuộn bên dưới header */}
      <div className="p-3 sm:p-4 md:px-8 space-y-4">
      {/* Lỗi backend khi đổi trạng thái */}
      {detailError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-3 text-center">
          {detailError}
        </div>
      )}
      {/* Main Info Card */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 space-y-4">
        {/* Time & Status */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex items-center justify-center px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
            {localSession.time}
          </div>
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <span className={`justify-center text-center inline-flex items-center whitespace-nowrap px-3 py-1.5 text-sm font-medium rounded-full ${statusStyle.bg}`}>
              {businessStatus}
            </span>
            {isUpcomingDetail && (
              <span
                className={`inline-flex items-center justify-center whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-full border ${
                  reminderStatus === REMINDER_STATUS.REMINDED
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {reminderStatus}
              </span>
            )}
          </div>
        </div>
        {isUpcomingDetail && eligibility.isOverdue && (
          <div className="text-xs font-semibold text-amber-700">
            Quá giờ chưa ghi nhận kết quả
          </div>
        )}

        {/* Client Info */}
        <div className="flex items-center gap-3 pt-2">
          <Avatar size="large" src={client?.avatar || `https://i.pravatar.cc/150?u=${localSession.clientId || localSession.id}`} alt={localSession.clientName} />
          <div className="flex-1 min-w-0">
            <Text.Title size="medium" className="font-semibold text-gray-900">{localSession.clientName}</Text.Title>
            <Text className="text-xs text-slate-500">{localSession.phone}</Text>
          </div>
        </div>

        {/* Colored Pill Boxes — strict grid-cols-3, never wraps */}
        <div className="grid grid-cols-3 gap-2 w-full pt-2">
          <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getFocusPillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NỘI DUNG</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{localSession.workoutType || localSession.focus}</span>
          </div>
          <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getProgressPillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">TIẾN ĐỘ</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{detailProgressLabel}</span>
          </div>
          <div className={`flex flex-col items-center justify-center text-center p-2 rounded-xl min-w-0 ${getDatePillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NGÀY TẬP</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{formatDateLabel(localSession.date, localSession.dateLabel)}</span>
          </div>
        </div>
      </div>

      {/* Bài tập dự kiến của buổi tập (lấy từ trường exercises) */}
      {localSession.exercises && localSession.exercises.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-300 p-4 space-y-2">
          <Text.Title size="medium" className="font-bold text-gray-900">Bài tập dự kiến</Text.Title>
          <div className="space-y-1.5">
            {localSession.exercises.map((exercise, index) => (
              <div key={index} className="flex items-start gap-2">
                <span className="shrink-0 w-5 h-5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold flex items-center justify-center text-center">
                  {index + 1}
                </span>
                <Text className="text-sm text-gray-700 leading-snug">{exercise}</Text>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ghi chú buổi tập: chỉ đọc từ Session.note (không có chỉnh sửa local-only) */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 space-y-3">
        <Text.Title size="medium" className="font-bold text-gray-900">Ghi chú buổi tập</Text.Title>
        {localSession.notes && localSession.notes.length > 0 ? (
          <div className="space-y-2">
            {localSession.notes.slice().reverse().map((note, idx) => (
              <div key={note.id ?? idx} className="bg-slate-50 rounded-lg p-3 border border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] opacity-75 uppercase">Ghi chú</span>
                <Text className="text-xs text-gray-700 whitespace-pre-line">{note.text}</Text>
              </div>
            ))}
          </div>
        ) : (
          <Text className="text-xs text-slate-500">Buổi tập này chưa có ghi chú.</Text>
        )}
      </div>

      {/* Thao tác cho buổi chưa hoàn thành */}
      {businessStatus === SESSION_STATUS.SCHEDULED && (
        <div className="bg-white rounded-xl border border-slate-300 p-4 space-y-2">
          <Text className="font-medium text-gray-900">Cập nhật trạng thái</Text>
          <div className="flex flex-wrap justify-center gap-2">
            {eligibility.canComplete && (
              <Button
                variant="primary"
                size="small"
                disabled={isUpdatingStatus}
                className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                onClick={() => handleStatusChange(SESSION_STATUS.COMPLETED)}
              >
                Hoàn thành
              </Button>
            )}
            {eligibility.canRemind && (
              <Button
                variant="outline"
                size="small"
                disabled={isUpdatingStatus}
                className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                onClick={() => handleStatusChange(SESSION_STATUS.SCHEDULED)}
              >
                Đã nhắc lịch
              </Button>
            )}
            {eligibility.canCancel && (
              <Button
                variant="outline"
                size="small"
                disabled={isUpdatingStatus}
                className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                onClick={() => handleStatusChange(SESSION_STATUS.CANCELLED)}
              >
                Hủy buổi (Trả lịch trống)
              </Button>
            )}
            {eligibility.canAbsent && (
              <Button
                variant="outline"
                size="small"
                disabled={isUpdatingStatus}
                className="inline-flex items-center justify-center text-center w-auto px-4 py-1.5 text-xs font-medium rounded-lg"
                onClick={() => handleStatusChange(SESSION_STATUS.ABSENT)}
              >
                Khách vắng mặt (No-show)
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Buổi đã chốt lịch sử: khóa toàn bộ thao tác */}
      {(businessStatus === SESSION_STATUS.COMPLETED ||
        businessStatus === SESSION_STATUS.CANCELLED ||
        businessStatus === SESSION_STATUS.ABSENT) && (
        <div
          className={`border rounded-xl p-4 ${
            businessStatus === SESSION_STATUS.COMPLETED
              ? "bg-green-50 border-green-200"
              : "bg-slate-50 border-slate-200"
          }`}
        >
          <Text
            className={`font-medium ${
              businessStatus === SESSION_STATUS.COMPLETED
                ? "text-green-800"
                : "text-slate-700"
            }`}
          >
            {businessStatus === SESSION_STATUS.COMPLETED
              ? "Buổi tập đã hoàn thành"
              : businessStatus === SESSION_STATUS.ABSENT
                ? "Khách đã vắng mặt (No-show)"
                : "Buổi tập đã hủy"}
          </Text>
          <Text
            className={`text-sm mt-1 ${
              businessStatus === SESSION_STATUS.COMPLETED
                ? "text-green-700"
                : "text-slate-500"
            }`}
          >
            Trạng thái này không thể thay đổi. Tạo buổi tập mới nếu cần.
          </Text>
        </div>
      )}
      </div>
      </div>
    </Page>
  );
}

// ============================================
// Trang chính: Lịch & Buổi tập (route "/workouts")
// ============================================
export default function WorkoutsPage() {
  const navigate = useNavigate();

  // Lấy danh sách buổi tập + các hàm nghiệp vụ từ Context dùng chung
  const {
    clients,
    sessions,
    setSelectedSession,
    completeSession,
    cancelSession,
    remindSession,
    rescheduleRequests,
    approveRescheduleRequest,
    rejectRescheduleRequest,
    refreshAllData,
    addBlockedSlot,
    removeBlockedSlot,
    prefillWorkoutSlot,
    setPrefillWorkoutSlot,
  } = useAppContext();

  // Scroll ref riêng biệt cho danh sách buổi tập
  const scrollRef = useRef(null);

  // ----- (2) STATE -----

  // Tab đang xem: "schedule" = Lịch tập, "working" = Lịch làm việc
  const [activeTab, setActiveTab] = useState("schedule");

  // Từ khóa tìm kiếm và tab bộ lọc đang chọn
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  // Buổi tập đang mở panel "Đổi lịch nhanh" (null = không mở)
  const [reschedulingSessionId, setReschedulingSessionId] = useState(null);

  // Lỗi backend khi điểm danh / nhắc lịch (hiện ngay trên danh sách)
  const [actionError, setActionError] = useState("");
  // Chặn double submit cho hoàn thành / hủy / vắng / nhắc lịch
  const [busySessionId, setBusySessionId] = useState(null);

  // Yêu cầu đổi lịch: lỗi thao tác, id đang xử lý và ô nhập ghi chú từ chối
  const [requestActionError, setRequestActionError] = useState("");
  const [processingRequestId, setProcessingRequestId] = useState(null);
  const [rejectingRequestId, setRejectingRequestId] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  // Lịch sử yêu cầu đổi lịch mặc định thu gọn khi vào/tải lại trang
  const [showRequestHistory, setShowRequestHistory] = useState(false);

  // Bảng kiểm tra ca trống / ca kín: ngày đang xem và trạng thái thu gọn
  const [selectedMatrixDay, setSelectedMatrixDay] = useState(
    prefillWorkoutSlot?.dateLabel || "Hôm nay"
  );
  const [showSlotBoard, setShowSlotBoard] = useState(true);

  // 7 khung giờ tải trực tiếp từ backend cho ngày đang chọn
  const [slotBoard, setSlotBoard] = useState([]);
  const [isLoadingMatrix, setIsLoadingMatrix] = useState(false);
  const [matrixError, setMatrixError] = useState("");
  const [matrixNotice, setMatrixNotice] = useState("");
  const [blockingSlotTime, setBlockingSlotTime] = useState("");

  // Form chặn ngày / giờ ở đầu tab Lịch tập
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [blockDate, setBlockDate] = useState(
    formatDateLabelToInputValue(prefillWorkoutSlot?.dateLabel || "Hôm nay")
  );
  const [blockTime, setBlockTime] = useState("ALL");
  const [blockReason, setBlockReason] = useState("");
  const [isBlocking, setIsBlocking] = useState(false);
  const [blockError, setBlockError] = useState("");

  // Khi vào trang: khôi phục vị trí cuộn đã lưu (nếu có)
  useEffect(() => {
    return restoreScroll("scroll_workouts", scrollRef);
  }, []);

  // Sau khi lưu buổi tập, quay lại đúng ngày vừa đặt trên bảng Ca trống
  useEffect(() => {
    if (prefillWorkoutSlot && prefillWorkoutSlot.dateLabel) {
      setSelectedMatrixDay(prefillWorkoutSlot.dateLabel);
      setActiveTab("schedule");
    }
  }, [prefillWorkoutSlot]);

  // Tải 7 ca trống thật của một ngày (dùng lại sau khi chặn / mở lại)
  const loadMatrixSlots = async (dateLabel) => {
    try {
      setIsLoadingMatrix(true);
      setMatrixError("");
      const data = await fetchSlotAvailability(dateLabel);
      setSlotBoard(Array.isArray(data) ? data : []);
    } catch (error) {
      setMatrixError(error.message || "Không tải được lịch trống của PT.");
    } finally {
      setIsLoadingMatrix(false);
    }
  };

  // Mỗi lần đổi ngày -> gọi GET /sessions/availability
  useEffect(() => {
    let isActive = true;

    async function loadSlots() {
      try {
        setIsLoadingMatrix(true);
        setMatrixError("");
        const data = await fetchSlotAvailability(selectedMatrixDay);
        if (isActive) setSlotBoard(Array.isArray(data) ? data : []);
      } catch (error) {
        if (isActive) {
          setMatrixError(error.message || "Không tải được lịch trống của PT.");
        }
      } finally {
        if (isActive) setIsLoadingMatrix(false);
      }
    }

    loadSlots();
    return () => {
      isActive = false;
    };
  }, [selectedMatrixDay]);

  // ----- Dữ liệu tính toán từ state -----

  // Tìm học viên của buổi tập để luôn hiển thị tiến độ gói mới nhất
  const getClientForSession = (session) =>
    clients.find((client) => String(client.id) === String(session.clientId));

  const todayYmd = getVietnamTodayYmd();

  // Sắp xếp buổi tập theo ngày chuẩn rồi theo giờ
  let filteredSessions = [...sessions].sort((a, b) => {
    const dateA = getSessionDateYmd(a) || extractYmd(a.date);
    const dateB = getSessionDateYmd(b) || extractYmd(b.date);
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return String(a.time || "").localeCompare(String(b.time || ""));
  });

  // Lọc theo từ khóa tìm kiếm (tên học viên hoặc nội dung tập)
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    filteredSessions = filteredSessions.filter(
      (s) =>
        (s.clientName || "").toLowerCase().includes(q) ||
        (s.workoutType || s.focus || "").toLowerCase().includes(q)
    );
  }

  // Lọc theo tab bộ lọc đang chọn
  if (activeFilter === "today") {
    filteredSessions = filteredSessions.filter(
      (s) => (getSessionDateYmd(s) || extractYmd(s.date)) === todayYmd
    );
  } else if (activeFilter === "remind") {
    filteredSessions = filteredSessions.filter(
      (s) => getSessionTimeEligibility(s).canRemind
    );
  } else if (activeFilter === "completed") {
    filteredSessions = filteredSessions.filter(
      (s) => normalizeSessionStatus(s.status) === SESSION_STATUS.COMPLETED
    );
  }

  // Sắp xếp cuối cùng: chưa hoàn thành lên đầu, đã hoàn thành xuống cuối;
  // cùng trạng thái thì theo giờ từ sáng đến tối
  filteredSessions = [...filteredSessions].sort((a, b) => {
    const weightDiff =
      getSessionSortWeight(a.status) - getSessionSortWeight(b.status);
    if (weightDiff !== 0) return weightDiff;
    return String(a.time || "").localeCompare(String(b.time || ""));
  });

  // Gom các buổi tập theo nhóm ngày: today / tomorrow / past
  const groupedSessions = {};
  filteredSessions.forEach((s) => {
    const group = getDayGroup(s);
    if (!groupedSessions[group]) groupedSessions[group] = [];
    groupedSessions[group].push(s);
  });

  // Các tab bộ lọc kèm số lượng buổi tập của từng tab
  const filters = [
    { key: "all", label: "Tất cả", count: sessions.length },
    {
      key: "today",
      label: "Hôm nay",
      count: sessions.filter(
        (s) => (getSessionDateYmd(s) || extractYmd(s.date)) === todayYmd
      ).length,
    },
    {
      key: "remind",
      label: "Chưa nhắc",
      count: sessions.filter((s) => getSessionTimeEligibility(s).canRemind)
        .length,
    },
    {
      key: "completed",
      label: "Đã hoàn thành",
      count: sessions.filter(
        (s) => normalizeSessionStatus(s.status) === SESSION_STATUS.COMPLETED
      ).length,
    },
  ];

  // Yêu cầu đổi lịch đang chờ duyệt (mới nhất trước)
  const pendingRequests = rescheduleRequests
    .filter((request) => request.status === REQUEST_STATUS.PENDING)
    .sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );

  // Các yêu cầu đã xử lý / không còn hiệu lực để PT theo dõi lịch sử
  // Sắp xếp theo thời điểm xử lý gần nhất nếu dữ liệu hiện tại hỗ trợ.
  const getRequestHandledTime = (request) => {
    const value =
      request.invalidatedAt || request.updatedAt || request.createdAt || "";
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  const processedRequests = rescheduleRequests
    .filter((request) =>
      [
        REQUEST_STATUS.APPROVED,
        REQUEST_STATUS.REJECTED,
        REQUEST_STATUS.INVALIDATED,
      ].includes(request.status)
    )
    .sort((a, b) => {
      const diff = getRequestHandledTime(b) - getRequestHandledTime(a);
      if (diff !== 0) return diff;
      return Number(b.id || 0) - Number(a.id || 0);
    });

  // ----- (3) HANDLERS -----

  // Đánh dấu buổi tập đã hoàn thành (backend tự cộng buổi cho học viên)
  const handleComplete = async (id) => {
    if (busySessionId !== null) return;
    try {
      setBusySessionId(String(id));
      setActionError("");
      await completeSession(id);
    } catch (error) {
      setActionError(
        error.message || "Không thể hoàn thành buổi tập. Vui lòng thử lại."
      );
    } finally {
      setBusySessionId(null);
    }
  };

  // Xác nhận đã nhắc lịch (chỉ đổi reminderStatus, giữ nguyên trạng thái nghiệp vụ)
  const handleRemindDone = async (id) => {
    if (busySessionId !== null) return;
    try {
      setBusySessionId(String(id));
      setActionError("");
      await remindSession(id);
    } catch (error) {
      setActionError(
        error.message || "Không thể cập nhật nhắc lịch. Vui lòng thử lại."
      );
    } finally {
      setBusySessionId(null);
    }
  };

  // Hủy buổi / khách vắng mặt -> backend trả khung giờ về trạng thái trống
  const handleCancelSession = async (id, status) => {
    if (busySessionId !== null) return;
    try {
      setBusySessionId(String(id));
      setActionError("");
      await cancelSession(id, status);
    } catch (error) {
      setActionError(
        error.message || "Không thể hủy buổi tập. Vui lòng thử lại."
      );
    } finally {
      setBusySessionId(null);
    }
  };

  // Duyệt yêu cầu đổi lịch: backend tự kiểm tra lại ca trống (409 nếu bị chiếm)
  const handleApproveRequest = async (requestId) => {
    if (processingRequestId !== null) return;
    try {
      setRequestActionError("");
      setProcessingRequestId(requestId);
      await approveRescheduleRequest(requestId, "");
      setRejectingRequestId(null);
    } catch (error) {
      setRequestActionError(
        error.message || "Không thể duyệt yêu cầu đổi lịch."
      );
      // Backend có thể vừa chuyển yêu cầu sang INVALIDATED trước khi trả lỗi
      await refreshAllData();
    } finally {
      setProcessingRequestId(null);
    }
  };

  // Từ chối yêu cầu: lý do từ chối là bắt buộc, không được rỗng sau trim
  const handleRejectRequest = async (requestId) => {
    if (processingRequestId !== null) return;
    const trimmedNote = rejectNote.trim();
    if (!trimmedNote) {
      setRequestActionError("Vui lòng nhập lý do từ chối.");
      return;
    }
    try {
      setRequestActionError("");
      setProcessingRequestId(requestId);
      await rejectRescheduleRequest(requestId, trimmedNote);
      setRejectingRequestId(null);
      setRejectNote("");
    } catch (error) {
      setRequestActionError(
        error.message || "Không thể từ chối yêu cầu đổi lịch."
      );
      await refreshAllData();
    } finally {
      setProcessingRequestId(null);
    }
  };

  // Bấm vào 1 buổi tập: lưu vị trí cuộn, lưu buổi đã chọn vào Context rồi chuyển sang trang chi tiết
  const handleOpenDetail = (session) => {
    saveScroll("scroll_workouts", scrollRef);
    setSelectedSession(session);
    markForwardNavigation();
    navigate("/workout-detail");
  };

  // Bấm nút "+ Tạo buổi tập mới": mở form với ngày đang xem + ca trống đầu tiên
  const handleOpenAdd = () => {
    const firstFreeSlot = slotBoard.find((slot) => slot.isAvailable);
    setPrefillWorkoutSlot({
      dateLabel: selectedMatrixDay,
      time: firstFreeSlot ? firstFreeSlot.time : STANDARD_TIME_SLOTS[0],
    });
    saveScroll("scroll_workouts", scrollRef);
    markForwardNavigation();
    navigate("/workout-add");
  };

  // Bấm 1 ca trống: mở form thêm buổi tập với đúng ngày + giờ đã chọn
  const handleOpenAddFromSlot = (timeSlot) => {
    setPrefillWorkoutSlot({
      dateLabel: selectedMatrixDay,
      time: timeSlot,
    });
    saveScroll("scroll_workouts", scrollRef);
    markForwardNavigation();
    navigate("/workout-add");
  };

  // Chọn ngày cụ thể từ ô lịch -> đổi sang nhãn Hôm nay / Ngày mai / DD/MM/YYYY
  const handleMatrixDateChange = (event) => {
    if (!event.target.value) return;
    const pickedDate = parseYMDToLocalDate(event.target.value);
    if (pickedDate) setSelectedMatrixDay(formatDateToDateLabel(pickedDate));
  };

  // Chặn nhanh 1 khung giờ đang trống trên bảng lịch
  const handleBlockSlot = async (slot) => {
    try {
      setBlockingSlotTime(slot.time);
      setMatrixError("");
      setMatrixNotice("");
      await addBlockedSlot({
        dateLabel: selectedMatrixDay,
        time: slot.time,
        reason: "PT bận / Nghỉ",
      });
      setMatrixNotice(`Đã chặn khung ${slot.time}.`);
      await loadMatrixSlots(selectedMatrixDay);
    } catch (error) {
      setMatrixError(error.message || "Không chặn được khung giờ này.");
    } finally {
      setBlockingSlotTime("");
    }
  };

  // Mở lại khung giờ PT đã chặn
  const handleReopenSlot = async (slot) => {
    try {
      setMatrixError("");
      setMatrixNotice("");
      await removeBlockedSlot(slot.blockedSlotId);
      setMatrixNotice(`Đã mở lại khung ${slot.time}.`);
      await loadMatrixSlots(selectedMatrixDay);
    } catch (error) {
      setMatrixError(error.message || "Không mở lại được khung giờ này.");
    }
  };

  // Mở form chặn ngày / giờ ở đầu tab Lịch tập
  const handleToggleBlockForm = () => {
    setShowBlockForm((previous) => !previous);
    setBlockDate(formatDateLabelToInputValue(selectedMatrixDay));
    setBlockError("");
  };

  // Gửi form chặn ngày / giờ
  const handleCreateBlock = async (event) => {
    event.preventDefault();
    if (!blockDate) {
      setBlockError("Vui lòng chọn ngày cần chặn.");
      return;
    }

    const pickedDate = parseYMDToLocalDate(blockDate);
    if (!pickedDate) {
      setBlockError("Ngày không hợp lệ.");
      return;
    }

    const dateLabel = formatDateToDDMMYYYY(pickedDate);

    try {
      setIsBlocking(true);
      setBlockError("");
      setMatrixError("");
      setMatrixNotice("");
      await addBlockedSlot({
        dateLabel,
        time: blockTime,
        reason: blockReason.trim(),
      });
      setShowBlockForm(false);
      setBlockReason("");
      setMatrixNotice("Đã thêm ngày nghỉ / chặn giờ.");
      if (dateLabel === selectedMatrixDay) {
        await loadMatrixSlots(selectedMatrixDay);
      } else {
        setSelectedMatrixDay(dateLabel);
      }
    } catch (error) {
      setBlockError(error.message || "Không thêm được lịch chặn.");
    } finally {
      setIsBlocking(false);
    }
  };

  // Chuyển tab Lịch tập / Lịch làm việc bằng bàn phím trái phải
  const handleTabKeyDown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = activeTab === "schedule" ? "working" : "schedule";
    setActiveTab(nextTab);
    const nextButton = document.getElementById(`workouts-tab-${nextTab}`);
    if (nextButton) nextButton.focus();
  };

  // Bật/tắt panel đổi lịch của đúng buổi tập vừa chạm
  const handleToggleReschedule = (sessionId) => {
    setReschedulingSessionId((currentId) =>
      String(currentId) === String(sessionId) ? null : sessionId
    );
  };

  // ----- (4) GIAO DIỆN -----
  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div ref={scrollRef} className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-28 bg-slate-100">
      <div>
          {/* Header nền trắng đặc, sticky từ mép trên để chặn nội dung lọt qua tai thỏ */}
          <div
            className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full pb-0"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 36px)' }}
          >
            {/* Chỉ hàng tiêu đề giữ khoảng trống bên phải cho capsule của Zalo */}
            <div className="flex items-center gap-2 pl-4 pr-24 md:pl-8 md:pr-24">
              <BackButton onClick={() => navigate(-1)} />
              <div className="flex-1 min-w-0">
                <Text.Title size="xLarge" className="font-bold text-gray-900">Lịch & Buổi tập</Text.Title>
                <Text className="text-sm text-gray-500">Quản lý buổi tập và giờ làm việc của PT</Text>
              </div>
            </div>

            {/* Tab con: Lịch tập | Lịch làm việc — full-width, không chừa capsule */}
            <div className="w-full px-4 md:px-8 pt-3 pb-2.5">
              <div
                role="tablist"
                aria-label="Lịch tập và lịch làm việc"
                className="w-full grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
              >
                <button
                  id="workouts-tab-schedule"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "schedule"}
                  aria-controls="workouts-panel-schedule"
                  tabIndex={activeTab === "schedule" ? 0 : -1}
                  onClick={() => setActiveTab("schedule")}
                  onKeyDown={handleTabKeyDown}
                  className={`w-full py-2 px-3 rounded-lg text-sm whitespace-nowrap flex items-center justify-center text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    activeTab === "schedule"
                      ? "bg-white text-blue-700 font-semibold shadow-sm border border-slate-200/80"
                      : "bg-transparent text-slate-600 font-medium hover:text-slate-900"
                  }`}
                >
                  Lịch tập
                </button>
                <button
                  id="workouts-tab-working"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "working"}
                  aria-controls="workouts-panel-working"
                  tabIndex={activeTab === "working" ? 0 : -1}
                  onClick={() => setActiveTab("working")}
                  onKeyDown={handleTabKeyDown}
                  className={`w-full py-2 px-3 rounded-lg text-sm whitespace-nowrap flex items-center justify-center text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    activeTab === "working"
                      ? "bg-white text-blue-700 font-semibold shadow-sm border border-slate-200/80"
                      : "bg-transparent text-slate-600 font-medium hover:text-slate-900"
                  }`}
                >
                  Lịch làm việc
                </button>
              </div>
            </div>
          </div>

          {/* Panel Lịch tập: vẫn giữ nguyên cấu trúc cũ, chỉ ẩn khi mở tab khác */}
          <div
            id="workouts-panel-schedule"
            role="tabpanel"
            aria-labelledby="workouts-tab-schedule"
            className={activeTab === "schedule" ? "px-4 md:px-8 pt-4 pb-28 space-y-3" : "hidden"}
          >
            {/* Search Input + hành động tạo buổi / chặn giờ */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <SearchIcon />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên học viên hoặc nội dung tập..."
                  className="w-full pl-9 pr-4 h-9 text-sm px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="flex-1 sm:flex-none h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center text-center active:bg-blue-700"
                >
                  + Tạo buổi tập mới
                </button>
                <button
                  type="button"
                  onClick={handleToggleBlockForm}
                  className="h-9 px-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold flex items-center justify-center text-center"
                >
                  Chặn giờ
                </button>
              </div>
            </div>

            {/* Form chặn ngày / khung giờ nhanh */}
            {showBlockForm && (
              <form
                onSubmit={handleCreateBlock}
                aria-label="Chặn ngày hoặc khung giờ"
                className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2"
              >
                <p className="text-xs font-bold text-amber-800">
                  Chặn ngày / khung giờ
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="matrix-block-date" className="text-[11px] font-semibold text-amber-800">
                      Ngày
                    </label>
                    <input
                      id="matrix-block-date"
                      type="date"
                      value={blockDate}
                      onChange={(event) => setBlockDate(event.target.value)}
                      required
                      className="w-full h-9 rounded-lg border border-amber-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="matrix-block-time" className="text-[11px] font-semibold text-amber-800">
                      Thời gian
                    </label>
                    <select
                      id="matrix-block-time"
                      value={blockTime}
                      onChange={(event) => setBlockTime(event.target.value)}
                      className="w-full h-9 rounded-lg border border-amber-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <option value="ALL">Cả ngày (Nghỉ)</option>
                      {STANDARD_TIME_SLOTS.map((time) => (
                        <option key={time} value={time}>{time}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="matrix-block-reason" className="text-[11px] font-semibold text-amber-800">
                      Lý do
                    </label>
                    <input
                      id="matrix-block-reason"
                      type="text"
                      value={blockReason}
                      onChange={(event) => setBlockReason(event.target.value)}
                      placeholder="PT bận / Nghỉ"
                      className="w-full h-9 rounded-lg border border-amber-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    />
                  </div>
                </div>

                {blockError && (
                  <p className="text-[11px] text-red-600 font-medium text-center">
                    {blockError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isBlocking}
                    className={`flex-1 h-9 rounded-lg text-xs font-bold text-white flex items-center justify-center text-center ${
                      isBlocking ? "bg-amber-300" : "bg-amber-600 active:bg-amber-700"
                    }`}
                  >
                    {isBlocking ? "Đang thêm..." : "+ Thêm"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBlockForm(false)}
                    className="px-3 h-9 rounded-lg bg-white border border-amber-300 text-amber-800 text-xs font-semibold flex items-center justify-center text-center"
                  >
                    Đóng
                  </button>
                </div>
              </form>
            )}

            {/* Phễu lọc ca dạy — nền nhạt khi chưa chọn, xanh đậm khi đang chọn */}
            <div className="flex items-center gap-2 overflow-x-auto w-full pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {filters.map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setActiveFilter(f.key)}
                  className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full text-xs border flex items-center justify-center gap-1.5 transition-colors ${
                    activeFilter === f.key
                      ? "bg-blue-600 text-white border-blue-600 font-semibold shadow-sm"
                      : "bg-slate-100 text-slate-600 border-slate-200 font-medium hover:bg-slate-200/70"
                  }`}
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

            {/* Lỗi backend khi điểm danh / nhắc lịch */}
            {actionError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-3 text-center">
                {actionError}
              </div>
            )}

            {/* Lỗi duyệt/từ chối (ví dụ 409: ca vừa bị học viên khác đặt) */}
            {requestActionError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg p-3 text-center">
                {requestActionError}
              </div>
            )}

            {/* Yêu cầu đổi lịch từ học viên đang chờ PT duyệt */}
            {pendingRequests.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-amber-800">
                      Yêu cầu đổi lịch chờ duyệt
                    </p>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      {pendingRequests.length} yêu cầu mới từ học viên
                    </p>
                  </div>
                  <span className="shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap min-w-[24px] h-6 px-2 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                    {pendingRequests.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="bg-white rounded-lg border border-amber-200 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">
                            {request.client ? request.client.name : "Học viên"}
                          </span>
                          {request.client && (
                            <span className="text-[11px] text-slate-500">
                              {request.client.phone}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center justify-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold bg-amber-50 text-amber-700 border-amber-200">
                          {getRequestStatusBadge(request.status).label}
                        </span>
                      </div>

                      {/* Lịch hiện tại -> khung giờ học viên mong muốn */}
                      <p className="text-xs text-slate-600 mt-1">
                        Buổi hiện tại:{" "}
                        {request.session
                          ? `${formatSessionDateDisplay(request.session)} · ${request.session.time}`
                          : "--"}
                      </p>
                      <p className="text-xs font-bold text-amber-800 mt-1">
                        Mong muốn: {formatRequestedDateDisplay(request)} · {request.requestedTime}
                      </p>
                      {request.reason && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Lý do: {request.reason}
                        </p>
                      )}

                      {/* Ô nhập ghi chú khi PT chọn Từ chối */}
                      {rejectingRequestId === request.id ? (
                        <div className="mt-2 space-y-2">
                          <input
                            type="text"
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            placeholder="Nhập lý do từ chối (bắt buộc)"
                            className="w-full h-9 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <p className="text-[10px] text-slate-500">
                            Lý do từ chối là bắt buộc và sẽ được gửi tới học viên.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleRejectRequest(request.id)}
                              disabled={processingRequestId !== null}
                              className={`flex-1 h-9 rounded-lg text-xs font-bold text-white flex items-center justify-center text-center ${
                                processingRequestId === request.id
                                  ? "bg-red-300"
                                  : "bg-red-600 active:bg-red-700"
                              }`}
                            >
                              {processingRequestId === request.id
                                ? "Đang xử lý..."
                                : "Xác nhận từ chối"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingRequestId(null)}
                              disabled={processingRequestId !== null}
                              className="px-3 h-9 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-semibold flex items-center justify-center text-center"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => handleApproveRequest(request.id)}
                            disabled={processingRequestId !== null}
                            className={`flex-1 h-9 rounded-lg text-xs font-bold text-white flex items-center justify-center text-center ${
                              processingRequestId === request.id
                                ? "bg-emerald-300"
                                : "bg-emerald-600 active:bg-emerald-700"
                            }`}
                          >
                            {processingRequestId === request.id
                              ? "Đang duyệt..."
                              : "Duyệt đổi lịch"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingRequestId(request.id);
                              setRejectNote("");
                              setRequestActionError("");
                            }}
                            disabled={processingRequestId !== null}
                            className="px-3 h-9 rounded-lg bg-white border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center text-center"
                          >
                            Từ chối
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bảng kiểm tra nhanh Ca Trống / Ca Kín trong ngày */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3">
              {/* Thanh tiêu đề: chạm để thu gọn / mở rộng bảng */}
              <button
                type="button"
                onClick={() => setShowSlotBoard(!showSlotBoard)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">
                    Lịch trống &amp; Ca dạy của PT
                  </span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Chạm vào ca trống để xếp lịch ngay
                  </span>
                </span>
                <span className="shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
                  {showSlotBoard ? "Thu gọn" : "Mở rộng"}
                </span>
              </button>

              {showSlotBoard && (
                <>
                  {/* Dải 7 ngày thật + chọn ngày khác */}
                  <div className="space-y-2 mt-3">
                    <RealDayStrip
                      selectedDateLabel={selectedMatrixDay}
                      onSelect={setSelectedMatrixDay}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-700">
                        Lịch ngày {resolveDisplayDayInfo(selectedMatrixDay)}
                      </p>
                      <OtherDatePicker
                        selectedDateLabel={selectedMatrixDay}
                        onChange={handleMatrixDateChange}
                      />
                    </div>
                  </div>

                  {isLoadingMatrix && (
                    <p className="text-xs text-slate-400 py-3 text-center">
                      Đang tải lịch trống...
                    </p>
                  )}

                  {matrixError && (
                    <div className="mt-2 bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium rounded-lg p-2.5 text-center">
                      {matrixError}
                    </div>
                  )}

                  {matrixNotice && (
                    <div className="mt-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium rounded-lg p-2.5 text-center">
                      {matrixNotice}
                    </div>
                  )}

                  {!isLoadingMatrix && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mt-3">
                      {slotBoard.map((slot) => {
                        // 1) Ca đã có học viên đặt -> PT được thấy tên khách
                        if (slot.sessionId) {
                          return (
                            <div
                              key={slot.time}
                              className="bg-blue-50 border border-blue-200 text-blue-800 rounded-lg p-2 text-xs flex flex-col items-center justify-center text-center"
                            >
                              <span className="font-bold">{slot.time}</span>
                              <span className="text-[10px] mt-0.5 line-clamp-2">
                                {slot.bookedBy || "Đã có lịch"}
                              </span>
                            </div>
                          );
                        }

                        // 2) Ca bị PT chặn -> hiện lý do + nút Mở lại
                        if (slot.blockedSlotId) {
                          return (
                            <div
                              key={slot.time}
                              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2 text-xs flex flex-col items-center justify-center text-center"
                            >
                              <span className="font-bold">{slot.time}</span>
                              <span className="text-[10px] mt-0.5 line-clamp-2">
                                {slot.unavailableReason || "PT đã chặn giờ"}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleReopenSlot(slot)}
                                className="mt-1 w-full h-7 rounded-md bg-white border border-rose-300 text-rose-700 text-[10px] font-bold flex items-center justify-center text-center"
                              >
                                Mở lại
                              </button>
                            </div>
                          );
                        }

                        // 3) Ca trống -> xếp lịch hoặc chặn giờ
                        if (slot.isAvailable) {
                          return (
                            <div
                              key={slot.time}
                              className="bg-emerald-50 border border-dashed border-emerald-400 text-emerald-800 rounded-lg p-2 text-xs flex flex-col items-center justify-center text-center"
                            >
                              <span className="font-bold">{slot.time}</span>
                              <span className="text-[10px] mt-0.5">Ca trống</span>
                              <button
                                type="button"
                                onClick={() => handleOpenAddFromSlot(slot.time)}
                                className="mt-1 w-full h-7 rounded-md bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center text-center"
                              >
                                + Xếp lịch
                              </button>
                              <button
                                type="button"
                                disabled={blockingSlotTime === slot.time}
                                onClick={() => handleBlockSlot(slot)}
                                className={`mt-1 w-full h-7 rounded-md bg-white border border-rose-200 text-[10px] font-bold flex items-center justify-center text-center ${
                                  blockingSlotTime === slot.time
                                    ? "text-rose-300"
                                    : "text-rose-600"
                                }`}
                              >
                                {blockingSlotTime === slot.time
                                  ? "Đang chặn..."
                                  : "Chặn giờ"}
                              </button>
                            </div>
                          );
                        }

                        // 4) Ngày nghỉ / ngoài giờ làm việc -> hiện đúng lý do
                        return (
                          <div
                            key={slot.time}
                            className="bg-slate-100 border border-slate-200 text-slate-500 rounded-lg p-2 text-xs flex flex-col items-center justify-center text-center"
                          >
                            <span className="font-bold">{slot.time}</span>
                            <span className="text-[10px] mt-0.5 line-clamp-2">
                              {slot.unavailableReason || "Không khả dụng"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Session List - Grouped by Day */}
            <div className="flex flex-col space-y-6">
              {/* Today */}
              {(groupedSessions.today && groupedSessions.today.length > 0) && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Text.Title size="medium" className="font-bold text-gray-900">Hôm nay ({groupedSessions.today.length})</Text.Title>
                  </div>
                  <div className="flex flex-col space-y-4">
                    {groupedSessions.today.map(s => (
                      <SessionCard
                        key={s.id}
                        session={s}
                        client={getClientForSession(s)}
                        onClick={handleOpenDetail}
                        onComplete={handleComplete}
                        onRemindDone={handleRemindDone}
                        onCancel={handleCancelSession}
                        isRescheduling={String(reschedulingSessionId) === String(s.id)}
                        onToggleReschedule={handleToggleReschedule}
                        isBusy={String(busySessionId) === String(s.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Tomorrow */}
              {(groupedSessions.tomorrow && groupedSessions.tomorrow.length > 0) && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Text.Title size="medium" className="font-bold text-gray-900">Ngày mai ({groupedSessions.tomorrow.length})</Text.Title>
                  </div>
                  <div className="flex flex-col space-y-4">
                    {groupedSessions.tomorrow.map(s => (
                      <SessionCard
                        key={s.id}
                        session={s}
                        client={getClientForSession(s)}
                        onClick={handleOpenDetail}
                        onComplete={handleComplete}
                        onRemindDone={handleRemindDone}
                        onCancel={handleCancelSession}
                        isRescheduling={String(reschedulingSessionId) === String(s.id)}
                        onToggleReschedule={handleToggleReschedule}
                        isBusy={String(busySessionId) === String(s.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Ngày cụ thể khác (không phải Hôm nay / Ngày mai) */}
              {(groupedSessions.other && groupedSessions.other.length > 0) && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Text.Title size="medium" className="font-bold text-gray-900">Ngày khác ({groupedSessions.other.length})</Text.Title>
                  </div>
                  <div className="flex flex-col space-y-4">
                    {groupedSessions.other.map(s => (
                      <SessionCard
                        key={s.id}
                        session={s}
                        client={getClientForSession(s)}
                        onClick={handleOpenDetail}
                        onComplete={handleComplete}
                        onRemindDone={handleRemindDone}
                        onCancel={handleCancelSession}
                        isRescheduling={String(reschedulingSessionId) === String(s.id)}
                        onToggleReschedule={handleToggleReschedule}
                        isBusy={String(busySessionId) === String(s.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Past Days */}
              {(groupedSessions.past && groupedSessions.past.length > 0) && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Text.Title size="medium" className="font-bold text-gray-900">Ngày trước ({groupedSessions.past.length})</Text.Title>
                  </div>
                  <div className="flex flex-col space-y-4">
                    {groupedSessions.past.map(s => (
                      <SessionCard
                        key={s.id}
                        session={s}
                        client={getClientForSession(s)}
                        onClick={handleOpenDetail}
                        onComplete={handleComplete}
                        onRemindDone={handleRemindDone}
                        onCancel={handleCancelSession}
                        isRescheduling={String(reschedulingSessionId) === String(s.id)}
                        onToggleReschedule={handleToggleReschedule}
                        isBusy={String(busySessionId) === String(s.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Empty State */}
              {filteredSessions.length === 0 && (
                <div className="bg-white rounded-xl shadow-sm p-8 text-center">
                  
                  <Text.Title size="medium" className="font-bold text-gray-900 mb-1">Không tìm thấy buổi tập</Text.Title>
                  <Text className="text-gray-500">
                    {searchQuery ? "Thử từ khóa khác hoặc xóa bộ lọc" : "Chưa có buổi tập nào. Hãy thêm buổi tập đầu tiên!"}
                  </Text>
                </div>
              )}
            </div>

            {/* Lịch sử yêu cầu đổi lịch (mặc định thu gọn, đặt cuối trang) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 space-y-2">
              <button
                type="button"
                onClick={() => setShowRequestHistory((previous) => !previous)}
                aria-expanded={showRequestHistory}
                className="w-full flex items-center justify-between gap-2 text-left py-1"
              >
                <span className="text-sm font-bold text-slate-800">
                  {showRequestHistory
                    ? "Ẩn lịch sử yêu cầu"
                    : `Hiển thị lịch sử yêu cầu (${processedRequests.length})`}
                </span>
                <span className="shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
                  {showRequestHistory ? "Thu gọn" : "Mở rộng"}
                </span>
              </button>

              {showRequestHistory && (
                processedRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Chưa có yêu cầu đổi lịch nào đã xử lý.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {processedRequests.map((request) => {
                      const badge = getRequestStatusBadge(request.status);
                      return (
                        <div
                          key={request.id}
                          className="bg-slate-50 border border-slate-200 rounded-lg p-3"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-800">
                              {request.client ? request.client.name : "Học viên"}
                            </span>
                            <span
                              className={`inline-flex items-center justify-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">
                            Buổi hiện tại:{" "}
                            {request.session
                              ? `${formatSessionDateDisplay(request.session)} · ${request.session.time}`
                              : "--"}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Mong muốn: {formatRequestedDateDisplay(request)} ·{" "}
                            {request.requestedTime}
                          </p>
                          {request.reason && (
                            <p className="text-[11px] text-slate-500 mt-1">
                              Lý do: {request.reason}
                            </p>
                          )}
                          {request.status === REQUEST_STATUS.REJECTED &&
                            request.ptNote && (
                              <p className="text-[11px] text-red-600 mt-1">
                                Lý do từ chối: {request.ptNote}
                              </p>
                            )}
                          {request.status === REQUEST_STATUS.APPROVED &&
                            request.ptNote && (
                              <p className="text-[11px] text-indigo-700 mt-1">
                                Ghi chú PT: {request.ptNote}
                              </p>
                            )}
                          {request.status === REQUEST_STATUS.INVALIDATED && (
                            <p className="text-[11px] text-slate-600 mt-1">
                              Không còn hiệu lực:{" "}
                              {request.invalidatedReason || "Yêu cầu đã hết hiệu lực"}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>

          {/* Panel Lịch làm việc: giữ mounted để không mất thay đổi chưa lưu khi đổi tab */}
          <div
            id="workouts-panel-working"
            role="tabpanel"
            aria-labelledby="workouts-tab-working"
            className={
              activeTab === "working"
                ? "px-4 md:px-8 pt-4 pb-4"
                : "hidden"
            }
          >
            <WorkSchedulePanel />
          </div>
        </div>
      </div>
    </Page>
  );
}
