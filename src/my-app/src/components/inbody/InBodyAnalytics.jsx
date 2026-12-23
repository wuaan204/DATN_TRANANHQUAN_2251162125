import React, { useEffect, useRef, useState } from "react";
import { formatInstantDateVn } from "../../utils/dateHelper";
import {
  DEFAULT_INBODY_METRIC_KEY,
  DEFAULT_INBODY_RANGE_KEY,
  INBODY_METRICS,
  INBODY_RANGE_OPTIONS,
  buildChartPoints,
  computeMetricSummary,
  filterSeriesByRange,
  formatMetricDelta,
  formatMetricValue,
  getInbodyMetric,
  getMetricSeries,
} from "../../utils/inbodyAnalytics.mjs";

const TONE_CLASSES = {
  blue: {
    dot: "bg-blue-500",
    ring: "ring-blue-500",
    stroke: "#2563eb",
    soft: "text-blue-600",
  },
  emerald: {
    dot: "bg-emerald-500",
    ring: "ring-emerald-500",
    stroke: "#059669",
    soft: "text-emerald-600",
  },
  amber: {
    dot: "bg-amber-500",
    ring: "ring-amber-500",
    stroke: "#d97706",
    soft: "text-amber-600",
  },
  slate: {
    dot: "bg-slate-500",
    ring: "ring-slate-500",
    stroke: "#475569",
    soft: "text-slate-600",
  },
};

function pointKey(point) {
  return `${point.id ?? "point"}-${point.timestamp}`;
}

function formatFullDate(timestamp) {
  if (typeof timestamp !== "number") return "--";
  return formatInstantDateVn(new Date(timestamp)) || "--";
}

function formatAxisDate(timestamp) {
  const full = formatFullDate(timestamp);
  return full === "--" ? full : full.slice(0, 5);
}

function getXAxisPointIndexes(count, maxTicks) {
  if (count <= 0) return [];
  if (count === 1) return [0];
  if (count <= maxTicks) {
    return Array.from({ length: count }, (_, index) => index);
  }
  const indexes = new Set([0, count - 1]);
  for (let i = 1; i < maxTicks - 1; i += 1) {
    indexes.add(Math.round((i * (count - 1)) / (maxTicks - 1)));
  }
  return [...indexes].sort((a, b) => a - b);
}

// ============================================================
// Component phân tích InBody dùng chung cho PT và học viên
// ============================================================
export default function InBodyAnalytics({ records = [], variant = "client" }) {
  const safeRecords = Array.isArray(records) ? records : [];

  // Mặc định chọn cân nặng và khoảng 3 tháng
  const [selectedMetricKey, setSelectedMetricKey] = useState(
    DEFAULT_INBODY_METRIC_KEY
  );
  const [rangeKey, setRangeKey] = useState(DEFAULT_INBODY_RANGE_KEY);
  const [pinnedPointKey, setPinnedPointKey] = useState(null);
  const [hoveredPointKey, setHoveredPointKey] = useState(null);

  // Đo chiều rộng thực tế để SVG và điểm đo co giãn đúng trên mobile/desktop
  const chartWrapRef = useRef(null);
  const [chartWidth, setChartWidth] = useState(360);

  const selectedMetric = getInbodyMetric(selectedMetricKey);
  const selectedTone =
    TONE_CLASSES[selectedMetric.tone] || TONE_CLASSES.slate;

  // Tính series + summary cho cả 4 chỉ số theo khoảng thời gian đang chọn
  const now = new Date();
  const seriesByMetric = {};
  INBODY_METRICS.forEach((metric) => {
    const allSeries = getMetricSeries(safeRecords, metric.key);
    const rangeSeries = filterSeriesByRange(allSeries, rangeKey, now);
    seriesByMetric[metric.key] = {
      allSeries,
      rangeSeries,
      summary: computeMetricSummary(allSeries, rangeSeries),
    };
  });

  const selectedSeries = seriesByMetric[selectedMetric.key];
  const chartHeight = chartWidth < 480 ? 210 : 250;
  const chartData = buildChartPoints(selectedSeries.rangeSeries, {
    width: chartWidth,
    height: chartHeight,
  });
  const chartPoints = chartData.points;

  // Gắn lại observer khi khối biểu đồ xuất hiện (dữ liệu tải xong / đổi bộ lọc)
  useEffect(() => {
    const element = chartWrapRef.current;
    if (!element) return undefined;

    const measure = () => {
      const nextWidth = Math.max(
        260,
        Math.floor(element.clientWidth || element.offsetWidth || 360)
      );
      setChartWidth((previous) =>
        previous === nextWidth ? previous : nextWidth
      );
    };

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [chartPoints.length > 0]);

  const activeKey = hoveredPointKey || pinnedPointKey;
  const activePointIndex = activeKey
    ? chartPoints.findIndex((point) => pointKey(point) === activeKey)
    : -1;
  const activePoint =
    activePointIndex >= 0 ? chartPoints[activePointIndex] : null;
  const activePreviousValue =
    activePointIndex > 0 ? chartPoints[activePointIndex - 1].value : null;
  const activeDelta =
    activePoint && activePreviousValue !== null
      ? activePoint.value - activePreviousValue
      : null;

  const handleSelectMetric = (metricKey) => {
    setSelectedMetricKey(metricKey);
    setPinnedPointKey(null);
    setHoveredPointKey(null);
  };

  const handleSelectRange = (nextRangeKey) => {
    setRangeKey(nextRangeKey);
    setPinnedPointKey(null);
    setHoveredPointKey(null);
  };

  const cardsGridClass =
    variant === "pt" ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2";

  const yTicks = [];
  if (chartPoints.length > 0) {
    for (let i = 0; i < 4; i += 1) {
      const ratio = i / 3;
      yTicks.push({
        value: chartData.yMin + (chartData.yMax - chartData.yMin) * ratio,
        y: chartData.plot.top + (1 - ratio) * chartData.plot.height,
      });
    }
  }

  const xTickIndexes = getXAxisPointIndexes(
    chartPoints.length,
    chartWidth < 420 ? 3 : 4
  );

  const tooltipLeft = activePoint
    ? Math.min(
        Math.max((activePoint.x / chartWidth) * 100, 22),
        78
      )
    : 50;
  const tooltipTop = activePoint
    ? Math.min(
        Math.max((activePoint.y / chartHeight) * 100, 28),
        88
      )
    : 50;

  const latestCardDate = selectedSeries.summary.latest
    ? formatFullDate(selectedSeries.summary.latest.timestamp)
    : "";
  const selectedRangeLabel =
    INBODY_RANGE_OPTIONS.find((option) => option.key === rangeKey)?.label ||
    "3 tháng";

  return (
    <div className="space-y-4">
      {/* 4 thẻ chỉ số tương tác */}
      <div className={`grid gap-2.5 w-full ${cardsGridClass}`}>
        {INBODY_METRICS.map((metric) => {
          const tone = TONE_CLASSES[metric.tone] || TONE_CLASSES.slate;
          const summary = seriesByMetric[metric.key].summary;
          const isSelected = metric.key === selectedMetricKey;
          return (
            <button
              key={metric.key}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectMetric(metric.key)}
              className={`app-stat-tile p-3 min-w-0 w-full transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isSelected
                  ? `ring-2 ${tone.ring}`
                  : "hover:ring-2 hover:ring-slate-200"
              }`}
            >
              <span className="flex items-center justify-center gap-1 min-w-0 max-w-full">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${tone.dot}`}
                />
                <span className="text-[10px] font-semibold uppercase text-slate-500 leading-tight truncate">
                  {metric.label}
                </span>
              </span>
              <span className="mt-1 text-base sm:text-lg font-bold text-slate-900 leading-tight break-words">
                {formatMetricValue(metric, summary.latest?.value)}
              </span>
              <span className="mt-1 text-[10px] font-medium text-slate-500 leading-snug break-words">
                {summary.deltaPrevious === null
                  ? "Chưa đủ dữ liệu"
                  : `So với lần trước: ${formatMetricDelta(
                      metric,
                      summary.deltaPrevious
                    )}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Biểu đồ đường tương tác */}
      <div className="app-card">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <h2 className="app-section-title leading-snug">
              Xu hướng theo thời gian
            </h2>
            <p className="text-[11px] text-slate-500 mt-1">
              {selectedMetric.label} · Đơn vị: {selectedMetric.unit}
            </p>
          </div>
          <span className="shrink-0 app-badge app-badge--neutral">
            {selectedSeries.rangeSeries.length} điểm đo
          </span>
        </div>

        {/* Bộ lọc thời gian */}
        <div
          className="mt-3 flex flex-wrap gap-2"
          role="group"
          aria-label="Khoảng thời gian biểu đồ"
        >
          {INBODY_RANGE_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={rangeKey === option.key}
              onClick={() => handleSelectRange(option.key)}
              className="app-chip"
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* 3 thông tin phía trên biểu đồ */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
          <div className="app-stat-tile p-2.5">
            <span className="text-[10px] font-semibold uppercase text-slate-500 leading-tight">
              Giá trị gần nhất
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 leading-tight mt-0.5">
              {formatMetricValue(
                selectedMetric,
                selectedSeries.summary.latest?.value
              )}
            </span>
            {latestCardDate && (
              <span className="text-[10px] text-slate-400 mt-0.5">
                {latestCardDate}
              </span>
            )}
          </div>

          <div className="app-stat-tile p-2.5">
            <span className="text-[10px] font-semibold uppercase text-slate-500 leading-tight">
              So với lần đo trước
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 leading-tight mt-0.5 break-words">
              {formatMetricDelta(
                selectedMetric,
                selectedSeries.summary.deltaPrevious
              )}
            </span>
          </div>

          <div className="app-stat-tile p-2.5">
            <span className="text-[10px] font-semibold uppercase text-slate-500 leading-tight">
              Trong giai đoạn ({selectedRangeLabel})
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 leading-tight mt-0.5 break-words">
              {formatMetricDelta(
                selectedMetric,
                selectedSeries.summary.deltaRange
              )}
            </span>
          </div>
        </div>

        {/* Vùng biểu đồ / empty state */}
        {safeRecords.length === 0 ? (
          <div className="mt-4 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Chưa có dữ liệu InBody
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Các lần đo sẽ xuất hiện tại đây khi được cập nhật.
            </p>
          </div>
        ) : selectedSeries.allSeries.length === 0 ? (
          <div className="mt-4 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Chưa có dữ liệu cho chỉ số này
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {selectedMetric.label} chưa có giá trị hợp lệ trong các lần đo.
            </p>
          </div>
        ) : selectedSeries.rangeSeries.length === 0 ? (
          <div className="mt-4 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Không có dữ liệu trong khoảng thời gian này
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Hãy chọn khoảng thời gian khác để xem lịch sử đo.
            </p>
          </div>
        ) : (
          <div ref={chartWrapRef} className="relative mt-4 w-full">
            <svg
              width={chartWidth}
              height={chartHeight}
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              role="img"
              aria-label={`Biểu đồ ${selectedMetric.label} theo thời gian`}
              className="block w-full max-w-full overflow-visible select-none"
            >
              {/* Lưới ngang + nhãn trục giá trị */}
              {yTicks.map((tick, index) => (
                <g key={`y-${index}`}>
                  <line
                    x1={chartData.plot.left}
                    y1={tick.y}
                    x2={chartData.plot.left + chartData.plot.width}
                    y2={tick.y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={chartData.plot.left - 7}
                    y={tick.y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {tick.value.toFixed(selectedMetric.decimals)}
                  </text>
                </g>
              ))}

              {/* Đường biểu đồ: nối thẳng các điểm đo thực tế, không làm mượt */}
              {chartPoints.length > 1 && (
                <polyline
                  points={chartPoints
                    .map((point) => `${point.x},${point.y}`)
                    .join(" ")}
                  fill="none"
                  stroke={selectedTone.stroke}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Nhãn trục thời gian */}
              {xTickIndexes.map((pointIndex) => {
                const point = chartPoints[pointIndex];
                const isFirst = pointIndex === 0;
                const isLast = pointIndex === chartPoints.length - 1;
                const anchor =
                  isFirst && !isLast
                    ? "start"
                    : isLast && !isFirst
                      ? "end"
                      : "middle";
                return (
                  <text
                    key={`x-${pointKey(point)}`}
                    x={point.x}
                    y={chartHeight - 8}
                    textAnchor={anchor}
                    fontSize="10"
                    fill="#64748b"
                  >
                    {formatAxisDate(point.timestamp)}
                  </text>
                );
              })}

              {/* Các điểm đo thực tế */}
              {chartPoints.map((point, index) => {
                const key = pointKey(point);
                const isActive = activeKey === key;
                const isLatest = point.isLatest;
                const ariaLabel = `${selectedMetric.label} ngày ${formatFullDate(
                  point.timestamp
                )}: ${formatMetricValue(selectedMetric, point.value)}`;
                return (
                  <g key={key}>
                    {isLatest && (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r="8"
                        fill="none"
                        stroke={selectedTone.stroke}
                        strokeWidth="1.5"
                        opacity="0.35"
                        pointerEvents="none"
                      />
                    )}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={isActive ? 5.5 : isLatest ? 5 : 4}
                      fill={isLatest || isActive ? selectedTone.stroke : "#ffffff"}
                      stroke={selectedTone.stroke}
                      strokeWidth="2"
                      pointerEvents="none"
                    />
                    {/* Vùng chạm lớn hơn để dễ thao tác trên điện thoại */}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r="16"
                      fill="transparent"
                      tabIndex={0}
                      role="button"
                      aria-label={ariaLabel}
                      className="cursor-pointer focus:outline-none"
                      onMouseEnter={() => setHoveredPointKey(key)}
                      onMouseLeave={() =>
                        setHoveredPointKey((current) =>
                          current === key ? null : current
                        )
                      }
                      onFocus={() => setHoveredPointKey(key)}
                      onBlur={() =>
                        setHoveredPointKey((current) =>
                          current === key ? null : current
                        )
                      }
                      onClick={() =>
                        setPinnedPointKey((current) =>
                          current === key ? null : key
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setPinnedPointKey((current) =>
                            current === key ? null : key
                          );
                        }
                      }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Tooltip khi hover / focus / bấm chọn điểm */}
            {activePoint && (
              <div
                className="pointer-events-none absolute z-10 w-max max-w-[220px] rounded-xl border border-slate-200 bg-white px-2.5 py-2 shadow-md text-left"
                style={{
                  left: `${tooltipLeft}%`,
                  top: `${tooltipTop}%`,
                  transform: "translate(-50%, calc(-100% - 10px))",
                }}
                role="status"
              >
                <p className="text-[10px] font-semibold text-slate-500">
                  {formatFullDate(activePoint.timestamp)}
                </p>
                <p className="text-xs font-bold text-slate-900 mt-0.5">
                  {selectedMetric.label}:{" "}
                  {formatMetricValue(selectedMetric, activePoint.value)}
                </p>
                <p
                  className={`text-[10px] mt-0.5 ${
                    activeDelta === null
                      ? "text-slate-500"
                      : selectedTone.soft
                  }`}
                >
                  {activeDelta === null
                    ? "Chưa đủ dữ liệu"
                    : `So với điểm trước: ${formatMetricDelta(
                        selectedMetric,
                        activeDelta
                      )}`}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
