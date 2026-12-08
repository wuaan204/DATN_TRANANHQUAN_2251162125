import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";

// ----- Hàm hỗ trợ -----

// Xếp hạng nhãn ngày để tìm buổi tập gần nhất
function dateRank(dateLabel) {
  if (dateLabel === "Hôm nay") return 0;
  if (dateLabel === "Ngày mai") return 1;

  const parts = String(dateLabel || "").split("/");
  if (parts.length === 3) {
    return (
      Number(parts[2]) * 10000 + Number(parts[1]) * 100 + Number(parts[0])
    );
  }
  return 99999999;
}

// Màu badge theo trạng thái buổi tập
function getSessionStatusClass(status) {
  if (status === "Cần nhắc lịch")
    return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "Sắp tới")
    return "bg-blue-50 text-blue-700 border-blue-200";
  return "bg-slate-50 text-slate-600 border-slate-200";
}

// ============================================================
// Tab 1 - Tổng quan: lời chào, tiến độ gói, buổi kế tiếp, trạng thái Zalo
// ============================================================
export default function ClientHomePage({ onOpenZaloMessage }) {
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

  // Phần trăm gói đã dùng (giới hạn 0-100 để thanh tiến độ luôn hợp lệ)
  const usedPercent =
    packageTotal > 0
      ? Math.min(100, Math.round((packageUsed / packageTotal) * 100))
      : 0;

  // Buổi tập kế tiếp: chỉ lấy buổi chưa hoàn thành, gần nhất lên đầu
  const nextSession =
    [...clientPortalSessions]
      .filter(
        (session) =>
          session.status === "Sắp tới" || session.status === "Cần nhắc lịch"
      )
      .sort((a, b) => {
        const rankDiff = dateRank(a.dateLabel) - dateRank(b.dateLabel);
        if (rankDiff !== 0) return rankDiff;
        return String(a.time || "").localeCompare(String(b.time || ""));
      })[0] || null;

  const lastZaloMessage = profile ? profile.lastZaloMessage : "";
  const isWaitingForPt = Boolean(profile && profile.hasUnreadZalo);

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-24 md:pb-6 bg-slate-100"
      >
        {/* Header chào học viên */}
        <div
          className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full px-4 md:px-8 pb-3"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
        >
          <h1 className="text-xl font-bold text-gray-900">Tổng quan</h1>
          <p className="text-sm text-gray-500">Xin chào, {name}</p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thẻ tiến độ gói tập */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-bold text-slate-800">Gói tập của tôi</h2>
              <span className="text-xs font-semibold text-slate-600">
                {packageUsed}/{packageTotal} buổi
              </span>
            </div>

            {/* Thanh tiến độ: chiều rộng chạy theo % đã dùng */}
            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${usedPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-bold text-slate-900">
                  {remainingSessions}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Buổi còn lại
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-bold text-slate-900">
                  {usedPercent}%
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Đã sử dụng
                </span>
              </div>
            </div>
          </div>

          {/* Thẻ buổi tập kế tiếp */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <h2 className="text-sm font-bold text-slate-800 mb-2">
              Buổi tập kế tiếp
            </h2>

            {nextSession ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      {nextSession.time}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {nextSession.dateLabel} · {nextSession.workoutType}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2.5 py-1 rounded-full border text-[10px] font-bold ${getSessionStatusClass(
                      nextSession.status
                    )}`}
                  >
                    {nextSession.status}
                  </span>
                </div>
                {nextSession.note && (
                  <p className="text-[11px] text-slate-600 mt-2">
                    {nextSession.note}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-2">
                Chưa có buổi tập nào sắp tới. PT sẽ xếp lịch cho bạn.
              </p>
            )}
          </div>

          {/* Thẻ trạng thái tin nhắn Zalo OA gần nhất */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-bold text-slate-800">
                Tin nhắn Zalo OA
              </h2>
              {lastZaloMessage && (
                <span
                  className={`shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                    isWaitingForPt
                      ? "bg-amber-50 text-amber-700 border-amber-200"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  }`}
                >
                  {isWaitingForPt ? "Đang chờ PT tiếp nhận" : "PT đã tiếp nhận"}
                </span>
              )}
            </div>

            {lastZaloMessage ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <p className="text-xs text-slate-800 break-words">
                  {lastZaloMessage}
                </p>
                {profile && profile.lastZaloTime && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    {profile.lastZaloTime}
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
              className="mt-3 w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center text-center"
            >
              Nhắn tin cho PT
            </button>
          </div>
        </div>
      </div>
    </Page>
  );
}
