import { Page } from "zmp-ui";
import React, { useEffect, useRef, useState } from "react";
import { useAppContext } from "../../context/AppContext";
import { fetchSlotAvailability } from "../../services/api";
import {
  formatDateToDateLabel,
  formatSessionDateDisplay,
  getSessionDateYmd,
  getSessionTimeEligibility,
  getVietnamTodayYmd,
  parseYMDToLocalDate,
  resolveDisplayDayInfo,
} from "../../utils/dateHelper";
import {
  getReminderStatus,
  normalizeSessionStatus,
  REMINDER_STATUS,
  REQUEST_STATUS,
  SESSION_STATUS,
} from "../../utils/sessionStatus";
import { getSlotTone } from "../../utils/reschedule";
import { isEqualData } from "../../utils/dataEqual.mjs";
import { useDataSyncSubscription } from "../../utils/useDataSyncSubscription";
import RequestScheduleSummary, {
  RequestStatusBadge,
} from "../../components/reschedule-summary";
import { OtherDatePicker, RealDayStrip } from "../../components/day-strip";

// ----- Hàm hỗ trợ hiển thị -----

// Badge theo trạng thái buổi tập (chuẩn hóa legacy khi đọc)
function getStatusClass(status) {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.COMPLETED)
    return "app-badge app-badge--success";
  if (normalized === SESSION_STATUS.CANCELLED)
    return "app-badge app-badge--danger";
  if (normalized === SESSION_STATUS.ABSENT)
    return "app-badge app-badge--neutral";
  return "app-badge app-badge--info";
}

// Sắp xếp: buổi chưa xong lên trên, đã hoàn thành xuống dưới
function sessionWeight(status) {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.SCHEDULED) return 1;
  if (normalized === SESSION_STATUS.ABSENT) return 2;
  if (normalized === SESSION_STATUS.CANCELLED) return 3;
  if (normalized === SESSION_STATUS.COMPLETED) return 4;
  return 1;
}

// Buổi tập còn được phép xin đổi lịch
function canReschedule(status) {
  return normalizeSessionStatus(status) === SESSION_STATUS.SCHEDULED;
}

// Lý do an toàn cho học viên: không bao giờ lộ tên học viên khác
function getClientSlotReason(slot) {
  if (slot.blockedSlotId) return "PT đã chặn giờ";
  return slot.unavailableReason || "Đã có lịch";
}

// ============================================================
// Tab 1 - Lịch tập của học viên: xem buổi tập + xin đổi lịch
// ============================================================
export default function ClientSessionsPage({ onOpenZaloMessage }) {
  const {
    currentUser,
    clientPortalSessions,
    rescheduleRequests,
    createRescheduleRequest,
    isLoading,
    subscribeDataSync,
  } = useAppContext();

  // Scroll ref riêng cho trang này
  const scrollRef = useRef(null);
  // Tăng mỗi lần tải slot để bỏ qua response cũ khi chuyển ngày nhanh
  const slotsRequestRef = useRef(0);
  const slotsInFlightRef = useRef(false);

  // Buổi tập đang mở panel "Xin đổi lịch" (null = đóng)
  const [requestSessionId, setRequestSessionId] = useState(null);
  // Ngày / giờ / lý do học viên chọn
  const [requestDateLabel, setRequestDateLabel] = useState("Hôm nay");
  const [requestTime, setRequestTime] = useState("");
  const [requestReason, setRequestReason] = useState("");
  // 7 khung giờ lấy từ GET /sessions/availability (đã ẩn tên học viên khác)
  const [slotList, setSlotList] = useState([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [panelError, setPanelError] = useState("");
  // Thông báo gửi yêu cầu thành công
  const [notice, setNotice] = useState("");
  // Yêu cầu đổi lịch mặc định thu gọn; không tự mở lại khi dữ liệu thay đổi
  const [showRescheduleRequests, setShowRescheduleRequests] = useState(false);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  // Tải 7 khung giờ của ngày đang chọn; bỏ qua response cũ nếu đã đổi ngày
  const loadSlots = async (dateLabel) => {
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;
    try {
      setIsLoadingSlots(true);
      setPanelError("");
      setSlotList([]);
      const data = await fetchSlotAvailability(dateLabel);
      if (slotsRequestRef.current !== requestId) return;
      setSlotList(Array.isArray(data) ? data : []);
    } catch (error) {
      if (slotsRequestRef.current !== requestId) return;
      setSlotList([]);
      setPanelError(error.message || "Không tải được lịch trống của PT.");
    } finally {
      if (slotsRequestRef.current === requestId) {
        slotsInFlightRef.current = false;
        setIsLoadingSlots(false);
      }
    }
  };

  // Refresh âm thầm khung giờ khi panel đang mở (không loading, không xóa slot cũ)
  useDataSyncSubscription(subscribeDataSync, () => {
    if (!requestSessionId || isSubmitting || slotsInFlightRef.current) return;
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
    slotsInFlightRef.current = true;
    const day = requestDateLabel;
    fetchSlotAvailability(day)
      .then((data) => {
        if (slotsRequestRef.current !== requestId) return;
        const nextSlots = Array.isArray(data) ? data : [];
        setSlotList((previous) =>
          isEqualData(previous, nextSlots) ? previous : nextSlots
        );
      })
      .catch(() => {
        // Lỗi mạng khi refresh nền: giữ nguyên danh sách đang hiển thị
      })
      .finally(() => {
        if (slotsRequestRef.current === requestId) {
          slotsInFlightRef.current = false;
        }
      });
  });

  // Mở / đóng panel xin đổi lịch của 1 buổi tập
  const toggleRequestPanel = async (sessionId) => {
    if (String(requestSessionId) === String(sessionId)) {
      setRequestSessionId(null);
      return;
    }
    setRequestSessionId(sessionId);
    setRequestDateLabel("Hôm nay");
    setRequestTime("");
    setRequestReason("");
    setPanelError("");
    setNotice("");
    await loadSlots("Hôm nay");
  };

  // Chọn ngày: 2 pill Hôm nay / Ngày mai hoặc lịch cụ thể
  const changeDateLabel = async (dateLabel) => {
    setRequestDateLabel(dateLabel);
    setRequestTime("");
    await loadSlots(dateLabel);
  };

  // Chọn ngày cụ thể từ ô lịch (YYYY-MM-DD -> Hôm nay / Ngày mai / DD/MM/YYYY)
  const handlePickDate = async (event) => {
    if (!event.target.value) return;
    const pickedDate = parseYMDToLocalDate(event.target.value);
    if (pickedDate) await changeDateLabel(formatDateToDateLabel(pickedDate));
  };

  // Gửi yêu cầu đổi lịch (backend kiểm tra lại quyền sở hữu + ca trống)
  const handleSubmitRequest = async (sessionId) => {
    if (isSubmitting) return;
    if (!requestTime) {
      setPanelError("Vui lòng chọn một khung giờ còn trống.");
      return;
    }

    try {
      setIsSubmitting(true);
      setPanelError("");
      await createRescheduleRequest({
        sessionId,
        requestedDateLabel: requestDateLabel,
        requestedTime: requestTime,
        reason: requestReason.trim(),
      });
      setRequestSessionId(null);
      setNotice("Đã gửi yêu cầu đổi lịch. Vui lòng chờ PT duyệt.");
    } catch (error) {
      setPanelError(error.message || "Không gửi được yêu cầu đổi lịch.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Danh sách buổi tập: chưa hoàn thành lên đầu, cùng nhóm theo ngày/giờ thực tế
  const orderedSessions = [...clientPortalSessions].sort((a, b) => {
    const weightDiff = sessionWeight(a.status) - sessionWeight(b.status);
    if (weightDiff !== 0) return weightDiff;
    const dateDiff = String(getSessionDateYmd(a) || "").localeCompare(
      String(getSessionDateYmd(b) || "")
    );
    if (dateDiff !== 0) return dateDiff;
    return String(a.time || "").localeCompare(String(b.time || ""));
  });

  // Yêu cầu đổi lịch mới nhất trước (ngày mong muốn chuẩn giảm dần, fallback createdAt)
  const orderedRequests = [...rescheduleRequests].sort((a, b) => {
    const dateDiff = String(b.requestedDate || "").localeCompare(
      String(a.requestedDate || "")
    );
    if (dateDiff !== 0) return dateDiff;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });

  // Số yêu cầu đang chờ PT duyệt (hiển thị cả khi mục đang thu gọn)
  const pendingRequestCount = orderedRequests.filter(
    (request) => request.status === REQUEST_STATUS.PENDING
  ).length;

  // Phân nhóm buổi tập không trùng lặp:
  // 1) Hôm nay: mọi buổi có ngày hôm nay (theo helper ngày giờ hiện có)
  // 2) Sắp tới: buổi đang lên lịch có ngày sau hôm nay
  // 3) Còn lại vào lịch sử, gồm cả buổi quá giờ nhưng PT chưa ghi nhận kết quả
  const todayYmd = getVietnamTodayYmd();
  const todaySessions = orderedSessions
    .filter((session) => getSessionDateYmd(session) === todayYmd)
    .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));

  const isUpcomingSession = (session) => {
    const ymd = getSessionDateYmd(session);
    return (
      Boolean(ymd) &&
      ymd > todayYmd &&
      normalizeSessionStatus(session.status) === SESSION_STATUS.SCHEDULED
    );
  };
  const upcomingSessions = orderedSessions.filter(isUpcomingSession);
  const historySessions = orderedSessions.filter(
    (session) =>
      getSessionDateYmd(session) !== todayYmd && !isUpcomingSession(session)
  );

  // Render dùng chung cho thẻ buổi tập ở các nhóm để giữ nguyên mọi thao tác hiện có
  const renderSessionCard = (session) => {
    const isOpen = String(requestSessionId) === String(session.id);
    const eligibility = getSessionTimeEligibility(session);
    const hasPendingRequest = rescheduleRequests.some(
      (request) =>
        String(request.sessionId) === String(session.id) &&
        request.status === REQUEST_STATUS.PENDING
    );
    // Chỉ hiện nút xin đổi lịch khi buổi Sắp tới, chưa bắt đầu
    // và chưa có yêu cầu PENDING cho chính buổi này.
    const canRequestReschedule =
      canReschedule(session.status) &&
      eligibility.canReschedule &&
      !hasPendingRequest;

    return (
      <div key={session.id} className="app-card">
        {/* Dòng 1: khung giờ + trạng thái */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900">
              {session.time}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 app-break">
              {formatSessionDateDisplay(session)} · {session.workoutType}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className={getStatusClass(session.status)}>
              {normalizeSessionStatus(session.status)}
            </span>
            {normalizeSessionStatus(session.status) ===
              SESSION_STATUS.SCHEDULED && (
              <span
                className={`app-badge ${
                  getReminderStatus(session) === REMINDER_STATUS.REMINDED
                    ? "app-badge--success"
                    : "app-badge--warning"
                }`}
              >
                {getReminderStatus(session)}
              </span>
            )}
          </div>
        </div>

        {/* Tiến độ gói tập của buổi */}
        {session.progressText && (
          <p className="text-[11px] text-slate-500 mt-1">
            {session.progressText}
          </p>
        )}

        {/* Buổi Sắp tới đã qua giờ kết thúc nhưng PT chưa ghi nhận kết quả */}
        {eligibility.isOverdue && (
          <p className="app-alert app-alert--warning mt-2 py-1.5 text-[11px] font-semibold">
            Quá giờ chưa ghi nhận kết quả
          </p>
        )}

        {/* Ghi chú PT gửi cho học viên */}
        {session.note && (
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 mt-2 app-break whitespace-pre-line">
            {session.note}
          </p>
        )}

        {/* Thông báo khi buổi tập không đủ điều kiện / đã có yêu cầu chờ duyệt */}
        {canReschedule(session.status) && hasPendingRequest && (
          <p className="app-alert app-alert--warning mt-3 py-2 text-[11px]">
            Buổi tập này đang có yêu cầu đổi lịch chờ PT duyệt.
          </p>
        )}
        {canReschedule(session.status) &&
          !hasPendingRequest &&
          !eligibility.canReschedule && (
            <p className="app-alert mt-3 bg-slate-50 border-slate-200 text-slate-500 py-2 text-[11px]">
              Không thể xin đổi lịch khi buổi tập đã bắt đầu.
            </p>
          )}

        {/* Nút mở panel xin đổi lịch cho buổi đủ điều kiện */}
        {canRequestReschedule && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggleRequestPanel(session.id)}
            className="app-btn app-btn--soft app-btn--sm app-btn--block mt-3"
          >
            {isOpen ? "Đóng yêu cầu đổi lịch" : "Xin đổi lịch"}
          </button>
        )}

        {/* Panel đổi lịch inline */}
        {isOpen && canRequestReschedule && (
          <div className="mt-3 border-t border-slate-200 pt-3 space-y-3">
            {/* Bước 1: chọn ngày theo lịch thật 7 ngày */}
            <div>
              <p className="app-label mb-1.5">
                1. Chọn ngày mong muốn
              </p>
              <RealDayStrip
                selectedDateLabel={requestDateLabel}
                onSelect={changeDateLabel}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                <p className="text-[11px] font-bold text-blue-700 app-break">
                  {resolveDisplayDayInfo(requestDateLabel)}
                </p>
                <OtherDatePicker
                  selectedDateLabel={requestDateLabel}
                  onChange={handlePickDate}
                />
              </div>
            </div>

            {/* Bước 2: chọn khung giờ PT còn trống */}
            <div>
              <p className="app-label mb-1.5">
                2. Chọn khung giờ còn trống
              </p>

              {/* Cả ngày PT nghỉ -> hướng dẫn chọn ngày khác */}
              {isDayOff && (
                <div className="app-alert app-alert--warning mb-2 py-2 text-[11px]">
                  PT không làm việc vào ngày này. Vui lòng chọn ngày khác.
                </div>
              )}

              {isLoadingSlots ? (
                <p className="text-xs text-slate-400 py-2 text-center">
                  Đang tải lịch trống...
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {slotList.map((slot) => {
                    const tone = getSlotTone(slot);
                    if (slot.isAvailable) {
                      const isSelected = requestTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setRequestTime(slot.time)}
                          className={`slot-tile ${
                            isSelected
                              ? "slot-tile--selected"
                              : "slot-tile--available"
                          }`}
                        >
                          <span className="slot-tile__time">{slot.time}</span>
                          <span className="slot-tile__meta">
                            {isSelected ? "✓ Đang chọn" : "Còn trống"}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={slot.time}
                        className={`slot-tile slot-tile--${tone} cursor-not-allowed`}
                      >
                        <span className="slot-tile__time">{slot.time}</span>
                        <span className="slot-tile__meta">
                          {getClientSlotReason(slot)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bước 3: lý do (không bắt buộc) */}
            <div>
              <label className="app-label" htmlFor={`reschedule-reason-${session.id}`}>
                3. Lý do (không bắt buộc)
              </label>
              <input
                id={`reschedule-reason-${session.id}`}
                type="text"
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="Ví dụ: Bận họp đột xuất"
                className="app-input"
              />
            </div>

            {/* Lỗi gửi yêu cầu (kể cả 409 ca vừa bị người khác đặt) */}
            {panelError && (
              <p className="app-alert app-alert--danger py-2">
                {panelError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleSubmitRequest(session.id)}
                disabled={isSubmitting}
                className="app-btn app-btn--primary app-btn--sm flex-1"
              >
                {isSubmitting ? "Đang gửi..." : "Gửi yêu cầu đổi lịch"}
              </button>
              <button
                type="button"
                onClick={() => setRequestSessionId(null)}
                className="app-btn app-btn--secondary app-btn--sm shrink-0"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Cả ngày PT nghỉ -> hiện banner hướng dẫn chọn ngày khác
  const isDayOff =
    slotList.length > 0 &&
    slotList.every((slot) => slot.unavailableReason === "PT nghỉ ngày này");

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >
        {/* Header chuẩn: chừa safe-area trên và khoảng trống cho capsule Zalo bên phải */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Lịch tập của tôi</h1>
          <p className="app-page-header__subtitle">
            {currentUser ? currentUser.name : "Học viên"} · Xin đổi lịch khi bận đột xuất
          </p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thông báo gửi yêu cầu thành công */}
          {notice && (
            <div className="app-alert app-alert--success">{notice}</div>
          )}

          {/* 1. Lịch tập hôm nay */}
          <section aria-labelledby="client-today-heading">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 id="client-today-heading" className="app-section-title">
                Lịch tập hôm nay
              </h2>
              {isLoading && (
                <span className="text-[11px] text-slate-400">Đang tải...</span>
              )}
            </div>

            {todaySessions.length === 0 ? (
              <div className="app-card p-4 text-center">
                <p className="text-xs text-slate-500">
                  Hôm nay bạn chưa có buổi tập nào.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {todaySessions.map((session) => renderSessionCard(session))}
              </div>
            )}
          </section>

          {/* 2. Lịch tập sắp tới */}
          <section aria-labelledby="client-upcoming-heading">
            <h2 id="client-upcoming-heading" className="app-section-title mb-2">
              Lịch tập sắp tới
            </h2>

            {upcomingSessions.length === 0 ? (
              <div className="app-card p-4 text-center">
                <p className="text-xs text-slate-500">
                  Chưa có buổi tập nào sắp tới.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingSessions.map((session) => renderSessionCard(session))}
              </div>
            )}
          </section>

          {/* 3. Yêu cầu đổi lịch của tôi (mặc định thu gọn) */}
          <div className="app-card">
            <button
              type="button"
              aria-expanded={showRescheduleRequests}
              aria-controls="client-reschedule-requests"
              onClick={() =>
                setShowRescheduleRequests((previous) => !previous)
              }
              className="w-full flex items-center justify-between gap-2 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="flex items-center gap-2 min-w-0 flex-wrap">
                <h2 className="app-section-title">
                  Yêu cầu đổi lịch của tôi
                </h2>
                <span
                  className={`shrink-0 app-badge ${
                    pendingRequestCount > 0
                      ? "app-badge--warning"
                      : "app-badge--neutral"
                  }`}
                >
                  {pendingRequestCount} chờ duyệt
                </span>
              </span>
              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600">
                {showRescheduleRequests ? "Thu gọn" : "Mở rộng"}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`w-4 h-4 transition-transform duration-150 ${
                    showRescheduleRequests ? "rotate-90" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </span>
            </button>

            {showRescheduleRequests && (
              <div id="client-reschedule-requests" className="mt-3">
                {orderedRequests.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Bạn chưa gửi yêu cầu đổi lịch nào.
                  </p>
                )}

                <div className="space-y-2">
                  {orderedRequests.map((request) => (
                    <div
                      key={request.id}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 app-break">
                          Lịch đề xuất: {request.requestedTime}
                        </span>
                        <RequestStatusBadge status={request.status} />
                      </div>

                      {/* Phân biệt rõ lịch gốc / đề xuất / hiện tại */}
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
                            PT phản hồi: {request.ptNote}
                          </p>
                        )}
                      {request.status === REQUEST_STATUS.INVALIDATED && (
                        <p className="text-[11px] text-slate-600 mt-1 app-break">
                          Không còn hiệu lực:{" "}
                          {request.invalidatedReason ||
                            "Yêu cầu đã hết hiệu lực"}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 4. Lịch sử buổi tập */}
          <section aria-labelledby="client-history-heading">
            <h2 id="client-history-heading" className="app-section-title mb-2">
              Lịch sử buổi tập
            </h2>

            {historySessions.length === 0 ? (
              <div className="app-card p-4 text-center">
                <p className="text-xs text-slate-500">
                  Chưa có buổi tập nào trong lịch sử.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {historySessions.map((session) => renderSessionCard(session))}
              </div>
            )}
          </section>

          {/* Nút nhắn tin đặt trong vùng nội dung để không bị capsule Zalo che */}
          <button
            type="button"
            onClick={onOpenZaloMessage}
            className="app-btn app-btn--soft app-btn--sm app-btn--block sm:w-auto"
          >
            Nhắn tin cho PT
          </button>
        </div>
      </div>
    </Page>
  );
}
