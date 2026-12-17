import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";

// Màu badge theo trạng thái học viên
function getClientStatusClass(status) {
  if (status === "Tạm nghỉ") return "bg-amber-50 text-amber-700 border-amber-200";
  if (status === "Hết hạn") return "bg-red-50 text-red-700 border-red-200";
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

// Lấy chữ cái đầu của họ tên để làm avatar
function getInitials(name) {
  const words = String(name || "").trim().split(/\s+/);
  if (words.length === 0 || !words[0]) return "HV";
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : "";
  return (first + last).toUpperCase();
}

// ============================================================
// Tab 3 - Hồ sơ & Gói tập: thông tin cá nhân, tiến độ gói, Zalo, đăng xuất
// ============================================================
export default function ClientProfilePage({ onOpenZaloMessage }) {
  const { currentUser, clientPortalProfile, logout } = useAppContext();
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  const profile = clientPortalProfile;
  // Thông tin hiển thị: ưu tiên hồ sơ mới nhất từ backend, fallback từ token
  const name = profile ? profile.name : currentUser ? currentUser.name : "Học viên";
  const phone = profile ? profile.phone : currentUser ? currentUser.phone : "";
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

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll h-full w-full overflow-y-auto overflow-x-hidden pb-24 md:pb-6 bg-slate-100"
      >
        {/* Header dính trên */}
        <div
          className="sticky top-0 z-30 bg-white border-b border-slate-200 w-full px-4 md:px-8 pb-3"
          style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 36px)" }}
        >
          <h1 className="text-xl font-bold text-gray-900">Hồ sơ &amp; Gói tập</h1>
          <p className="text-sm text-gray-500">Thông tin tài khoản học viên</p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thông tin cá nhân */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                {getInitials(name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-slate-900 truncate">
                  {name}
                </p>
                <p className="text-xs text-slate-500">{phone}</p>
              </div>
              {profile && (
                <span
                  className={`shrink-0 inline-flex items-center justify-center text-center whitespace-nowrap px-2.5 py-1 rounded-full border text-[10px] font-bold ${getClientStatusClass(
                    profile.status
                  )}`}
                >
                  {profile.status}
                </span>
              )}
            </div>

            {profile && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">Mục tiêu tập</span>
                  <span className="text-xs font-semibold text-slate-800 text-right">
                    {profile.goal || "Chưa cập nhật"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">Số điện thoại</span>
                  <span className="text-xs font-semibold text-slate-800">
                    {profile.phone}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Tiến độ gói tập */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-sm font-bold text-slate-800">Gói tập</h2>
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
                  {scheduledSessions}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Đã đặt chưa kết thúc
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-bold text-emerald-700">
                  {availableToBook}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Có thể đặt thêm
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

          {/* Nút mở panel nhắn tin Zalo OA giả lập (thay link Zalo hard-code cũ) */}
          <button
            type="button"
            onClick={onOpenZaloMessage}
            className="w-full h-11 rounded-xl bg-blue-600 active:bg-blue-700 text-white text-sm font-bold flex items-center justify-center text-center"
          >
            Nhắn tin cho PT (Zalo OA)
          </button>

          {/* Đăng xuất: xóa token + toàn bộ state trong bộ nhớ */}
          <button
            type="button"
            onClick={logout}
            className="w-full h-11 rounded-xl bg-white border border-red-200 text-red-600 text-sm font-bold flex items-center justify-center text-center"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    </Page>
  );
}
