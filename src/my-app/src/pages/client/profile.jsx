import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";
import PackageSummaryCard from "../../components/client/package-summary";

// Badge theo trạng thái học viên
function getClientStatusClass(status) {
  if (status === "Tạm nghỉ") return "app-badge app-badge--warning";
  if (status === "Hết hạn") return "app-badge app-badge--danger";
  if (status === "Đang tập") return "app-badge app-badge--success";
  return "app-badge app-badge--neutral";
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
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >
        {/* Header dính trên */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Hồ sơ &amp; Gói tập</h1>
          <p className="app-page-header__subtitle">Thông tin tài khoản học viên</p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Thông tin cá nhân */}
          <div className="app-card">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                {getInitials(name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold text-slate-900 line-clamp-2 app-break">
                  {name}
                </p>
                <p className="text-xs text-slate-500 app-break">{phone}</p>
              </div>
              {profile && (
                <span className={`shrink-0 ${getClientStatusClass(profile.status)}`}>
                  {profile.status}
                </span>
              )}
            </div>

            {profile && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-xs text-slate-500">Mục tiêu tập</span>
                  <span className="min-w-0 text-right text-xs font-semibold text-slate-800 app-break">
                    {profile.goal || "Chưa cập nhật"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-xs text-slate-500">Số điện thoại</span>
                  <span className="min-w-0 text-right text-xs font-semibold text-slate-800">
                    {profile.phone}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Tiến độ gói tập dùng chung với tab Tổng quan */}
          <PackageSummaryCard
            packageUsed={packageUsed}
            packageTotal={packageTotal}
            remainingSessions={remainingSessions}
            scheduledSessions={scheduledSessions}
            availableToBook={availableToBook}
            usedPercent={usedPercent}
          />

          {/* Nút mở panel nhắn tin Zalo OA giả lập (thay link Zalo hard-code cũ) */}
          <button
            type="button"
            onClick={onOpenZaloMessage}
            className="app-btn app-btn--primary app-btn--block"
          >
            Nhắn tin cho PT (Zalo OA)
          </button>

          {/* Đăng xuất: xóa token + toàn bộ state trong bộ nhớ */}
          <button
            type="button"
            onClick={logout}
            className="app-btn app-btn--danger-soft app-btn--block"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    </Page>
  );
}
