import React from "react";
import { REQUEST_STATUS } from "../utils/sessionStatus";
import {
  getCurrentScheduleText,
  getOriginalScheduleText,
  getRequestStatusBadge,
  getRequestedScheduleText,
} from "../utils/reschedule";

// Badge trạng thái yêu cầu đổi lịch dùng chung cho PT và Học viên
export function RequestStatusBadge({ status, size = "sm" }) {
  const badge = getRequestStatusBadge(status);
  return (
    <span
      className={`${badge.className} ${
        size === "md" ? "app-badge--md" : ""
      } shrink-0`}
    >
      {badge.label}
    </span>
  );
}

// Tóm tắt 3 mốc lịch: gốc / đề xuất / hiện tại — luôn hiển thị bằng chữ
export default function RequestScheduleSummary({ request }) {
  if (!request) return null;

  const originalText = getOriginalScheduleText(request);
  const requestedText = getRequestedScheduleText(request);
  const currentText = getCurrentScheduleText(request);
  const isApproved = request.status === REQUEST_STATUS.APPROVED;

  return (
    <div className="mt-2 space-y-1.5 rounded-xl border border-slate-200 bg-white/80 p-2.5">
      <div className="flex items-start justify-between gap-2 text-[11px]">
        <span className="shrink-0 font-semibold text-slate-500">Lịch gốc</span>
        <span className="min-w-0 text-right font-semibold text-slate-700 app-break">
          {originalText || "Không có dữ liệu lịch gốc"}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 text-[11px]">
        <span className="shrink-0 font-semibold text-amber-700">Lịch đề xuất</span>
        <span className="min-w-0 text-right font-bold text-amber-800 app-break">
          {requestedText || "Không có dữ liệu"}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px]">
        <span
          className={`shrink-0 font-semibold ${
            isApproved ? "text-emerald-700" : "text-slate-500"
          }`}
        >
          {isApproved ? "Lịch hiện tại (đã cập nhật)" : "Lịch hiện tại"}
        </span>
        <span
          className={`min-w-0 text-right font-semibold app-break ${
            isApproved ? "text-emerald-800" : "text-slate-700"
          }`}
        >
          {currentText || "Không có dữ liệu"}
        </span>
      </div>
    </div>
  );
}
