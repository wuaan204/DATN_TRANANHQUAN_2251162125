import React from "react";
import {
  formatDateLabelToInputValue,
  getNext7DaysCalendar,
} from "../utils/dateHelper";

// Dải 7 ngày thật tiếp theo (Hôm nay -> +6 ngày) dùng chung cho
// form thêm buổi, bảng ca trống, đổi lịch PT và học viên.
export function RealDayStrip({ selectedDateLabel, onSelect }) {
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
            className={`flex min-h-[48px] w-[76px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isSelected
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            <span className="text-[11px] font-bold leading-tight">
              {day.shortTitle}
            </span>
            <span
              className={`mt-0.5 text-[10px] ${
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
export function OtherDatePicker({ selectedDateLabel, onChange }) {
  return (
    <label className="inline-flex min-h-[40px] max-w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 whitespace-nowrap">
      <span className="shrink-0">Chọn ngày khác</span>
      <input
        type="date"
        value={formatDateLabelToInputValue(selectedDateLabel)}
        onChange={onChange}
        aria-label="Chọn ngày khác"
        className="min-w-0 max-w-[132px] rounded bg-white text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      />
    </label>
  );
}
