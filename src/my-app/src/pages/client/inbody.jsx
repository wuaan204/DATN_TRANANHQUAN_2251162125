import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";

// ----- Hàm hỗ trợ -----

// Date/ISO -> "DD/MM/YYYY" để hiển thị
function formatMeasuredAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
}

// Chênh lệch giữa lần đo mới nhất và lần trước đó
function diffValue(latest, previous, key) {
  if (!latest || !previous) return null;
  const value = Number(latest[key]) - Number(previous[key]);
  return Number.isNaN(value) ? null : value;
}

// "Chênh lệch" dạng "+1.2 kg" / "-0.5 %"
function formatDelta(value, unit) {
  if (value === null) return "";
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return `0 ${unit}`;
  return `${rounded > 0 ? "+" : ""}${rounded} ${unit}`;
}

// Màu badge: xanh khi thay đổi có lợi, vàng khi tăng cân / tăng mỡ
function deltaClass(value, lowerIsBetter) {
  if (value === null || value === 0)
    return "bg-slate-100 text-slate-600 border-slate-200";
  const isGood = lowerIsBetter ? value < 0 : value > 0;
  return isGood
    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : "bg-amber-50 text-amber-700 border-amber-200";
}

// ============================================================
// Tab 2 - Tiến độ InBody: CHỈ ĐỌC dữ liệu của chính học viên
// ============================================================
export default function ClientInbodyPage() {
  const { clientPortalInBody, currentUser } = useAppContext();
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  // Sắp xếp lần đo mới nhất trước
  const records = [...clientPortalInBody].sort(
    (a, b) => new Date(b.measuredAt) - new Date(a.measuredAt)
  );

  const latest = records[0] || null;
  const previous = records[1] || null;

  // 4 chỉ số lõi + badge chênh lệch so với lần đo trước
  const metrics = latest
    ? [
        {
          label: "Cân nặng",
          value: Number(latest.weight).toFixed(1),
          unit: "kg",
          delta: diffValue(latest, previous, "weight"),
          lowerIsBetter: true,
        },
        {
          label: "Tỷ lệ mỡ",
          value: Number(latest.bodyFat).toFixed(1),
          unit: "%",
          delta: diffValue(latest, previous, "bodyFat"),
          lowerIsBetter: true,
        },
        {
          label: "Khối lượng cơ",
          value: Number(latest.muscleMass).toFixed(1),
          unit: "kg",
          delta: diffValue(latest, previous, "muscleMass"),
          lowerIsBetter: false,
        },
        {
          label: "BMI",
          value: Number(latest.bmi).toFixed(1),
          unit: "",
          delta: diffValue(latest, previous, "bmi"),
          lowerIsBetter: true,
        },
      ]
    : [];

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
          <h1 className="text-xl font-bold text-gray-900">Tiến độ InBody</h1>
          <p className="text-sm text-gray-500">
            {currentUser ? currentUser.name : "Học viên"} · Chỉ số do PT cập nhật
          </p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Chưa có dữ liệu đo */}
          {!latest && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Chưa có dữ liệu InBody
              </p>
              <p className="text-xs text-slate-500 mt-1">
                PT sẽ cập nhật chỉ số sau buổi đo đầu tiên của bạn.
              </p>
            </div>
          )}

          {/* 4 chỉ số của lần đo mới nhất */}
          {latest && (
            <>
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="text-sm font-bold text-slate-800">
                    Lần đo mới nhất
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    {formatMeasuredAt(latest.measuredAt)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {metrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center text-center"
                    >
                      <span className="text-[11px] font-semibold text-slate-500">
                        {metric.label}
                      </span>
                      <span className="text-lg font-bold text-slate-900 leading-tight">
                        {metric.value}
                        <span className="text-xs font-semibold text-slate-500 ml-0.5">
                          {metric.unit}
                        </span>
                      </span>
                      {metric.delta !== null && (
                        <span
                          className={`mt-1 inline-flex items-center justify-center text-center whitespace-nowrap px-2 py-0.5 rounded-full border text-[10px] font-bold ${deltaClass(
                            metric.delta,
                            metric.lowerIsBetter
                          )}`}
                        >
                          {formatDelta(metric.delta, metric.unit)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {previous && (
                  <p className="text-[10px] text-slate-400 text-center mt-3">
                    So với lần đo trước ({formatMeasuredAt(previous.measuredAt)})
                  </p>
                )}
              </div>

              {/* Lịch sử các lần đo */}
              <div>
                <h2 className="text-sm font-bold text-slate-800 mb-2">
                  Lịch sử đo ({records.length})
                </h2>
                <div className="space-y-2">
                  {records.map((record) => (
                    <div
                      key={record.id}
                      className="bg-white rounded-xl border border-slate-200 shadow-sm p-3"
                    >
                      <p className="text-xs font-bold text-slate-800">
                        {formatMeasuredAt(record.measuredAt)}
                      </p>
                      <div className="grid grid-cols-4 gap-1 mt-2 text-center">
                        <div>
                          <p className="text-[10px] text-slate-500">Cân nặng</p>
                          <p className="text-xs font-semibold text-slate-800">
                            {Number(record.weight).toFixed(1)} kg
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500">Tỷ lệ mỡ</p>
                          <p className="text-xs font-semibold text-slate-800">
                            {Number(record.bodyFat).toFixed(1)}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500">Cơ</p>
                          <p className="text-xs font-semibold text-slate-800">
                            {Number(record.muscleMass).toFixed(1)} kg
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500">BMI</p>
                          <p className="text-xs font-semibold text-slate-800">
                            {Number(record.bmi).toFixed(1)}
                          </p>
                        </div>
                      </div>
                      {record.note && (
                        <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5">
                          {record.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
