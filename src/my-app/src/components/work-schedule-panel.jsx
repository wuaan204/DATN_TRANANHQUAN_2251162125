import React, { useEffect, useState } from "react";
import { STANDARD_TIME_SLOTS, useAppContext } from "../context/AppContext";
import {
  extractYmd,
  formatDateToDDMMYYYY,
  getVietnamTodayYmd,
  parseYMDToLocalDate,
  resolveDisplayDayInfo,
} from "../utils/dateHelper";

// ============================================================
// Tab "Lịch làm việc": cấu hình 7 ngày + chặn ngày / giờ đột xuất
// Chỉ dùng native HTML + Tailwind, không dùng Switch/Modal/Select của zmp-ui.
// ============================================================
export default function WorkSchedulePanel() {
  const {
    workSchedules,
    blockedSlots,
    saveWorkSchedules,
    addBlockedSlot,
    removeBlockedSlot,
  } = useAppContext();

  // Bản nháp 7 ngày để PT sửa trước khi bấm Lưu
  const [draftSchedules, setDraftSchedules] = useState([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");

  // Form chặn ngày / khung giờ đột xuất (ngày mặc định theo giờ Việt Nam)
  const [blockDate, setBlockDate] = useState(getVietnamTodayYmd());
  const [blockTime, setBlockTime] = useState("ALL");
  const [blockReason, setBlockReason] = useState("");
  const [isBlocking, setIsBlocking] = useState(false);
  const [blockError, setBlockError] = useState("");
  const [removingId, setRemovingId] = useState(null);

  // Đồng bộ bản nháp khi Context vừa tải xong.
  // Nếu đang có thay đổi chưa lưu thì không ghi đè để tránh mất dữ liệu.
  useEffect(() => {
    if (isDirty) return;
    setDraftSchedules(
      workSchedules.map((item) => ({
        ...item,
        activeSlots: Array.isArray(item.activeSlots)
          ? [...item.activeSlots]
          : [],
      }))
    );
  }, [workSchedules, isDirty]);

  // Sắp xếp T2 -> T7 -> CN
  const orderedDraftSchedules = [...draftSchedules].sort((a, b) => {
    const aOrder = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
    const bOrder = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
    return aOrder - bOrder;
  });

  // Đánh dấu có thay đổi chưa lưu
  const markDirty = () => {
    setIsDirty(true);
    setSaveError("");
    setSaveNotice("");
  };

  // Bật / tắt cả ngày làm việc
  const handleToggleDay = (dayOfWeek) => {
    setDraftSchedules((previous) =>
      previous.map((item) =>
        item.dayOfWeek === dayOfWeek
          ? { ...item, isWorking: !item.isWorking }
          : item
      )
    );
    markDirty();
  };

  // Bật / tắt một khung giờ trong ngày
  const handleToggleSlot = (dayOfWeek, time) => {
    setDraftSchedules((previous) =>
      previous.map((item) => {
        if (item.dayOfWeek !== dayOfWeek) return item;
        const isActive = item.activeSlots.includes(time);
        return {
          ...item,
          activeSlots: isActive
            ? item.activeSlots.filter((slot) => slot !== time)
            : [...item.activeSlots, time],
        };
      })
    );
    markDirty();
  };

  // Preset nhanh: T2 - T6 mở đủ 7 ca, T7 và CN nghỉ
  const handleApplyWeekdayPreset = () => {
    setDraftSchedules((previous) =>
      previous.map((item) => {
        const isWeekday = item.dayOfWeek >= 1 && item.dayOfWeek <= 5;
        return {
          ...item,
          isWorking: isWeekday,
          activeSlots: isWeekday ? [...STANDARD_TIME_SLOTS] : [],
        };
      })
    );
    markDirty();
  };

  // Sao chép ca của 1 ngày sang mọi ngày đang làm việc khác
  const handleCopySlots = (dayOfWeek) => {
    const source = draftSchedules.find(
      (item) => item.dayOfWeek === dayOfWeek
    );
    if (!source) return;

    setDraftSchedules((previous) =>
      previous.map((item) =>
        item.dayOfWeek !== dayOfWeek && item.isWorking
          ? { ...item, activeSlots: [...source.activeSlots] }
          : item
      )
    );
    markDirty();
  };

  // Lưu cả 7 ngày bằng PUT /api/work-schedule
  const handleSave = async () => {
    try {
      setIsSaving(true);
      setSaveError("");
      setSaveNotice("");
      await saveWorkSchedules(
        draftSchedules.map((item) => ({
          dayOfWeek: item.dayOfWeek,
          isWorking: item.isWorking,
          activeSlots: item.activeSlots,
        }))
      );
      setIsDirty(false);
      setSaveNotice("Đã lưu giờ làm việc. Lịch của học viên đã được đồng bộ.");
    } catch (error) {
      setSaveError(error.message || "Không lưu được giờ làm việc.");
    } finally {
      setIsSaving(false);
    }
  };

  // Thêm ngày nghỉ / chặn giờ đột xuất
  const handleAddBlockedSlot = async (event) => {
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

    try {
      setIsBlocking(true);
      setBlockError("");
      setSaveNotice("");
      await addBlockedSlot({
        dateLabel: formatDateToDDMMYYYY(pickedDate),
        time: blockTime,
        reason: blockReason.trim(),
      });
      setBlockReason("");
      setSaveNotice("Đã thêm ngày nghỉ / chặn giờ.");
    } catch (error) {
      setBlockError(error.message || "Không thêm được lịch chặn.");
    } finally {
      setIsBlocking(false);
    }
  };

  // Xóa một ngày / khung giờ đã chặn để mở lại
  const handleRemoveBlockedSlot = async (id) => {
    try {
      setRemovingId(id);
      setSaveError("");
      setSaveNotice("");
      await removeBlockedSlot(id);
      setSaveNotice("Đã mở lại ngày / khung giờ.");
    } catch (error) {
      setSaveError(error.message || "Không mở lại được lịch chặn.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Tiêu đề + preset nhanh */}
      <div className="app-card space-y-3">
        <div>
          <h2 className="app-section-title">Giờ làm việc</h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Thiết lập ngày và các khung giờ nhận lịch trong tuần. Mọi thay đổi
            sẽ đồng bộ trực tiếp sang màn hình đặt/đổi lịch của học viên.
          </p>
        </div>
        <button
          type="button"
          onClick={handleApplyWeekdayPreset}
          className="app-btn app-btn--soft app-btn--sm w-full sm:w-auto"
        >
          Mở T2 - T6 (Tất cả 7 ca)
        </button>
      </div>

      {/* Danh sách 7 ngày */}
      {orderedDraftSchedules.length === 0 ? (
        <div className="app-card p-6 text-center text-sm text-slate-500">
          Đang tải giờ làm việc...
        </div>
      ) : (
        <div className="space-y-3">
          {orderedDraftSchedules.map((day) => (
            <div key={day.dayOfWeek} className="app-card p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 w-10 h-10 rounded-xl text-sm font-bold flex items-center justify-center text-center ${
                      day.isWorking
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-500 border border-slate-200"
                    }`}
                  >
                    {day.dayLabel}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800">
                      {day.dayLabel}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {day.isWorking
                        ? `${day.activeSlots.length}/7 khung giờ đang mở`
                        : "Không làm việc (Nghỉ)"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={day.isWorking}
                  onClick={() => handleToggleDay(day.dayOfWeek)}
                  className={`app-btn app-btn--sm shrink-0 ${
                    day.isWorking
                      ? "app-btn--success-soft"
                      : "app-btn--secondary"
                  }`}
                >
                  {day.isWorking ? "Đang làm việc" : "Đang nghỉ"}
                </button>
              </div>

              {day.isWorking && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {STANDARD_TIME_SLOTS.map((time) => {
                      const isActive = day.activeSlots.includes(time);
                      return (
                        <button
                          key={time}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() =>
                            handleToggleSlot(day.dayOfWeek, time)
                          }
                          className="app-chip w-full px-2 text-xs"
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopySlots(day.dayOfWeek)}
                    className="app-btn app-btn--ghost app-btn--xs w-full"
                  >
                    Sao chép sang tất cả ngày làm việc
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Ngày nghỉ và giờ chặn đột xuất */}
      <div className="app-card space-y-3">
        <div>
          <h3 className="app-section-title">
            Ngày nghỉ và giờ chặn đột xuất
          </h3>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Chặn cả ngày hoặc một khung giờ cụ thể. Học viên sẽ thấy các ca này
            là không khả dụng.
          </p>
        </div>

        <form onSubmit={handleAddBlockedSlot} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="blocked-slot-date" className="app-label">
                Ngày
              </label>
              <input
                id="blocked-slot-date"
                type="date"
                value={blockDate}
                onChange={(event) => setBlockDate(event.target.value)}
                required
                className="app-input"
              />
            </div>
            <div>
              <label htmlFor="blocked-slot-time" className="app-label">
                Thời gian
              </label>
              <select
                id="blocked-slot-time"
                value={blockTime}
                onChange={(event) => setBlockTime(event.target.value)}
                className="app-select"
              >
                <option value="ALL">Cả ngày (Nghỉ)</option>
                {STANDARD_TIME_SLOTS.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="blocked-slot-reason" className="app-label">
                Lý do
              </label>
              <input
                id="blocked-slot-reason"
                type="text"
                value={blockReason}
                onChange={(event) => setBlockReason(event.target.value)}
                placeholder="PT bận / Nghỉ"
                className="app-input"
              />
            </div>
          </div>

          {blockError && (
            <p className="app-alert app-alert--danger py-2">{blockError}</p>
          )}

          <button
            type="submit"
            disabled={isBlocking}
            className="app-btn app-btn--warning-soft app-btn--block"
          >
            {isBlocking ? "Đang thêm..." : "+ Thêm ngày nghỉ / chặn giờ"}
          </button>
        </form>

        {blockedSlots.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-2">
            Chưa có ngày nghỉ / giờ chặn đột xuất.
          </p>
        ) : (
          <div className="space-y-2">
            {blockedSlots.map((slot) => (
              <div
                key={slot.id}
                className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-800 app-break">
                    {resolveDisplayDayInfo(
                      extractYmd(slot.blockedDate) || slot.normalizedDate
                    )}
                  </p>
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    {slot.time === "ALL" ? "Cả ngày" : slot.time}
                  </p>
                  {slot.reason && (
                    <p className="text-[11px] text-slate-600 mt-0.5 app-break">
                      Lý do: {slot.reason}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={removingId === slot.id}
                  onClick={() => handleRemoveBlockedSlot(slot.id)}
                  className="app-btn app-btn--danger-soft app-btn--sm shrink-0"
                >
                  {removingId === slot.id ? "Đang xóa..." : "Xóa"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Thanh lưu thay đổi */}
      <div className="app-card p-3 space-y-2 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-xs font-bold ${
              isDirty ? "text-amber-700" : "text-emerald-700"
            }`}
          >
            {isDirty ? "Có thay đổi chưa lưu" : "Đã lưu"}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || draftSchedules.length !== 7}
            className="app-btn app-btn--primary app-btn--sm"
          >
            {isSaving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
        {saveError && (
          <p className="app-alert app-alert--danger py-2">{saveError}</p>
        )}
        {saveNotice && (
          <p className="app-alert app-alert--success py-2">{saveNotice}</p>
        )}
      </div>
    </div>
  );
}
