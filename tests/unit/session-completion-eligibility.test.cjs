// ============================================================
// UC-04 — Điều kiện thời gian hoàn thành buổi tập ở frontend.
// Kiểm tra trực tiếp helper .mjs (clock cố định, không phụ thuộc giờ chạy)
// và hợp đồng UI: nút Hoàn thành bị khóa trước giờ kết thúc, tự mở theo ticker.
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "..", "..");
const ELIGIBILITY_MODULE = path.join(
  ROOT,
  "src",
  "my-app",
  "src",
  "utils",
  "sessionEligibility.mjs"
);

let cachedModule = null;
async function loadEligibilityModule() {
  if (!cachedModule) {
    cachedModule = await import(pathToFileURL(ELIGIBILITY_MODULE).href);
  }
  return cachedModule;
}

const YMD = "2099-06-10";
const TIME_SLOT = "14:00 - 15:00"; // 07:00-08:00 UTC
const SESSION = {
  status: "Sắp tới",
  reminderStatus: "Chưa nhắc",
  sessionDateCanonical: YMD,
  time: TIME_SLOT,
};

test("getSlotStartEndVN quy đổi đúng khung giờ Việt Nam UTC+7", async () => {
  const { getSlotStartEndVN } = await loadEligibilityModule();
  const range = getSlotStartEndVN(YMD, TIME_SLOT);
  assert.equal(range.start.toISOString(), "2099-06-10T07:00:00.000Z");
  assert.equal(range.end.toISOString(), "2099-06-10T08:00:00.000Z");
  assert.equal(getSlotStartEndVN(YMD, "06:30 - 07:30").start.toISOString(), "2099-06-09T23:30:00.000Z");
  assert.equal(getSlotStartEndVN(YMD, "06:30 - 07:30").end.toISOString(), "2099-06-10T00:30:00.000Z");
});

test("Trước giờ bắt đầu: không được hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const at = new Date("2099-06-10T06:59:59.000Z");
  const eligibility = getSessionTimeEligibility(SESSION, at);
  assert.equal(eligibility.canComplete, false);
  assert.equal(eligibility.isStarted, false);
  assert.equal(eligibility.isEnded, false);
  assert.equal(eligibility.canCancel, true);
});

test("Trong thời gian diễn ra buổi tập: không được hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const eligibility = getSessionTimeEligibility(
    SESSION,
    new Date("2099-06-10T07:30:00.000Z")
  );
  assert.equal(eligibility.isStarted, true);
  assert.equal(eligibility.isEnded, false);
  assert.equal(eligibility.canComplete, false);
  assert.equal(eligibility.canCancel, false);
  assert.equal(eligibility.canAbsent, false);
});

test("Trước thời điểm kết thúc 1 giây: không được hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const eligibility = getSessionTimeEligibility(
    SESSION,
    new Date("2099-06-10T07:59:59.000Z")
  );
  assert.equal(eligibility.isEnded, false);
  assert.equal(eligibility.canComplete, false);
  assert.equal(eligibility.canAbsent, false);
});

test("Đúng thời điểm kết thúc: được phép hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const eligibility = getSessionTimeEligibility(
    SESSION,
    new Date("2099-06-10T08:00:00.000Z")
  );
  assert.equal(eligibility.isEnded, true);
  assert.equal(eligibility.canComplete, true);
  assert.equal(eligibility.isOverdue, true);
  assert.equal(eligibility.canAbsent, true);
});

test("Sau thời điểm kết thúc: được phép hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const eligibility = getSessionTimeEligibility(
    SESSION,
    new Date("2099-06-10T08:00:01.000Z")
  );
  assert.equal(eligibility.canComplete, true);
});

test("Buổi đã hoàn thành / đã hủy / vắng mặt hoặc dữ liệu ngày giờ không hợp lệ: không được hoàn thành", async () => {
  const { getSessionTimeEligibility } = await loadEligibilityModule();
  const afterEnd = new Date("2099-06-10T09:00:00.000Z");
  for (const status of ["Đã hoàn thành", "Đã hủy", "Vắng mặt"]) {
    const eligibility = getSessionTimeEligibility(
      { ...SESSION, status },
      afterEnd
    );
    assert.equal(eligibility.canComplete, false, `status=${status}`);
  }
  const invalid = getSessionTimeEligibility(
    { ...SESSION, sessionDateCanonical: null, time: "14:00 - 15:00" },
    afterEnd
  );
  assert.equal(invalid.valid, false);
  assert.equal(invalid.canComplete, false);
});

test("UI khóa nút Hoàn thành trước giờ kết thúc và tự cập nhật theo đồng hồ mỗi giây", () => {
  const workouts = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "pages", "workouts.jsx"),
    "utf8"
  );
  const dateHelper = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "utils", "dateHelper.js"),
    "utf8"
  );
  assert.match(dateHelper, /export\s*\{[\s\S]*getSessionTimeEligibility[\s\S]*\}\s*from\s*"\.\/sessionEligibility\.mjs"/);
  assert.match(workouts, /function useNow\(intervalMs = 1000\)/);
  assert.match(workouts, /setInterval\(\(\) => setNow\(new Date\(\)\), intervalMs\)/);
  assert.match(workouts, /const now = useNow\(\);/);
  assert.match(workouts, /getSessionTimeEligibility\(session, now\)/);
  assert.match(workouts, /getSessionTimeEligibility\(localSession, now\)/);
  assert.match(workouts, /disabled=\{isBusy \|\| !eligibility\.canComplete\}/);
  assert.match(workouts, /disabled=\{isUpdatingStatus \|\| !eligibility\.canComplete\}/);
  assert.match(workouts, /Chưa thể hoàn thành buổi tập trước thời điểm kết thúc/);
  assert.match(workouts, /Có thể hoàn thành từ \{endTimeLabel\}/);
  assert.match(workouts, /now=\{now\}/);
});
