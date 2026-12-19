import React from "react";

// Thẻ tiến độ gói tập dùng chung cho Tổng quan và Hồ sơ học viên
// để 2 màn hình hiển thị cùng cấu trúc, cùng nhãn và cùng định dạng.
export default function PackageSummaryCard({
  packageUsed,
  packageTotal,
  remainingSessions,
  scheduledSessions,
  availableToBook,
  usedPercent,
  status,
}) {
  return (
    <div className="app-card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="app-section-title">Gói tập của tôi</h2>
        <div className="flex shrink-0 items-center gap-2">
          {status && (
            <span className="app-badge app-badge--neutral">{status}</span>
          )}
          <span className="text-xs font-semibold text-slate-600">
            {packageUsed}/{packageTotal} buổi
          </span>
        </div>
      </div>

      {/* Thanh tiến độ: chiều rộng chạy theo % đã dùng */}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Tiến độ gói tập"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={usedPercent}
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-all"
          style={{ width: `${usedPercent}%` }}
        />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="app-stat-tile">
          <span className="app-stat-tile__value">{remainingSessions}</span>
          <span className="app-stat-tile__label">Buổi còn lại</span>
        </div>
        <div className="app-stat-tile">
          <span className="app-stat-tile__value">{scheduledSessions}</span>
          <span className="app-stat-tile__label">Đã đặt chưa kết thúc</span>
        </div>
        <div className="app-stat-tile">
          <span className="app-stat-tile__value text-emerald-700">
            {availableToBook}
          </span>
          <span className="app-stat-tile__label">Có thể đặt thêm</span>
        </div>
        <div className="app-stat-tile">
          <span className="app-stat-tile__value">{usedPercent}%</span>
          <span className="app-stat-tile__label">Đã sử dụng</span>
        </div>
      </div>
    </div>
  );
}
