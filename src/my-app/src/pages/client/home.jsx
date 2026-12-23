import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";
import {
  formatSessionDateDisplay,
  formatZaloTimeLabel,
  getSessionDateYmd,
  getSessionTimeEligibility,
} from "../../utils/dateHelper";
import {
  getReminderStatus,
  normalizeSessionStatus,
  REMINDER_STATUS,
  SESSION_STATUS,
} from "../../utils/sessionStatus";
import PackageSummaryCard from "../../components/client/package-summary";

// ----- Hàm hỗ trợ -----

// Badge theo trạng thái buổi tập (chuẩn hóa legacy khi đọc)
function getSessionStatusClass(status) {
  const normalized = normalizeSessionStatus(status);
  if (normalized === SESSION_STATUS.SCHEDULED)
    return "app-badge app-badge--info";
  if (normalized === SESSION_STATUS.COMPLETED)
    return "app-badge app-badge--success";
  if (normalized === SESSION_STATUS.CANCELLED)
    return "app-badge app-badge--danger";
  return "app-badge app-badge--neutral";
}

// ============================================================
// Tab 1 - Tổng quan: lời chào, tiến độ gói, buổi kế tiếp, trạng thái Zalo
// ============================================================
export default function ClientHomePage({ onOpenZaloMessage, onOpenSessions }) {
  const { currentUser, clientPortalProfile, clientPortalSessions } =
    useAppContext();

  // Scroll ref riêng cho trang này
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  const profile = clientPortalProfile;
  // Tên hiển thị: ưu tiên hồ sơ mới nhất từ backend, fallback từ token
  const name = profile ? profile.name : currentUser ? currentUser.name : "Học viên";
  const packageTotal = profile ? Number(profile.packageTotal) || 0 : 0;
  const packageUsed = profile ? Number(profile.packageUsed) || 0 : 0;
  const remainingSessions =
    profile && typeof profile.remainingSessions === "number"
      ? profile.remainingSessions
      : Math.max(packageTotal - packageUsed, 0);
  const scheduledSessions =
    profile && typeof profile.scheduledSessions === "number"
      ? profile.scheduledSessions
      : 0;
  const availableToBook =
    profile && typeof profile.availableToBook === "number"
      ? profile.availableToBook
      : Math.max(0, packageTotal - packageUsed - scheduledSessions);

  // Phần trăm gói đã dùng (giới hạn 0-100 để thanh tiến độ luôn hợp lệ)
  const usedPercent =
    packageTotal > 0
      ? Math.min(100, Math.round((packageUsed / packageTotal) * 100))
      : 0;

  // Buổi tập kế tiếp: chỉ lấy buổi đang lên lịch CHƯA quá giờ kết thúc.
  // Buổi quá giờ chưa xử lý vẫn được giữ trong lịch sử/lịch tập, không tự chuyển Vắng mặt.
  const nextSession =
    [...clientPortalSessions]
      .filter(
        (session) =>
          normalizeSessionStatus(session.status) === SESSION_STATUS.SCHEDULED &&
          !getSessionTimeEligibility(session).isOverdue
      )
      .sort((a, b) => {
        const dateDiff = String(getSessionDateYmd(a) || "").localeCompare(
          String(getSessionDateYmd(b) || "")
        );
        if (dateDiff !== 0) return dateDiff;
        return String(a.time || "").localeCompare(String(b.time || ""));
      })[0] || null;

  const lastZaloMessage = profile ? profile.lastZaloMessage : "";
  const isWaitingForPt = Boolean(profile && profile.hasUnreadZalo);

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >
        {/* Header chào học viên */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Tổng quan</h1>
          <p className="app-page-header__subtitle app-break">Xin chào, {name}</p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thẻ tiến độ gói tập dùng chung với tab Hồ sơ */}
          <PackageSummaryCard
            packageUsed={packageUsed}
            packageTotal={packageTotal}
            remainingSessions={remainingSessions}
            scheduledSessions={scheduledSessions}
            availableToBook={availableToBook}
            usedPercent={usedPercent}
            status={profile && profile.status}
          />

          {/* Thẻ buổi tập kế tiếp: bấm toàn bộ thẻ để mở tab Lịch tập */}
          <button
            type="button"
            onClick={onOpenSessions}
            aria-label="Mở lịch tập"
            className="app-card w-full text-left transition-colors hover:border-blue-200 active:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="app-section-title">
                Buổi tập kế tiếp
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 shrink-0">
                Xem lịch tập
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3.5 h-3.5"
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
            </div>

            {nextSession ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-slate-900">
                      {nextSession.time}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 app-break">
                      {formatSessionDateDisplay(nextSession)} · {nextSession.workoutType}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={getSessionStatusClass(nextSession.status)}>
                      {normalizeSessionStatus(nextSession.status)}
                    </span>
                    <span
                      className={`app-badge ${
                        getReminderStatus(nextSession) === REMINDER_STATUS.REMINDED
                          ? "app-badge--success"
                          : "app-badge--warning"
                      }`}
                    >
                      {getReminderStatus(nextSession)}
                    </span>
                  </div>
                </div>
                {nextSession.note && (
                  <p className="text-xs text-slate-600 mt-2 app-break whitespace-pre-line">
                    {nextSession.note}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-2">
                Chưa có buổi tập nào sắp tới. PT sẽ xếp lịch cho bạn.
              </p>
            )}
          </button>

          {/* Thẻ trạng thái tin nhắn Zalo OA gần nhất */}
          <div className="app-card">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="app-section-title">
                Tin nhắn Zalo OA
              </h2>
              {lastZaloMessage && (
                <span
                  className={`shrink-0 app-badge ${
                    isWaitingForPt
                      ? "app-badge--warning"
                      : "app-badge--success"
                  }`}
                >
                  {isWaitingForPt ? "Đang chờ PT tiếp nhận" : "PT đã tiếp nhận"}
                </span>
              )}
            </div>

            {lastZaloMessage ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="text-xs text-slate-800 app-break whitespace-pre-line">
                  {lastZaloMessage}
                </p>
                {profile && profile.lastZaloTime && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    {formatZaloTimeLabel(profile.lastZaloTime)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-2">
                Bạn chưa gửi tin nhắn nào tới PT.
              </p>
            )}

            {/* Nút mở panel nhắn tin Zalo OA giả lập */}
            <button
              type="button"
              onClick={onOpenZaloMessage}
              className="app-btn app-btn--soft app-btn--sm app-btn--block mt-3"
            >
              Nhắn tin cho PT
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}
