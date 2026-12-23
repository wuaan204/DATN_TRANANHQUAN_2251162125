// ============================================================
// Phân tích dữ liệu InBody dùng chung cho PT và học viên.
// - Không tạo điểm đo / ngày đo giả.
// - Giữ nguyên giá trị 0 hợp lệ, còn thiếu/không hợp lệ -> null.
// - Không đánh giá tăng/giảm là tốt/xấu.
// ============================================================

export const INBODY_METRICS = [
  {
    key: "weight",
    label: "Cân nặng",
    shortLabel: "Cân nặng",
    unit: "kg",
    deltaUnit: "kg",
    decimals: 1,
    tone: "blue",
  },
  {
    key: "muscleMass",
    label: "Khối lượng cơ",
    shortLabel: "Cơ xương",
    unit: "kg",
    deltaUnit: "kg",
    decimals: 1,
    tone: "emerald",
  },
  {
    key: "bodyFat",
    label: "Tỷ lệ mỡ",
    shortLabel: "Tỷ lệ mỡ",
    unit: "%",
    deltaUnit: "điểm %",
    decimals: 1,
    tone: "amber",
  },
  {
    key: "bmi",
    label: "BMI",
    shortLabel: "BMI",
    unit: "kg/m²",
    deltaUnit: "kg/m²",
    decimals: 1,
    tone: "slate",
  },
];

export const DEFAULT_INBODY_METRIC_KEY = "weight";

export const INBODY_RANGE_OPTIONS = [
  { key: "1m", label: "1 tháng", months: 1 },
  { key: "3m", label: "3 tháng", months: 3 },
  { key: "6m", label: "6 tháng", months: 6 },
  { key: "all", label: "Tất cả", months: null },
];

export const DEFAULT_INBODY_RANGE_KEY = "3m";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getInbodyMetric(metricKey) {
  return (
    INBODY_METRICS.find((metric) => metric.key === metricKey) ||
    INBODY_METRICS[0]
  );
}

export function parseMetricNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function pickMetricValue(record, primaryKey, fallbackKey) {
  const primary = parseMetricNumber(record[primaryKey]);
  if (primary !== null) return primary;
  if (fallbackKey) return parseMetricNumber(record[fallbackKey]);
  return null;
}

function parseMeasuredAtTimestamp(value) {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

// Chuẩn hóa 1 bản ghi từ API PT (smm/pbf) hoặc client portal
// (muscleMass/bodyFat) về cùng một shape.
export function normalizeInbodyRecord(record) {
  if (!record || typeof record !== "object") return null;
  const timestamp = parseMeasuredAtTimestamp(record.measuredAt);
  return {
    id: record.id ?? null,
    measuredAt: record.measuredAt ?? null,
    timestamp,
    weight: pickMetricValue(record, "weight"),
    muscleMass: pickMetricValue(record, "muscleMass", "smm"),
    bodyFat: pickMetricValue(record, "bodyFat", "pbf"),
    bmi: pickMetricValue(record, "bmi"),
    note: typeof record.note === "string" ? record.note : "",
  };
}

function compareRecordOrder(a, b) {
  if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
  const idA = Number(a.id);
  const idB = Number(b.id);
  if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
    return idA - idB;
  }
  return String(a.id ?? "").localeCompare(String(b.id ?? ""));
}

// Lấy danh sách điểm hợp lệ của 1 chỉ số, sắp xếp theo thời điểm đo thực tế.
export function getMetricSeries(records, metricKey) {
  const metric = getInbodyMetric(metricKey);
  if (!Array.isArray(records)) return [];
  return records
    .map(normalizeInbodyRecord)
    .filter(
      (record) =>
        record &&
        record.timestamp !== null &&
        record[metric.key] !== null
    )
    .map((record) => ({
      id: record.id,
      measuredAt: record.measuredAt,
      timestamp: record.timestamp,
      value: record[metric.key],
      note: record.note,
    }))
    .sort(compareRecordOrder);
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function getVietnamTodayYmd(nowDate = new Date()) {
  const shifted = new Date(nowDate.getTime() + VIETNAM_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${pad2(
    shifted.getUTCMonth() + 1
  )}-${pad2(shifted.getUTCDate())}`;
}

// Lùi theo tháng lịch (xử lý cuối tháng: 31/03 lùi 1 tháng -> 28/02).
export function subtractCalendarMonthsYmd(ymd, months) {
  const match = YMD_PATTERN.exec(String(ymd || "").trim());
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const totalMonths = year * 12 + (month - 1) - months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  return `${targetYear}-${pad2(targetMonth + 1)}-${pad2(
    Math.min(day, lastDay)
  )}`;
}

function ymdToVietnamStartMs(ymd) {
  const match = YMD_PATTERN.exec(String(ymd || "").trim());
  if (!match) return null;
  return (
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0) -
    VIETNAM_OFFSET_MS
  );
}

// Mốc bắt đầu khoảng thời gian, tính lùi theo tháng lịch từ ngày hiện tại.
export function getRangeCutoffMs(rangeKey, nowDate = new Date()) {
  const option = INBODY_RANGE_OPTIONS.find(
    (item) => item.key === rangeKey
  );
  if (!option || option.months === null) return null;
  const todayYmd = getVietnamTodayYmd(nowDate);
  const cutoffYmd = subtractCalendarMonthsYmd(todayYmd, option.months);
  return ymdToVietnamStartMs(cutoffYmd);
}

export function filterSeriesByRange(series, rangeKey, nowDate = new Date()) {
  if (!Array.isArray(series)) return [];
  const cutoffMs = getRangeCutoffMs(rangeKey, nowDate);
  const todayStartMs = ymdToVietnamStartMs(getVietnamTodayYmd(nowDate));
  const rangeEndMs = todayStartMs + 24 * 60 * 60 * 1000 - 1;
  return series.filter((point) => {
    if (typeof point.timestamp !== "number") return false;
    if (cutoffMs !== null && point.timestamp < cutoffMs) return false;
    return point.timestamp <= rangeEndMs;
  });
}

// Tổng hợp cho thẻ chỉ số và phần thông tin phía trên biểu đồ.
// - latest / deltaPrevious: trên toàn bộ lịch sử valid của chỉ số.
// - deltaRange: thay đổi giữa điểm cuối và điểm đầu trong khoảng đang chọn.
export function computeMetricSummary(allSeries, rangeSeries) {
  const orderedAll = Array.isArray(allSeries) ? allSeries : [];
  const orderedRange = (Array.isArray(rangeSeries) ? rangeSeries : [])
    .slice()
    .sort(compareRecordOrder);

  const latest = orderedAll.length
    ? orderedAll[orderedAll.length - 1]
    : null;
  const previous = orderedAll.length > 1
    ? orderedAll[orderedAll.length - 2]
    : null;

  const deltaPrevious =
    latest && previous ? latest.value - previous.value : null;
  const deltaRange =
    orderedRange.length > 1
      ? orderedRange[orderedRange.length - 1].value - orderedRange[0].value
      : null;

  return {
    latest,
    previous,
    deltaPrevious,
    deltaRange,
    rangeCount: orderedRange.length,
    rangeFirst: orderedRange.length ? orderedRange[0] : null,
    rangeLast: orderedRange.length
      ? orderedRange[orderedRange.length - 1]
      : null,
  };
}

export function formatMetricValue(metricOrKey, rawValue) {
  const metric =
    typeof metricOrKey === "string"
      ? getInbodyMetric(metricOrKey)
      : metricOrKey;
  const value = parseMetricNumber(rawValue);
  if (value === null) return "--";
  const text = value.toFixed(metric.decimals);
  if (!metric.unit) return text;
  return metric.unit === "%" ? `${text}%` : `${text} ${metric.unit}`;
}

export function formatMetricDelta(metricOrKey, rawDelta) {
  const metric =
    typeof metricOrKey === "string"
      ? getInbodyMetric(metricOrKey)
      : metricOrKey;
  const delta = parseMetricNumber(rawDelta);
  if (delta === null) return "Chưa đủ dữ liệu";

  const factor = 10 ** metric.decimals;
  const rounded = Math.round(delta * factor) / factor;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  const sign = normalized > 0 ? "+" : "";
  const text = `${sign}${normalized.toFixed(metric.decimals)}`;
  const deltaUnit = metric.deltaUnit || metric.unit;
  return deltaUnit ? `${text} ${deltaUnit}` : text;
}

// Tọa độ biểu đồ đường: trục X theo timestamp thực tế, không nội suy điểm giả.
export function buildChartPoints(series, options = {}) {
  const width = options.width ?? 360;
  const height = options.height ?? 220;
  const padding = {
    top: 16,
    right: 16,
    bottom: 30,
    left: 42,
    ...(options.padding || {}),
  };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);

  if (!Array.isArray(series) || series.length === 0) {
    return {
      points: [],
      width,
      height,
      plot: {
        left: padding.left,
        top: padding.top,
        width: plotWidth,
        height: plotHeight,
      },
      yMin: 0,
      yMax: 0,
      minTime: null,
      maxTime: null,
    };
  }

  const timestamps = series.map((point) => point.timestamp);
  const values = series.map((point) => point.value);
  const minTime = Math.min(...timestamps);
  const maxTime = Math.max(...timestamps);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);

  let yMin = rawMin;
  let yMax = rawMax;
  if (rawMin === rawMax) {
    const pad = rawMin === 0 ? 1 : Math.abs(rawMin) * 0.05;
    yMin = rawMin - pad;
    yMax = rawMax + pad;
  } else {
    const span = rawMax - rawMin;
    yMin = rawMin - span * 0.08;
    yMax = rawMax + span * 0.08;
  }

  const points = series.map((point, index) => {
    const timeRatio =
      maxTime === minTime
        ? 0.5
        : (point.timestamp - minTime) / (maxTime - minTime);
    const valueRatio = (point.value - yMin) / (yMax - yMin);
    return {
      ...point,
      x: padding.left + timeRatio * plotWidth,
      y: padding.top + (1 - valueRatio) * plotHeight,
      isLatest: index === series.length - 1,
    };
  });

  return {
    points,
    width,
    height,
    plot: {
      left: padding.left,
      top: padding.top,
      width: plotWidth,
      height: plotHeight,
    },
    yMin,
    yMax,
    minTime,
    maxTime,
  };
}
