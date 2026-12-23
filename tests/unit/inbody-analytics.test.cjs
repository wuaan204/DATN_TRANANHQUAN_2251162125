// ============================================================
// Kiểm thử hành vi phân tích InBody dùng chung PT/học viên:
// chuẩn hóa dữ liệu thiếu, chênh lệch, lọc thời gian, tọa độ biểu đồ.
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "..", "..");
const MODULE_PATH = path.join(
  ROOT,
  "src",
  "my-app",
  "src",
  "utils",
  "inbodyAnalytics.mjs"
);

let cached = null;
async function loadModule() {
  if (!cached) {
    cached = await import(pathToFileURL(MODULE_PATH).href);
  }
  return cached;
}

function ts(ymd, hourUtc = 5) {
  const [year, month, day] = ymd.split("-").map(Number);
  return Date.UTC(year, month - 1, day, hourUtc, 0, 0);
}

test("Cấu hình 4 chỉ số dùng chung: mặc định cân nặng, 3 tháng, đơn vị đúng", async () => {
  const mod = await loadModule();
  assert.equal(mod.DEFAULT_INBODY_METRIC_KEY, "weight");
  assert.equal(mod.DEFAULT_INBODY_RANGE_KEY, "3m");
  assert.deepEqual(
    mod.INBODY_METRICS.map((metric) => metric.key),
    ["weight", "muscleMass", "bodyFat", "bmi"]
  );

  const weight = mod.getInbodyMetric("weight");
  const bodyFat = mod.getInbodyMetric("bodyFat");
  const bmi = mod.getInbodyMetric("bmi");
  assert.equal(weight.unit, "kg");
  assert.equal(bodyFat.unit, "%");
  assert.equal(bodyFat.deltaUnit, "điểm %");
  assert.equal(bmi.unit, "kg/m²");
  for (const metric of mod.INBODY_METRICS) {
    assert.equal("goodWhenLower" in metric, false);
    assert.equal("lowerIsBetter" in metric, false);
  }
});

test("parseMetricNumber kiểm tra null/undefined/chuỗi rỗng/không hợp lệ và giữ 0 hợp lệ", async () => {
  const { parseMetricNumber } = await loadModule();
  assert.equal(parseMetricNumber(null), null);
  assert.equal(parseMetricNumber(undefined), null);
  assert.equal(parseMetricNumber(""), null);
  assert.equal(parseMetricNumber("   "), null);
  assert.equal(parseMetricNumber("abc"), null);
  assert.equal(parseMetricNumber(NaN), null);
  assert.equal(parseMetricNumber(Infinity), null);
  assert.equal(parseMetricNumber({}), null);
  assert.equal(parseMetricNumber(false), null);

  assert.equal(parseMetricNumber(0), 0);
  assert.equal(parseMetricNumber("0"), 0);
  assert.equal(parseMetricNumber(" 0 "), 0);
  assert.equal(parseMetricNumber(72.4), 72.4);
  assert.equal(parseMetricNumber("72.4"), 72.4);
});

test("normalizeInbodyRecord phân biệt giá trị 0 và dữ liệu thiếu, hỗ trợ cả 2 shape API", async () => {
  const { normalizeInbodyRecord } = await loadModule();

  const ptShape = normalizeInbodyRecord({
    id: 1,
    measuredAt: "2026-01-01T05:00:00.000Z",
    weight: 72.4,
    smm: 31.2,
    pbf: 20.5,
    bmi: 23.6,
    note: "ok",
  });
  assert.equal(ptShape.weight, 72.4);
  assert.equal(ptShape.muscleMass, 31.2);
  assert.equal(ptShape.bodyFat, 20.5);
  assert.equal(ptShape.bmi, 23.6);
  assert.equal(ptShape.timestamp, Date.parse("2026-01-01T05:00:00.000Z"));

  const clientShape = normalizeInbodyRecord({
    id: 2,
    measuredAt: "2026-01-02T05:00:00.000Z",
    weight: 71,
    muscleMass: 30,
    bodyFat: 19,
    bmi: 22.8,
  });
  assert.equal(clientShape.muscleMass, 30);
  assert.equal(clientShape.bodyFat, 19);

  const zeroAndMissing = normalizeInbodyRecord({
    id: 3,
    measuredAt: "2026-01-03T05:00:00.000Z",
    weight: 0,
    muscleMass: null,
    bodyFat: "",
    bmi: undefined,
  });
  assert.equal(zeroAndMissing.weight, 0);
  assert.equal(zeroAndMissing.muscleMass, null);
  assert.equal(zeroAndMissing.bodyFat, null);
  assert.equal(zeroAndMissing.bmi, null);
  assert.equal(zeroAndMissing.timestamp, Date.parse("2026-01-03T05:00:00.000Z"));

  const invalidDate = normalizeInbodyRecord({
    id: 4,
    measuredAt: "not-a-date",
    weight: 70,
  });
  assert.equal(invalidDate.timestamp, null);
  assert.equal(invalidDate.weight, 70);
});

test("getMetricSeries bỏ điểm thiếu chỉ số, không biến thành 0, sắp xếp theo thời điểm đo", async () => {
  const mod = await loadModule();
  const records = [
    {
      id: 3,
      measuredAt: "2026-01-11T05:00:00.000Z",
      weight: 75,
      bodyFat: 21,
    },
    {
      id: 1,
      measuredAt: "2026-01-02T05:00:00.000Z",
      weight: 72,
      bodyFat: 20,
    },
    {
      id: 2,
      measuredAt: "2026-01-05T05:00:00.000Z",
      weight: null,
      bodyFat: 20.5,
    },
  ];

  const weightSeries = mod.getMetricSeries(records, "weight");
  assert.deepEqual(
    weightSeries.map((point) => point.value),
    [72, 75]
  );
  assert.deepEqual(
    weightSeries.map((point) => point.id),
    [1, 3]
  );

  const fatSeries = mod.getMetricSeries(records, "bodyFat");
  assert.deepEqual(
    fatSeries.map((point) => point.value),
    [20, 20.5, 21]
  );
});

test("computeMetricSummary tính chênh lệch lần trước và trong giai đoạn đang chọn", async () => {
  const mod = await loadModule();
  const series = [
    { id: 1, timestamp: ts("2026-01-01"), value: 70 },
    { id: 2, timestamp: ts("2026-01-10"), value: 72 },
    { id: 3, timestamp: ts("2026-01-20"), value: 75 },
  ];

  const withRange = mod.computeMetricSummary(series, [series[1], series[2]]);
  assert.equal(withRange.latest.value, 75);
  assert.equal(withRange.previous.value, 72);
  assert.equal(withRange.deltaPrevious, 3);
  assert.equal(withRange.deltaRange, 3);
  assert.equal(withRange.rangeCount, 2);

  const onePoint = mod.computeMetricSummary([series[0]], [series[0]]);
  assert.equal(onePoint.deltaPrevious, null);
  assert.equal(onePoint.deltaRange, null);

  const empty = mod.computeMetricSummary([], []);
  assert.equal(empty.latest, null);
  assert.equal(empty.deltaPrevious, null);
  assert.equal(empty.deltaRange, null);
});

test("Format giá trị/đơn vị: kg, %, BMI kg/m², chênh lệch tỷ lệ mỡ dùng điểm %", async () => {
  const mod = await loadModule();
  assert.equal(mod.formatMetricValue("weight", 72.4), "72.4 kg");
  assert.equal(mod.formatMetricValue("muscleMass", 31.2), "31.2 kg");
  assert.equal(mod.formatMetricValue("bodyFat", 20.5), "20.5%");
  assert.equal(mod.formatMetricValue("bmi", 23.6), "23.6 kg/m²");
  assert.equal(mod.formatMetricValue("weight", null), "--");
  assert.equal(mod.formatMetricValue("weight", 0), "0.0 kg");

  assert.equal(mod.formatMetricDelta("weight", 1.2), "+1.2 kg");
  assert.equal(mod.formatMetricDelta("weight", -0.5), "-0.5 kg");
  assert.equal(mod.formatMetricDelta("bodyFat", 1.2), "+1.2 điểm %");
  assert.equal(mod.formatMetricDelta("bodyFat", -1.2), "-1.2 điểm %");
  assert.equal(mod.formatMetricDelta("bmi", 0.4), "+0.4 kg/m²");
  assert.equal(mod.formatMetricDelta("weight", null), "Chưa đủ dữ liệu");
  assert.equal(mod.formatMetricDelta("weight", 0), "0.0 kg");
});

test("Lọc thời gian lùi theo tháng lịch từ ngày hiện tại (xử lý cuối tháng/năm nhuận)", async () => {
  const mod = await loadModule();
  assert.equal(mod.subtractCalendarMonthsYmd("2026-03-31", 1), "2026-02-28");
  assert.equal(mod.subtractCalendarMonthsYmd("2024-03-31", 1), "2024-02-29");
  assert.equal(mod.subtractCalendarMonthsYmd("2026-01-15", 3), "2025-10-15");
  assert.equal(mod.subtractCalendarMonthsYmd("2026-07-31", 6), "2026-01-31");

  // 10:00 VN ngày 31/03/2026 = 03:00 UTC
  const now = new Date("2026-03-31T03:00:00.000Z");
  assert.equal(mod.getRangeCutoffMs("all", now), null);
  assert.equal(
    mod.getRangeCutoffMs("1m", now),
    Date.UTC(2026, 1, 27, 17, 0, 0)
  );
  assert.equal(
    mod.getRangeCutoffMs("3m", now),
    Date.UTC(2025, 11, 30, 17, 0, 0)
  );
  assert.equal(
    mod.getRangeCutoffMs("6m", now),
    Date.UTC(2025, 8, 29, 17, 0, 0)
  );

  const series = [
    { timestamp: Date.UTC(2025, 11, 31, 0, 0, 0), value: 70 },
    { timestamp: Date.UTC(2025, 11, 31, 10, 0, 0), value: 71 },
    { timestamp: Date.UTC(2026, 2, 1, 0, 0, 0), value: 72 },
  ];
  assert.equal(mod.filterSeriesByRange(series, "all", now).length, 3);
  assert.equal(mod.filterSeriesByRange(series, "3m", now).length, 3);
  assert.equal(mod.filterSeriesByRange(series, "1m", now).length, 1);
  const emptyRange = mod.filterSeriesByRange(series, "1m", new Date("2025-01-01T00:00:00.000Z"));
  assert.equal(emptyRange.length, 0);
});

test("Tích hợp: AppContext không ép giá trị thiếu thành 0; PT và học viên dùng chung InBodyAnalytics", () => {
  const appContext = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "context", "AppContext.jsx"),
    "utf8"
  );
  assert.equal(appContext.includes("weight: Number(record.weight) || 0"), false);
  assert.equal(appContext.includes("smm: Number(record.muscleMass) || 0"), false);
  assert.equal(appContext.includes("pbf: Number(record.bodyFat) || 0"), false);
  assert.equal(appContext.includes("bmi: Number(record.bmi) || 0"), false);
  assert.match(appContext, /parseMetricNumber/);
  assert.match(appContext, /toMetricInput/);

  const progress = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "pages", "progress.jsx"),
    "utf8"
  );
  const clientInbody = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "pages", "client", "inbody.jsx"),
    "utf8"
  );
  assert.match(progress, /InBodyAnalytics/);
  assert.match(clientInbody, /InBodyAnalytics/);
  assert.equal(progress.includes("goodWhenLower"), false);
  assert.equal(progress.includes("lowerIsBetter"), false);
  assert.equal(clientInbody.includes("lowerIsBetter"), false);
});

test("buildChartPoints: trục X theo timestamp thực tế, xử lý 0/1/trùng thời điểm, không NaN", async () => {
  const mod = await loadModule();
  const series = [
    { id: 1, timestamp: ts("2026-01-01"), value: 70 },
    { id: 2, timestamp: ts("2026-01-02"), value: 72 },
    { id: 3, timestamp: ts("2026-01-11"), value: 75 },
  ];
  const chart = mod.buildChartPoints(series, { width: 400, height: 220 });
  assert.equal(chart.points.length, 3);
  for (const point of chart.points) {
    assert.equal(Number.isFinite(point.x), true);
    assert.equal(Number.isFinite(point.y), true);
  }
  const dxFirstSecond = chart.points[1].x - chart.points[0].x;
  const dxSecondThird = chart.points[2].x - chart.points[1].x;
  assert.ok(Math.abs(dxSecondThird / dxFirstSecond - 9) < 1e-6);
  assert.equal(chart.points[2].isLatest, true);
  assert.equal(chart.points[0].isLatest, false);

  const single = mod.buildChartPoints([series[0]], { width: 400, height: 220 });
  assert.equal(single.points.length, 1);
  assert.ok(Math.abs(single.points[0].x - (single.plot.left + single.plot.width / 2)) < 1e-6);
  assert.equal(Number.isFinite(single.points[0].y), true);

  const sameTime = mod.buildChartPoints(
    [
      { id: 1, timestamp: ts("2026-01-01"), value: 70 },
      { id: 2, timestamp: ts("2026-01-01"), value: 75 },
    ],
    { width: 400, height: 220 }
  );
  assert.equal(sameTime.points.length, 2);
  assert.equal(sameTime.points[0].x, sameTime.points[1].x);
  assert.equal(Number.isFinite(sameTime.points[0].y), true);
  assert.equal(Number.isFinite(sameTime.points[1].y), true);

  const zeroValues = mod.buildChartPoints(
    [{ id: 1, timestamp: ts("2026-01-01"), value: 0 }],
    { width: 400, height: 220 }
  );
  assert.equal(zeroValues.points.length, 1);
  assert.equal(Number.isFinite(zeroValues.points[0].y), true);

  const empty = mod.buildChartPoints([], { width: 400, height: 220 });
  assert.equal(empty.points.length, 0);
});
