import { Page, Text, useNavigate, Avatar } from "zmp-ui";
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
  formatSessionDateDisplay,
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
import { getSlotTone } from "../utils/reschedule";
import { isEqualData } from "../utils/dataEqual.mjs";
import { useDataSyncSubscription } from "../utils/useDataSyncSubscription";
import RequestScheduleSummary, {
  RequestStatusBadge,
} from "../components/reschedule-summary";
import { OtherDatePicker, RealDayStrip } from "../components/day-strip";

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
      return { bg: "app-badge app-badge--success" };
    case SESSION_STATUS.SCHEDULED:
      return { bg: "app-badge app-badge--info" };
    case SESSION_STATUS.CANCELLED:
      return { bg: "app-badge app-badge--danger" };
    case SESSION_STATUS.ABSENT:
      return { bg: "app-badge app-badge--neutral" };
    default:
      return { bg: "app-badge app-badge--neutral" };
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

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const intervalId = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(intervalId);
  }, [intervalMs]);
  return now;
}

function getSlotEndLabel(timeSlot) {
  const parts = String(timeSlot || "").split(" - ");
  return parts.length === 2 ? parts[1] : "";
}

function getDayGroup(session, now = new Date()) {
  const todayYmd = getVietnamTodayYmd(now);
  const tomorrowYmd = getVietnamTomorrowYmd(now);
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
    subscribeDataSync,
  } = useAppContext();
  const [isSubmittingSlot, setIsSubmittingSlot] = useState(false);
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);
  const slotsRequestRef = useRef(0);
  const slotsInFlightRef = useRef(false);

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
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;

    async function loadSlots() {
      try {
        setIsLoadingSlots(true);
        setRescheduleError("");
        setSlots([]);
        const data = await fetchSlotAvailability(selectedDay);
        if (isActive && slotsRequestRef.current === requestId) {
          setSlots(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isActive && slotsRequestRef.current === requestId) {
          setSlots([]);
          setRescheduleError(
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
  }, [selectedDay, slotsRefreshKey]);

  // Refresh âm thầm khung giờ khi chu kỳ đồng bộ chạy
  useDataSyncSubscription(subscribeDataSync, () => {
    if (isSubmittingSlot || slotsInFlightRef.current) return;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;
    const day = selectedDay;
    fetchSlotAvailability(day)
      .then((data) => {
        if (slotsRequestRef.current !== requestId) return;
        const nextSlots = Array.isArray(data) ? data : [];
        setSlots((previous) =>
          isEqualData(previous, nextSlots) ? previous : nextSlots
        );
      })
      .catch(() => {
        // Giữ nguyên dữ liệu cũ khi lỗi mạng
      })
      .finally(() => {
        if (slotsRequestRef.current === requestId) {
          slotsInFlightRef.current = false;
        }
      });
  });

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
            className="app-btn app-btn--secondary app-btn--xs shrink-0"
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

      {/* Lưới khung giờ: phân biệt trạng thái bằng cả màu sắc và văn bản */}
      {isLoadingSlots ? (
        <p className="text-xs text-slate-400 py-2 text-center">
          Đang tải lịch trống...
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
                  {getPtSlotLabel(slot)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Lỗi backend khi đổi lịch */}
      {rescheduleError && (
        <div className="app-alert app-alert--danger mt-3">
          {rescheduleError}
        </div>
      )}

      {/* Banner xác nhận + nút báo khách qua Zalo */}
      {notice && (
        <div className="app-alert app-alert--success mt-3 text-left">
          <p className="text-[11px] font-semibold text-emerald-800 text-center">
            Đã chuyển lịch sang {notice.time} ({notice.day}) &amp; copy tin nhắn!
          </p>
          <p className="text-[11px] text-emerald-700 mt-1 leading-snug app-break whitespace-pre-line">{notice.message}</p>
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
            className="app-btn app-btn--primary app-btn--sm app-btn--block mt-2 no-underline"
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
  now = new Date(),
}) {
  const businessStatus = normalizeSessionStatus(session.status);
  const statusStyle = getStatusStyle(businessStatus);
  const reminderStatus = getReminderStatus(session);
  const isUpcoming = businessStatus === SESSION_STATUS.SCHEDULED;
  const eligibility = getSessionTimeEligibility(session, now);
  const endTimeLabel = getSlotEndLabel(session.time);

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

  // Chặn hoàn thành trước giờ kết thúc / khi gói đã hết buổi và hiện cảnh báo ngay trong thẻ
  const handleCompleteClick = () => {
    if (isBusy) return;
    if (!eligibility.canComplete) {
      setActionWarning(
        "Chưa đến thời điểm kết thúc buổi tập, chưa thể hoàn thành."
      );
      return;
    }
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
      className="app-card cursor-pointer transition-colors hover:bg-slate-50"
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
              <span className={`${statusStyle.bg} shrink-0`}>
                {businessStatus}
              </span>
              {isUpcoming && (
                <span
                  className={`app-badge ${
                    reminderStatus === REMINDER_STATUS.REMINDED
                      ? "app-badge--success"
                      : "app-badge--warning"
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
          <div className="flex flex-col items-start gap-1 mb-2 min-w-0">
            <Text.Title size="medium" className="font-semibold text-gray-900 truncate max-w-full">{session.clientName}</Text.Title>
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
              <div className="flex flex-wrap gap-2 mt-3">
                {isUpcoming && (
                  <button
                    type="button"
                    disabled={isBusy || !eligibility.canComplete}
                    className="app-btn app-btn--success app-btn--sm flex-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCompleteClick();
                    }}
                  >
                    Hoàn thành
                  </button>
                )}
                {isUpcoming && eligibility.canRemind && (
                  <button
                    type="button"
                    disabled={isBusy}
                    className="app-btn app-btn--secondary app-btn--sm flex-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isBusy) onRemindDone(session.id);
                    }}
                  >
                    Đã nhắc lịch
                  </button>
                )}
                {isUpcoming && (eligibility.canCancel || eligibility.canAbsent) && (
                  <button
                    type="button"
                    aria-expanded={showCancelOptions}
                    disabled={isBusy}
                    className="app-btn app-btn--warning-soft app-btn--sm flex-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isBusy) return;
                      setActionWarning("");
                      setShowCancelOptions((previous) => !previous);
                    }}
                  >
                    Hủy / Vắng
                  </button>
                )}
                {isUpcoming && eligibility.canReschedule && (
                  <button
                    type="button"
                    aria-expanded={isRescheduling}
                    className="app-btn app-btn--soft app-btn--sm flex-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleReschedule(session.id);
                    }}
                  >
                    Đổi lịch nhanh
                  </button>
                )}
              </div>

              {/* Hướng dẫn thời điểm có thể hoàn thành */}
              {isUpcoming && eligibility.valid && !eligibility.canComplete && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Có thể hoàn thành từ {endTimeLabel}.
                </p>
              )}

              {/* Cảnh báo gói tập đã hết buổi / chưa đến giờ hoàn thành */}
              {actionWarning && (
                <div className="app-alert app-alert--warning mt-2 py-2">
                  {actionWarning}
                </div>
              )}

              {/* Xác nhận hủy buổi / khách vắng mặt ngay trong thẻ */}
              {showCancelOptions && (
                <div className="mt-2 bg-red-50 border border-red-200 rounded-xl p-3 space-y-2">
                  <p className="text-xs font-semibold text-red-700 text-center">
                    Chọn cách xử lý buổi tập
                  </p>
                  <div className="flex flex-wrap gap-2">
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
                        className="app-btn app-btn--danger app-btn--sm flex-1"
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
                        className="app-btn app-btn--warning-soft app-btn--sm flex-1"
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
                      className="app-btn app-btn--secondary app-btn--sm flex-1"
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
              <Text className="text-xs text-gray-500 line-clamp-2 app-break">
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
    subscribeDataSync,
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

  // Giữ lựa chọn là học viên đủ điều kiện; nếu chưa chọn ai thì chọn người
  // đầu tiên đủ điều kiện. Không tự đổi lựa chọn người dùng đang nhập khi
  // dữ liệu được đồng bộ nền.
  useEffect(() => {
    if (selectedClientId) return;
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
  const slotsRequestRef = useRef(0);
  const slotsInFlightRef = useRef(false);

  // Đổi ngày -> tải đúng ca trống, đồng thời tự chọn ca trống đầu tiên nếu ca cũ đã kín
  useEffect(() => {
    let isActive = true;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;

    async function loadSlots() {
      try {
        setIsLoadingSlots(true);
        setSlotError("");
        const data = await fetchSlotAvailability(dateLabel);
        if (!isActive || slotsRequestRef.current !== requestId) return;
        const nextSlots = Array.isArray(data) ? data : [];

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
        if (isActive && slotsRequestRef.current === requestId) {
          setSlots([]);
          setSlotError(error.message || "Không tải được lịch trống của PT.");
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
  }, [dateLabel]);

  // Refresh âm thầm khung giờ: giữ nguyên ngày/giờ người dùng đang chọn
  useDataSyncSubscription(subscribeDataSync, () => {
    if (isSubmitting || slotsInFlightRef.current) return;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;
    const day = dateLabel;
    fetchSlotAvailability(day)
      .then((data) => {
        if (slotsRequestRef.current !== requestId) return;
        const nextSlots = Array.isArray(data) ? data : [];
        setSlots((previous) =>
          isEqualData(previous, nextSlots) ? previous : nextSlots
        );
      })
      .catch(() => {
        // Lỗi mạng khi refresh nền: giữ nguyên dữ liệu cũ, không đổi form
      })
      .finally(() => {
        if (slotsRequestRef.current === requestId) {
          slotsInFlightRef.current = false;
        }
      });
  });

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
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: nút quay lại + tiêu đề + phụ đề, chừa capsule phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title truncate">Thêm buổi tập mới</h1>
            <p className="app-page-header__subtitle">Chọn học viên, ngày và khung giờ còn trống</p>
          </div>
        </div>
      </div>

      <div className="p-3 sm:p-4 md:px-8">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* 1) Chọn học viên */}
        <div className="app-card space-y-2.5">
          <label className="app-label" htmlFor="workout-add-client">
            Học viên <span className="app-required">*</span>
          </label>
          <select
            id="workout-add-client"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="app-select"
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
            <p className="app-helper">
              Còn {remainingSessions} buổi chưa dùng · Đã đặt {scheduledSessions} buổi sắp tới · Có thể đặt thêm {availableToBook} buổi
            </p>
          )}
          {selectedClient && !selectedBookingState.eligible && (
            <p className="text-xs text-amber-700 leading-relaxed">
              Không thể đặt lịch: {selectedBookingState.reason}
            </p>
          )}
          {clients.length > 0 && !clients.some((c) => getClientBookingState(c).eligible) && (
            <p className="text-xs text-amber-700 leading-relaxed">
              Chỉ học viên Đang tập và còn buổi trống mới được đặt lịch.
            </p>
          )}
        </div>

        {/* 2) Chọn ngày tập theo lịch thật 7 ngày */}
        <div className="app-card space-y-2.5">
          <p className="app-label mb-0">
            Ngày tập <span className="app-required">*</span>
          </p>
          <RealDayStrip
            selectedDateLabel={dateLabel}
            onSelect={setDateLabel}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-blue-700 app-break">
              {resolveDisplayDayInfo(dateLabel)}
            </p>
            <OtherDatePicker
              selectedDateLabel={dateLabel}
              onChange={handlePickDate}
            />
          </div>
        </div>

        {/* 3) Chọn khung giờ còn trống */}
        <div className="app-card space-y-2.5">
          <p className="app-label mb-0">
            Khung giờ <span className="app-required">*</span>
          </p>
          {isLoadingSlots ? (
            <p className="text-xs text-slate-400 py-2 text-center">
              Đang tải lịch trống...
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {slots.map((slot) => {
                const isSelected = slot.time === timeSlot;
                const tone = getSlotTone(slot);
                return (
                  <button
                    key={slot.time}
                    type="button"
                    aria-pressed={slot.isAvailable ? isSelected : undefined}
                    disabled={!slot.isAvailable}
                    onClick={() => {
                      if (slot.isAvailable) setTimeSlot(slot.time);
                    }}
                    className={`slot-tile ${
                      !slot.isAvailable
                        ? `slot-tile--${tone} cursor-not-allowed`
                        : isSelected
                          ? "slot-tile--selected"
                          : "slot-tile--available"
                    }`}
                  >
                    <span className="slot-tile__time">{slot.time}</span>
                    <span className="slot-tile__meta">
                      {!slot.isAvailable
                        ? getPtSlotLabel(slot)
                        : isSelected
                          ? "✓ Đang chọn"
                          : "Còn trống"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {slotError && (
            <p className="app-alert app-alert--danger py-2">{slotError}</p>
          )}
        </div>

        {/* 4) Chọn nội dung buổi tập: chip gợi ý + ô nhập tự do */}
        <div className="app-card space-y-3">
          <label className="app-label mb-0" htmlFor="workout-add-type">
            Nội dung buổi tập <span className="app-required">*</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {workoutPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={workoutType === preset}
                onClick={() => setWorkoutType(preset)}
                className="app-chip whitespace-normal text-left"
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            id="workout-add-type"
            type="text"
            value={workoutType}
            onChange={(e) => setWorkoutType(e.target.value)}
            placeholder="Hoặc nhập nội dung khác..."
            className="app-input"
          />
        </div>

        {/* 5) Ghi chú / bài tập chi tiết */}
        <div className="app-card space-y-2.5">
          <label className="app-label mb-0" htmlFor="workout-add-note">
            Ghi chú / Bài tập chi tiết
          </label>
          <textarea
            id="workout-add-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="app-textarea"
            placeholder="Ví dụ: Khởi động 10 phút, bench press 4x8..."
          />
        </div>

        {/* Thông báo lỗi khi thiếu dữ liệu */}
        {formError && (
          <div className="app-alert app-alert--danger">{formError}</div>
        )}

        {/* Nút Hủy / Lưu buổi tập */}
        <div className="app-form-actions pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => navigate(-1)}
            className="app-btn app-btn--secondary"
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
            className="app-btn app-btn--primary"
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

  // Đồng hồ cập nhật mỗi giây để nút Hoàn thành tự mở khi đến giờ kết thúc
  const now = useNow();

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
  const eligibility = getSessionTimeEligibility(localSession, now);
  const endTimeLabel = getSlotEndLabel(localSession.time);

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

    // Chặn hoàn thành trước thời điểm kết thúc (backend vẫn kiểm tra lại)
    if (
      newStatus === SESSION_STATUS.COMPLETED &&
      !eligibility.canComplete
    ) {
      setDetailError(
        'Chưa thể hoàn thành buổi tập trước thời điểm kết thúc.'
      );
      return;
    }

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
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      {/* Header chuẩn: nút quay lại + tiêu đề + phụ đề, chừa capsule phải */}
      <div className="app-page-header">
        <div className="app-page-header__row">
          <BackButton onClick={() => navigate(-1)} />
          <div className="flex-1 min-w-0">
            <h1 className="app-page-header__title truncate">Chi tiết buổi tập</h1>
            <p className="app-page-header__subtitle truncate">
              {localSession.clientName} • {formatDateLabel(localSession.date, localSession.dateLabel)}
            </p>
          </div>
        </div>
      </div>

      {/* Nội dung cuộn bên dưới header */}
      <div className="p-3 sm:p-4 md:px-8 space-y-4">
      {/* Lỗi backend khi đổi trạng thái */}
      {detailError && (
        <div className="app-alert app-alert--danger">{detailError}</div>
      )}
      {/* Main Info Card */}
      <div className="app-card space-y-4">
        {/* Time & Status */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex items-center justify-center px-3 py-1.5 text-sm font-bold rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
            {localSession.time}
          </div>
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <span className={`${statusStyle.bg} app-badge--md`}>
              {businessStatus}
            </span>
            {isUpcomingDetail && (
              <span
                className={`app-badge app-badge--md ${
                  reminderStatus === REMINDER_STATUS.REMINDED
                    ? "app-badge--success"
                    : "app-badge--warning"
                }`}
              >
                {reminderStatus}
              </span>
            )}
          </div>
        </div>
        {isUpcomingDetail && eligibility.isOverdue && (
          <div className="app-alert app-alert--warning py-2 text-xs font-semibold">
            Quá giờ chưa ghi nhận kết quả
          </div>
        )}

        {/* Client Info */}
        <div className="flex items-center gap-3 pt-1">
          <Avatar size="large" src={client?.avatar || `https://i.pravatar.cc/150?u=${localSession.clientId || localSession.id}`} alt={localSession.clientName} />
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold text-slate-900 truncate">{localSession.clientName}</p>
            <p className="text-xs text-slate-500 mt-0.5">{localSession.phone}</p>
          </div>
        </div>

        {/* Colored Pill Boxes — strict grid-cols-3, never wraps */}
        <div className="grid grid-cols-3 gap-2 w-full pt-1">
          <div className={`flex flex-col items-center justify-center text-center p-2.5 rounded-xl min-w-0 ${getFocusPillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NỘI DUNG</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{localSession.workoutType || localSession.focus}</span>
          </div>
          <div className={`flex flex-col items-center justify-center text-center p-2.5 rounded-xl min-w-0 ${getProgressPillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">TIẾN ĐỘ</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{detailProgressLabel}</span>
          </div>
          <div className={`flex flex-col items-center justify-center text-center p-2.5 rounded-xl min-w-0 ${getDatePillStyle()}`}>
            <span className="text-[10px] font-semibold uppercase opacity-75 leading-tight mb-0.5">NGÀY TẬP</span>
            <span className="text-xs font-bold leading-snug line-clamp-2 break-words w-full">{formatDateLabel(localSession.date, localSession.dateLabel)}</span>
          </div>
        </div>
      </div>

      {/* Bài tập dự kiến của buổi tập (lấy từ trường exercises) */}
      {localSession.exercises && localSession.exercises.length > 0 && (
        <div className="app-card space-y-2.5">
          <h2 className="app-section-title">Bài tập dự kiến</h2>
          <div className="space-y-2">
            {localSession.exercises.map((exercise, index) => (
              <div key={index} className="flex items-start gap-2.5">
                <span className="shrink-0 w-5 h-5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold flex items-center justify-center text-center">
                  {index + 1}
                </span>
                <p className="flex-1 min-w-0 text-sm text-slate-700 leading-snug app-break">{exercise}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ghi chú buổi tập: chỉ đọc từ Session.note (không có chỉnh sửa local-only) */}
      <div className="app-card space-y-3">
        <h2 className="app-section-title">Ghi chú buổi tập</h2>
        {localSession.notes && localSession.notes.length > 0 ? (
          <div className="space-y-2">
            {localSession.notes.slice().reverse().map((note, idx) => (
              <div key={note.id ?? idx} className="bg-slate-50 rounded-xl p-3 border border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Ghi chú</span>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line app-break">{note.text}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Buổi tập này chưa có ghi chú.</p>
        )}
      </div>

      {/* Thao tác cho buổi chưa hoàn thành */}
      {businessStatus === SESSION_STATUS.SCHEDULED && (
        <div className="app-card space-y-3">
          <h2 className="app-section-title">Cập nhật trạng thái</h2>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={isUpdatingStatus || !eligibility.canComplete}
              className="app-btn app-btn--success app-btn--block"
              onClick={() => handleStatusChange(SESSION_STATUS.COMPLETED)}
            >
              Hoàn thành buổi tập
            </button>
            {eligibility.valid && !eligibility.canComplete && (
              <p className="text-xs text-slate-500 text-center">
                Có thể hoàn thành từ {endTimeLabel}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {eligibility.canRemind && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  className="app-btn app-btn--secondary app-btn--sm flex-1"
                  onClick={() => handleStatusChange(SESSION_STATUS.SCHEDULED)}
                >
                  Đã nhắc lịch
                </button>
              )}
              {eligibility.canCancel && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  className="app-btn app-btn--danger-soft app-btn--sm flex-1"
                  onClick={() => handleStatusChange(SESSION_STATUS.CANCELLED)}
                >
                  Hủy buổi (Trả lịch trống)
                </button>
              )}
              {eligibility.canAbsent && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  className="app-btn app-btn--warning-soft app-btn--sm flex-1"
                  onClick={() => handleStatusChange(SESSION_STATUS.ABSENT)}
                >
                  Khách vắng mặt (No-show)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Buổi đã chốt lịch sử: khóa toàn bộ thao tác */}
      {(businessStatus === SESSION_STATUS.COMPLETED ||
        businessStatus === SESSION_STATUS.CANCELLED ||
        businessStatus === SESSION_STATUS.ABSENT) && (
        <div
          className={`border rounded-2xl p-4 ${
            businessStatus === SESSION_STATUS.COMPLETED
              ? "bg-emerald-50 border-emerald-200"
              : businessStatus === SESSION_STATUS.CANCELLED
                ? "bg-red-50/60 border-red-200"
                : "bg-slate-50 border-slate-200"
          }`}
        >
          <p
            className={`font-bold ${
              businessStatus === SESSION_STATUS.COMPLETED
                ? "text-emerald-800"
                : businessStatus === SESSION_STATUS.CANCELLED
                  ? "text-red-700"
                  : "text-slate-700"
            }`}
          >
            {businessStatus === SESSION_STATUS.COMPLETED
              ? "Buổi tập đã hoàn thành"
              : businessStatus === SESSION_STATUS.ABSENT
                ? "Khách đã vắng mặt (No-show)"
                : "Buổi tập đã hủy"}
          </p>
          <p
            className={`text-sm mt-1 leading-relaxed ${
              businessStatus === SESSION_STATUS.COMPLETED
                ? "text-emerald-700"
                : "text-slate-500"
            }`}
          >
            Trạng thái này không thể thay đổi. Tạo buổi tập mới nếu cần.
          </p>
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
    subscribeDataSync,
  } = useAppContext();

  // Scroll ref riêng biệt cho danh sách buổi tập
  const scrollRef = useRef(null);

  // Đồng hồ cập nhật mỗi giây để trạng thái nút Hoàn thành tự đổi khi đến giờ kết thúc
  const now = useNow();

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
  const matrixRequestRef = useRef(0);
  const matrixInFlightRef = useRef(false);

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
    const requestId = matrixRequestRef.current + 1;
    matrixRequestRef.current = requestId;
    matrixInFlightRef.current = true;
    try {
      setIsLoadingMatrix(true);
      setMatrixError("");
      const data = await fetchSlotAvailability(dateLabel);
      if (matrixRequestRef.current !== requestId) return;
      setSlotBoard(Array.isArray(data) ? data : []);
    } catch (error) {
      if (matrixRequestRef.current === requestId) {
        setMatrixError(error.message || "Không tải được lịch trống của PT.");
      }
    } finally {
      if (matrixRequestRef.current === requestId) {
        matrixInFlightRef.current = false;
        setIsLoadingMatrix(false);
      }
    }
  };

  // Mỗi lần đổi ngày -> gọi GET /sessions/availability
  useEffect(() => {
    let isActive = true;
    const requestId = matrixRequestRef.current + 1;
    matrixRequestRef.current = requestId;
    matrixInFlightRef.current = true;

    async function loadSlots() {
      try {
        setIsLoadingMatrix(true);
        setMatrixError("");
        const data = await fetchSlotAvailability(selectedMatrixDay);
        if (isActive && matrixRequestRef.current === requestId) {
          setSlotBoard(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        if (isActive && matrixRequestRef.current === requestId) {
          setMatrixError(error.message || "Không tải được lịch trống của PT.");
        }
      } finally {
        if (matrixRequestRef.current === requestId) {
          matrixInFlightRef.current = false;
          if (isActive) setIsLoadingMatrix(false);
        }
      }
    }

    loadSlots();
    return () => {
      isActive = false;
    };
  }, [selectedMatrixDay]);

  // Refresh âm thầm bảng ca trống khi chu kỳ đồng bộ chạy (chỉ khi tab đang xem)
  useDataSyncSubscription(subscribeDataSync, () => {
    if (activeTab !== "schedule" || !showSlotBoard) return;
    if (matrixInFlightRef.current || blockingSlotTime) return;
    const requestId = matrixRequestRef.current + 1;
    matrixRequestRef.current = requestId;
    matrixInFlightRef.current = true;
    const day = selectedMatrixDay;
    fetchSlotAvailability(day)
      .then((data) => {
        if (matrixRequestRef.current !== requestId) return;
        const nextBoard = Array.isArray(data) ? data : [];
        setSlotBoard((previous) =>
          isEqualData(previous, nextBoard) ? previous : nextBoard
        );
      })
      .catch(() => {
        // Giữ nguyên bảng ca cũ nếu lỗi mạng
      })
      .finally(() => {
        if (matrixRequestRef.current === requestId) {
          matrixInFlightRef.current = false;
        }
      });
  });

  // ----- Dữ liệu tính toán từ state -----

  // Tìm học viên của buổi tập để luôn hiển thị tiến độ gói mới nhất
  const getClientForSession = (session) =>
    clients.find((client) => String(client.id) === String(session.clientId));

  const todayYmd = getVietnamTodayYmd(now);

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
      (s) => getSessionTimeEligibility(s, now).canRemind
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
    const group = getDayGroup(s, now);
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
      count: sessions.filter((s) => getSessionTimeEligibility(s, now).canRemind)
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
      <div ref={scrollRef} className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100">
      <div>
          {/* Header chuẩn: sticky, chừa safe-area trên + khoảng trống capsule phải */}
          <div className="safe-area-top sticky top-0 z-30 bg-white border-b border-slate-200 w-full pb-0">
            {/* Hàng tiêu đề chừa khoảng trống bên phải cho capsule của Zalo */}
            <div className="flex items-center gap-3 pl-3 pr-[var(--app-capsule-reserve)] sm:pl-4 md:pl-8 md:pr-[var(--app-capsule-reserve)]">
              <BackButton onClick={() => navigate(-1)} />
              <div className="flex-1 min-w-0">
                <h1 className="app-page-header__title truncate">Lịch &amp; Buổi tập</h1>
                <p className="app-page-header__subtitle truncate">Quản lý buổi tập và giờ làm việc của PT</p>
              </div>
            </div>

            {/* Tab con: Lịch tập | Lịch làm việc — full-width, không chừa capsule */}
            <div className="w-full px-3 sm:px-4 md:px-8 pt-3 pb-2.5">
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
            className={activeTab === "schedule" ? "px-3 sm:px-4 md:px-8 pt-4 pb-2 space-y-3" : "hidden"}
          >
            {/* Search Input + hành động tạo buổi / chặn giờ */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <SearchIcon />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên học viên hoặc nội dung tập..."
                  className="app-input app-input--search"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="app-btn app-btn--primary app-btn--sm flex-1 sm:flex-none"
                >
                  + Tạo buổi tập mới
                </button>
                <button
                  type="button"
                  aria-expanded={showBlockForm}
                  onClick={handleToggleBlockForm}
                  className="app-btn app-btn--warning-soft app-btn--sm shrink-0"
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
                className="bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-3"
              >
                <p className="text-sm font-bold text-amber-800">
                  Chặn ngày / khung giờ
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="matrix-block-date" className="app-label text-amber-800">
                      Ngày
                    </label>
                    <input
                      id="matrix-block-date"
                      type="date"
                      value={blockDate}
                      onChange={(event) => setBlockDate(event.target.value)}
                      required
                      className="app-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="matrix-block-time" className="app-label text-amber-800">
                      Thời gian
                    </label>
                    <select
                      id="matrix-block-time"
                      value={blockTime}
                      onChange={(event) => setBlockTime(event.target.value)}
                      className="app-select"
                    >
                      <option value="ALL">Cả ngày (Nghỉ)</option>
                      {STANDARD_TIME_SLOTS.map((time) => (
                        <option key={time} value={time}>{time}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="matrix-block-reason" className="app-label text-amber-800">
                      Lý do
                    </label>
                    <input
                      id="matrix-block-reason"
                      type="text"
                      value={blockReason}
                      onChange={(event) => setBlockReason(event.target.value)}
                      placeholder="PT bận / Nghỉ"
                      className="app-input"
                    />
                  </div>
                </div>

                {blockError && (
                  <p className="app-alert app-alert--danger py-2">
                    {blockError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isBlocking}
                    className="app-btn app-btn--warning-soft app-btn--sm flex-1"
                  >
                    {isBlocking ? "Đang thêm..." : "+ Thêm"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBlockForm(false)}
                    className="app-btn app-btn--secondary app-btn--sm shrink-0"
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

            {/* Lỗi backend khi điểm danh / nhắc lịch */}
            {actionError && (
              <div className="app-alert app-alert--danger">{actionError}</div>
            )}

            {/* Lỗi duyệt/từ chối (ví dụ 409: ca vừa bị học viên khác đặt) */}
            {requestActionError && (
              <div className="app-alert app-alert--danger">{requestActionError}</div>
            )}

            {/* Yêu cầu đổi lịch từ học viên đang chờ PT duyệt */}
            {pendingRequests.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-amber-800">
                      Yêu cầu đổi lịch chờ duyệt
                    </p>
                    <p className="text-xs text-amber-700 mt-0.5">
                      {pendingRequests.length} yêu cầu mới từ học viên
                    </p>
                  </div>
                  <span className="shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap min-w-[24px] h-6 px-2 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                    {pendingRequests.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="bg-white rounded-xl border border-amber-200 p-3 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="text-sm font-bold text-slate-900 app-break">
                            {request.client ? request.client.name : "Học viên"}
                          </span>
                          {request.client && (
                            <span className="text-[11px] text-slate-500">
                              {request.client.phone}
                            </span>
                          )}
                        </div>
                        <RequestStatusBadge status={request.status} />
                      </div>

                      {/* Phân biệt rõ lịch gốc / lịch đề xuất / lịch hiện tại */}
                      <RequestScheduleSummary request={request} />

                      {request.reason && (
                        <p className="text-[11px] text-slate-500 mt-1.5 app-break">
                          Lý do: {request.reason}
                        </p>
                      )}

                      {/* Ô nhập ghi chú khi PT chọn Từ chối */}
                      {rejectingRequestId === request.id ? (
                        <div className="mt-2.5 space-y-2">
                          <input
                            type="text"
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            placeholder="Nhập lý do từ chối (bắt buộc)"
                            aria-label="Lý do từ chối"
                            className="app-input"
                          />
                          <p className="app-helper mt-0">
                            Lý do từ chối là bắt buộc và sẽ được gửi tới học viên.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleRejectRequest(request.id)}
                              disabled={processingRequestId !== null}
                              className="app-btn app-btn--danger app-btn--sm flex-1"
                            >
                              {processingRequestId === request.id
                                ? "Đang xử lý..."
                                : "Xác nhận từ chối"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingRequestId(null)}
                              disabled={processingRequestId !== null}
                              className="app-btn app-btn--secondary app-btn--sm shrink-0"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-2 mt-2.5">
                          <button
                            type="button"
                            onClick={() => handleApproveRequest(request.id)}
                            disabled={processingRequestId !== null}
                            className="app-btn app-btn--success app-btn--sm flex-1"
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
                            className="app-btn app-btn--danger-soft app-btn--sm shrink-0"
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
            <div className="app-card p-3">
              {/* Thanh tiêu đề: chạm để thu gọn / mở rộng bảng */}
              <button
                type="button"
                aria-expanded={showSlotBoard}
                onClick={() => setShowSlotBoard(!showSlotBoard)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block app-section-title">
                    Lịch trống &amp; Ca dạy của PT
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">
                    Chạm vào ca trống để xếp lịch ngay
                  </span>
                </span>
                <span className="shrink-0 app-badge app-badge--neutral">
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
                      <p className="text-xs font-bold text-slate-700 app-break">
                        Lịch ngày {resolveDisplayDayInfo(selectedMatrixDay)}
                      </p>
                      <OtherDatePicker
                        selectedDateLabel={selectedMatrixDay}
                        onChange={handleMatrixDateChange}
                      />
                    </div>
                  </div>

                  {/* Chú giải trạng thái khung giờ: màu + văn bản */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm border border-dashed border-emerald-500 bg-emerald-50" />
                      Còn trống
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm border border-indigo-300 bg-indigo-50" />
                      Đã có lịch
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm border border-rose-300 bg-rose-50" />
                      PT đã chặn
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm border border-slate-300 bg-slate-100" />
                      Ngoài giờ / Nghỉ
                    </span>
                  </div>

                  {isLoadingMatrix && (
                    <p className="text-xs text-slate-400 py-3 text-center">
                      Đang tải lịch trống...
                    </p>
                  )}

                  {matrixError && (
                    <div className="app-alert app-alert--danger mt-2 py-2">
                      {matrixError}
                    </div>
                  )}

                  {matrixNotice && (
                    <div className="app-alert app-alert--success mt-2 py-2">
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
                              className="slot-tile slot-tile--booked"
                            >
                              <span className="slot-tile__time">{slot.time}</span>
                              <span className="slot-tile__meta">Đã có lịch</span>
                              {slot.bookedBy && (
                                <span className="slot-tile__meta font-bold">
                                  {slot.bookedBy}
                                </span>
                              )}
                            </div>
                          );
                        }

                        // 2) Ca bị PT chặn -> hiện lý do + nút Mở lại
                        if (slot.blockedSlotId) {
                          return (
                            <div
                              key={slot.time}
                              className="slot-tile slot-tile--blocked"
                            >
                              <span className="slot-tile__time">{slot.time}</span>
                              <span className="slot-tile__meta">
                                {slot.unavailableReason || "PT đã chặn giờ"}
                              </span>
                              <div className="slot-tile__actions">
                                <button
                                  type="button"
                                  onClick={() => handleReopenSlot(slot)}
                                  className="app-btn app-btn--secondary app-btn--xs w-full"
                                >
                                  Mở lại
                                </button>
                              </div>
                            </div>
                          );
                        }

                        // 3) Ca trống -> xếp lịch hoặc chặn giờ
                        if (slot.isAvailable) {
                          return (
                            <div
                              key={slot.time}
                              className="slot-tile slot-tile--available"
                            >
                              <span className="slot-tile__time">{slot.time}</span>
                              <span className="slot-tile__meta">Còn trống</span>
                              <div className="slot-tile__actions">
                                <button
                                  type="button"
                                  onClick={() => handleOpenAddFromSlot(slot.time)}
                                  className="app-btn app-btn--success app-btn--xs w-full"
                                >
                                  + Xếp lịch
                                </button>
                                <button
                                  type="button"
                                  disabled={blockingSlotTime === slot.time}
                                  onClick={() => handleBlockSlot(slot)}
                                  className="app-btn app-btn--danger-soft app-btn--xs w-full"
                                >
                                  {blockingSlotTime === slot.time
                                    ? "Đang chặn..."
                                    : "Chặn giờ"}
                                </button>
                              </div>
                            </div>
                          );
                        }

                        // 4) Ngày nghỉ / ngoài giờ làm việc -> hiện đúng lý do
                        return (
                          <div
                            key={slot.time}
                            className="slot-tile slot-tile--off"
                          >
                            <span className="slot-tile__time">{slot.time}</span>
                            <span className="slot-tile__meta">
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
                        now={now}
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
                        now={now}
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
                        now={now}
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
                        now={now}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Empty State */}
              {filteredSessions.length === 0 && (
                <div className="app-card p-8 text-center">
                  <p className="text-base font-bold text-slate-900 mb-1">Không tìm thấy buổi tập</p>
                  <p className="text-sm text-slate-500">
                    {searchQuery ? "Thử từ khóa khác hoặc xóa bộ lọc" : "Chưa có buổi tập nào. Hãy thêm buổi tập đầu tiên!"}
                  </p>
                </div>
              )}
            </div>

            {/* Lịch sử yêu cầu đổi lịch (mặc định thu gọn, đặt cuối trang) */}
            <div className="app-card p-3 space-y-2">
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
                <span className="shrink-0 app-badge app-badge--neutral">
                  {showRequestHistory ? "Thu gọn" : "Mở rộng"}
                </span>
              </button>

              {showRequestHistory && (
                processedRequests.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Chưa có yêu cầu đổi lịch nào đã xử lý.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {processedRequests.map((request) => (
                      <div
                        key={request.id}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-800 app-break">
                            {request.client ? request.client.name : "Học viên"}
                          </span>
                          <RequestStatusBadge status={request.status} />
                        </div>

                        {/* Lịch gốc / đề xuất / hiện tại */}
                        <RequestScheduleSummary request={request} />

                        {request.reason && (
                          <p className="text-[11px] text-slate-500 mt-1.5 app-break">
                            Lý do: {request.reason}
                          </p>
                        )}
                        {request.status === REQUEST_STATUS.REJECTED &&
                          request.ptNote && (
                            <p className="text-[11px] text-red-600 mt-1 font-medium app-break">
                              Lý do từ chối: {request.ptNote}
                            </p>
                          )}
                        {request.status === REQUEST_STATUS.APPROVED &&
                          request.ptNote && (
                            <p className="text-[11px] text-indigo-700 mt-1 app-break">
                              Ghi chú PT: {request.ptNote}
                            </p>
                          )}
                        {request.status === REQUEST_STATUS.INVALIDATED && (
                          <p className="text-[11px] text-slate-600 mt-1 app-break">
                            Không còn hiệu lực:{" "}
                            {request.invalidatedReason || "Yêu cầu đã hết hiệu lực"}
                          </p>
                        )}
                      </div>
                    ))}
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
                ? "px-3 sm:px-4 md:px-8 pt-4 pb-4"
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
