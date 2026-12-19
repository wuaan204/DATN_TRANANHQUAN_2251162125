import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";
import { formatInstantDateVn } from "../../utils/dateHelper";

// ----- Hàm hỗ trợ -----

// Date/ISO -> "DD/MM/YYYY" theo giờ Việt Nam để hiển thị
function formatMeasuredAt(value) {
  return formatInstantDateVn(value);
}

// Chênh lệch giữa lần đo mới nhất và lần trước đó
function diffValue(latest, previous, key) {
  if (!latest || !previous) return null;
  const value = Number(latest[key]) - Number(previous[key]);
  return Number.isNaN(value) ? null : value;
}

// "Chênh lệch" dạng "+1.2 kg" / "-0.5%" (thống nhất đơn vị toàn app)
function formatDelta(value, unit) {
  if (value === null) return "";
  const rounded = Math.round(value * 10) / 10;
  const numberText = rounded === 0 ? "0" : `${rounded > 0 ? "+" : ""}${rounded}`;
  return unit === "%" ? `${numberText}%` : `${numberText} ${unit}`;
}

// Badge chênh lệch: xanh khi thay đổi có lợi, vàng khi tăng cân / tăng mỡ
function deltaClass(value, lowerIsBetter) {
  if (value === null || value === 0) return "app-badge app-badge--neutral";
  const isGood = lowerIsBetter ? value < 0 : value > 0;
  return isGood ? "app-badge app-badge--success" : "app-badge app-badge--warning";
}

// Định dạng giá trị kèm đơn vị: kg có khoảng cách, % dính liền
function formatMetricValue(value, unit) {
  return unit === "%" ? `${value}%` : unit ? `${value} ${unit}` : value;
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
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >
        {/* Header dính trên */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Tiến độ InBody</h1>
          <p className="app-page-header__subtitle app-break">
            {currentUser ? currentUser.name : "Học viên"} · Chỉ số do PT cập nhật
          </p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Chưa có dữ liệu đo */}
          {!latest && (
            <div className="app-card p-8 text-center">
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
              <div className="app-card">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2 className="app-section-title">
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
                      className="app-stat-tile p-3"
                    >
                      <span className="text-[11px] font-semibold text-slate-500">
                        {metric.label}
                      </span>
                      <span className="mt-0.5 text-lg font-bold text-slate-900 leading-tight">
                        {formatMetricValue(metric.value, metric.unit)}
                      </span>
                      {metric.delta !== null && (
                        <span
                          className={`mt-1 ${
                            deltaClass(metric.delta, metric.lowerIsBetter)
                          }`}
                        >
                          {formatDelta(metric.delta, metric.unit)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {previous && (
                  <p className="text-[11px] text-slate-500 text-center mt-3">
                    So với lần đo trước ({formatMeasuredAt(previous.measuredAt)})
                  </p>
                )}
              </div>

              {/* Lịch sử các lần đo */}
              <div>
                <h2 className="app-section-title mb-2">
                  Lịch sử đo ({records.length})
                </h2>
                <div className="space-y-2.5">
                  {records.map((record) => (
                    <div key={record.id} className="app-card p-3.5">
                      <p className="text-sm font-bold text-slate-900">
                        {formatMeasuredAt(record.measuredAt)}
                      </p>
                      <div className="grid grid-cols-4 gap-1 mt-2 text-center">
                        <div className="min-w-0">
                          <p className="text-[10px] text-slate-500">Cân nặng</p>
                          <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {Number(record.weight).toFixed(1)} kg
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] text-slate-500">Tỷ lệ mỡ</p>
                          <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {Number(record.bodyFat).toFixed(1)}%
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] text-slate-500">Cơ xương</p>
                          <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {Number(record.muscleMass).toFixed(1)} kg
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] text-slate-500">BMI</p>
                          <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                            {Number(record.bmi).toFixed(1)}
                          </p>
                        </div>
                      </div>
                      {record.note && (
                        <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 app-break whitespace-pre-line">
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
