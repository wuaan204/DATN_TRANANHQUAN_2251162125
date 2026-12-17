import { Page } from "zmp-ui";
import React, { useEffect, useRef, useState } from "react";
import { useAppContext } from "../../context/AppContext";
import { fetchSlotAvailability } from "../../services/api";
import {
  formatDateLabelToInputValue,
  formatDateToDateLabel,
  formatRequestedDateDisplay,
  formatSessionDateDisplay,
  getNext7DaysCalendar,
  getSessionDateYmd,
  getSessionTimeEligibility,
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

// ----- Hàm hỗ trợ hiển thị -----

// Màu badge theo trạng thái buổi tập (chuẩn hóa legacy khi đọc)
function getStatusClass(status) {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.COMPLETED)
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (normalized === SESSION_STATUS.CANCELLED)
    return "bg-red-50 text-red-700 border-red-200";
  if (normalized === SESSION_STATUS.ABSENT)
    return "bg-slate-100 text-slate-600 border-slate-200";
  return "bg-blue-100 text-blue-800 border-blue-200";
}

// Màu badge theo trạng thái yêu cầu đổi lịch
function getRequestStatus(request) {
  if (request.status === REQUEST_STATUS.APPROVED)
    return { label: "Đã duyệt", className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (request.status === REQUEST_STATUS.REJECTED)
    return { label: "Từ chối", className: "bg-red-50 text-red-700 border-red-200" };
  if (request.status === REQUEST_STATUS.INVALIDATED)
    return { label: "Không còn hiệu lực", className: "bg-slate-100 text-slate-600 border-slate-200" };
  if (request.status === REQUEST_STATUS.PENDING)
    return { label: "Chờ PT duyệt", className: "bg-amber-50 text-amber-700 border-amber-200" };
  return { label: "Không xác định", className: "bg-slate-100 text-slate-600 border-slate-200" };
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
  } = useAppContext();

  // Scroll ref riêng cho trang này
  const scrollRef = useRef(null);
  // Tăng mỗi lần tải slot để bỏ qua response cũ khi chuyển ngày nhanh
  const slotsRequestRef = useRef(0);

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

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  // Tải 7 khung giờ của ngày đang chọn; bỏ qua response cũ nếu đã đổi ngày
  const loadSlots = async (dateLabel) => {
    const requestId = slotsRequestRef.current + 1;
    slotsRequestRef.current = requestId;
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
        setIsLoadingSlots(false);
      }
    }
  };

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

  // Dải 7 ngày thật để học viên chọn ngày xin đổi lịch
  const calendarDays = getNext7DaysCalendar();

  // Cả ngày PT nghỉ -> hiện banner hướng dẫn chọn ngày khác
  const isDayOff =
    slotList.length > 0 &&
    slotList.every((slot) => slot.unavailableReason === "PT nghỉ ngày này");

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-24 md:pb-6 bg-slate-100"
      >
        {/* Header dính trên, giữ safe-area cho thanh trạng thái Zalo */}
        <div
          className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full px-4 md:px-8 pb-3"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
        >
          {/* Tiêu đề + nút nhắn PT nhanh trên thanh hành động */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-gray-900">Lịch tập của tôi</h1>
            <button
              type="button"
              onClick={onOpenZaloMessage}
              className="shrink-0 h-8 px-3 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center text-center"
            >
              Nhắn tin cho PT
            </button>
          </div>
          <p className="text-sm text-gray-500">
            {currentUser ? currentUser.name : "Học viên"} · Xin đổi lịch khi bận đột xuất
          </p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thông báo gửi yêu cầu thành công */}
          {notice && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl p-3 text-center">
              {notice}
            </div>
          )}

          {/* Yêu cầu đổi lịch của tôi */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <h2 className="text-sm font-bold text-slate-800 mb-2">
              Yêu cầu đổi lịch của tôi
            </h2>

            {orderedRequests.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-2">
                Bạn chưa gửi yêu cầu đổi lịch nào.
              </p>
            )}

            <div className="space-y-2">
              {orderedRequests.map((request) => {
                const badge = getRequestStatus(request);
                return (
                  <div
                    key={request.id}
                    className="bg-slate-50 border border-slate-200 rounded-lg p-3"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-700">
                        {formatRequestedDateDisplay(request)} · {request.requestedTime}
                      </span>
                      <span
                        className={`inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    {request.session && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Buổi hiện tại: {formatSessionDateDisplay(request.session)} · {request.session.time}
                      </p>
                    )}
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
                          PT phản hồi: {request.ptNote}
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
          </div>

          {/* Danh sách buổi tập của học viên */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              Buổi tập ({orderedSessions.length})
            </h2>
            {isLoading && (
              <span className="text-[11px] text-slate-400">Đang tải...</span>
            )}
          </div>

          {orderedSessions.length === 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Chưa có buổi tập nào
              </p>
              <p className="text-xs text-slate-500 mt-1">
                PT sẽ xếp lịch và bạn sẽ thấy buổi tập tại đây.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {orderedSessions.map((session) => {
              const isOpen =
                String(requestSessionId) === String(session.id);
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
                <div
                  key={session.id}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm p-4"
                >
                  {/* Dòng 1: khung giờ + trạng thái */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        {session.time}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatSessionDateDisplay(session)} · {session.workoutType}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center justify-center text-center whitespace-nowrap px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusClass(
                          session.status
                        )}`}
                      >
                        {normalizeSessionStatus(session.status)}
                      </span>
                      {normalizeSessionStatus(session.status) ===
                        SESSION_STATUS.SCHEDULED && (
                        <span
                          className={`inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[9px] font-bold ${
                            getReminderStatus(session) ===
                            REMINDER_STATUS.REMINDED
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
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
                    <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 mt-2 text-center">
                      Quá giờ chưa ghi nhận kết quả
                    </p>
                  )}

                  {/* Ghi chú PT gửi cho học viên */}
                  {session.note && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-2">
                      {session.note}
                    </p>
                  )}

                  {/* Thông báo khi buổi tập không đủ điều kiện / đã có yêu cầu chờ duyệt */}
                  {canReschedule(session.status) && hasPendingRequest && (
                    <p className="mt-3 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 text-center">
                      Buổi tập này đang có yêu cầu đổi lịch chờ PT duyệt.
                    </p>
                  )}
                  {canReschedule(session.status) &&
                    !hasPendingRequest &&
                    !eligibility.canReschedule && (
                      <p className="mt-3 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-center">
                        Không thể xin đổi lịch khi buổi tập đã bắt đầu.
                      </p>
                    )}

                  {/* Nút mở panel xin đổi lịch cho buổi đủ điều kiện */}
                  {canRequestReschedule && (
                    <button
                      type="button"
                      onClick={() => toggleRequestPanel(session.id)}
                      className="mt-3 w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center text-center"
                    >
                      {isOpen ? "Đóng yêu cầu đổi lịch" : "Xin đổi lịch"}
                    </button>
                  )}

                  {/* Panel đổi lịch inline */}
                  {isOpen && canRequestReschedule && (
                    <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
                      {/* Bước 1: chọn ngày theo lịch thật 7 ngày */}
                      <div>
                        <p className="text-[11px] font-bold text-slate-600 mb-1.5">
                          1. Chọn ngày mong muốn
                        </p>
                        <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                          {calendarDays.map((day) => {
                            const isSelected = requestDateLabel === day.dateLabel;
                            return (
                              <button
                                key={day.dateLabel}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => changeDateLabel(day.dateLabel)}
                                className={`shrink-0 w-[76px] px-2 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center whitespace-nowrap ${
                                  isSelected
                                    ? "bg-blue-600 text-white border-blue-600"
                                    : "bg-white text-slate-700 border-slate-300"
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
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                          <p className="text-[11px] font-bold text-blue-700">
                            {resolveDisplayDayInfo(requestDateLabel)}
                          </p>
                          <label className="inline-flex items-center justify-center text-center gap-2 h-9 px-3 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700">
                            <span>Chọn ngày khác</span>
                            <input
                              type="date"
                              value={formatDateLabelToInputValue(requestDateLabel)}
                              onChange={handlePickDate}
                              aria-label="Chọn ngày cụ thể"
                              className="bg-white text-[11px] text-slate-700 focus:outline-none"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Bước 2: chọn khung giờ PT còn trống */}
                      <div>
                        <p className="text-[11px] font-bold text-slate-600 mb-1.5">
                          2. Chọn khung giờ còn trống
                        </p>

                        {/* Cả ngày PT nghỉ -> hướng dẫn chọn ngày khác */}
                        {isDayOff && (
                          <div className="mb-2 bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-semibold rounded-lg p-2.5 text-center">
                            PT không làm việc vào ngày này. Vui lòng chọn ngày khác.
                          </div>
                        )}

                        {isLoadingSlots ? (
                          <p className="text-xs text-slate-400 py-2 text-center">
                            Đang tải lịch trống...
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            {slotList.map((slot) =>
                              slot.isAvailable ? (
                                <button
                                  key={slot.time}
                                  type="button"
                                  onClick={() => setRequestTime(slot.time)}
                                  className={`rounded-lg p-2 text-xs font-semibold border flex flex-col items-center justify-center text-center ${
                                    requestTime === slot.time
                                      ? "bg-emerald-600 text-white border-emerald-600"
                                      : "bg-emerald-50 text-emerald-800 border-emerald-300 border-dashed"
                                  }`}
                                >
                                  <span>{slot.time}</span>
                                  <span className="text-[10px] mt-0.5">Ca trống</span>
                                </button>
                              ) : (
                                <div
                                  key={slot.time}
                                  className="rounded-lg p-2 text-xs font-semibold bg-slate-100 text-slate-400 border border-slate-200 flex flex-col items-center justify-center text-center"
                                >
                                  <span>{slot.time}</span>
                                  <span className="text-[10px] mt-0.5">
                                    {getClientSlotReason(slot)}
                                  </span>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bước 3: lý do (không bắt buộc) */}
                      <div>
                        <p className="text-[11px] font-bold text-slate-600 mb-1.5">
                          3. Lý do (không bắt buộc)
                        </p>
                        <input
                          type="text"
                          value={requestReason}
                          onChange={(e) => setRequestReason(e.target.value)}
                          placeholder="Ví dụ: Bận họp đột xuất"
                          className="w-full h-9 rounded-lg border border-gray-300 bg-white text-gray-900 px-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      {/* Lỗi gửi yêu cầu (kể cả 409 ca vừa bị người khác đặt) */}
                      {panelError && (
                        <p className="text-[11px] text-red-600 font-medium text-center">
                          {panelError}
                        </p>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSubmitRequest(session.id)}
                          disabled={isSubmitting}
                          className={`flex-1 h-9 rounded-lg text-xs font-bold text-white flex items-center justify-center text-center ${
                            isSubmitting ? "bg-blue-400" : "bg-blue-600 active:bg-blue-700"
                          }`}
                        >
                          {isSubmitting ? "Đang gửi..." : "Gửi yêu cầu đổi lịch"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestSessionId(null)}
                          className="px-3 h-9 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-semibold flex items-center justify-center text-center"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Page>
  );
}
