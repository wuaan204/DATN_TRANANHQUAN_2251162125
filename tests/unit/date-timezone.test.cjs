// ============================================================
// Test thật cho bộ quy đổi ngày/giờ Việt Nam (UTC+7)
// Nguồn: src/backend/src/sessions/date-utils.ts (đã build)
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadBackend, statusOf } = require("../helpers/backend.cjs");

const {
  DAY_LABELS,
  resolveDateLabel,
  getVietnamToday,
  getVietnamTomorrow,
  getSameDayLabels,
} = loadBackend("sessions/date-utils.js");

// Tính ngày theo Asia/Ho_Chi_Minh bằng Intl (nguồn độc lập với code cần test)
function vietnamDateFromIntl(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("day")}/${get("month")}/${get("year")}`;
}

test("DAY_LABELS ánh xạ đúng quy ước JS: 0=CN, 1=T2 ... 6=T7", () => {
  assert.deepEqual(DAY_LABELS, {
    0: "CN",
    1: "T2",
    2: "T3",
    3: "T4",
    4: "T5",
    5: "T6",
    6: "T7",
  });
});

test("getVietnamToday khớp ngày thật ở múi giờ Asia/Ho_Chi_Minh", () => {
  assert.equal(getVietnamToday(), vietnamDateFromIntl(new Date()));
});

test("getVietnamTomorrow khớp ngày mai thật ở múi giờ Asia/Ho_Chi_Minh", () => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  assert.equal(getVietnamTomorrow(), vietnamDateFromIntl(tomorrow));
});

test("resolveDateLabel tính đúng thứ cho các ngày đã biết", () => {
  assert.deepEqual(resolveDateLabel("25/12/2026"), {
    normalizedDate: "25/12/2026",
    dayOfWeek: 5,
    dayLabel: "T6",
  });
  assert.deepEqual(resolveDateLabel("27/12/2026"), {
    normalizedDate: "27/12/2026",
    dayOfWeek: 0,
    dayLabel: "CN",
  });
  assert.deepEqual(resolveDateLabel("28/12/2026"), {
    normalizedDate: "28/12/2026",
    dayOfWeek: 1,
    dayLabel: "T2",
  });
});

test("resolveDateLabel chuẩn hóa ngày thiếu số 0 thành DD/MM/YYYY", () => {
  assert.equal(resolveDateLabel("1/2/2026").normalizedDate, "01/02/2026");
});

test("resolveDateLabel chấp nhận năm nhuận thật 29/02/2028", () => {
  assert.equal(resolveDateLabel("29/02/2028").normalizedDate, "29/02/2028");
});

test("resolveDateLabel từ chối ngày không có thật 29/02/2027", () => {
  assert.throws(
    () => resolveDateLabel("29/02/2027"),
    (error) =>
      statusOf(error) === 400 && /Ngày không hợp lệ/.test(error.message)
  );
});

test("resolveDateLabel từ chối 31/02 và 00/01", () => {
  for (const bad of ["31/02/2026", "00/01/2026", "13/13/2026"]) {
    assert.throws(() => resolveDateLabel(bad), (e) => statusOf(e) === 400);
  }
});

test("resolveDateLabel từ chối nhãn sai định dạng", () => {
  for (const bad of ["", "mai", "2026-12-25", "25-12-2026"]) {
    assert.throws(
      () => resolveDateLabel(bad),
      (error) =>
        statusOf(error) === 400 &&
        /Hôm nay.*Ngày mai.*DD\/MM\/YYYY/.test(error.message)
    );
  }
});

test("resolveDateLabel('Hôm nay') trả đúng ngày hôm nay và nhãn thứ", () => {
  const today = getVietnamToday();
  const result = resolveDateLabel("Hôm nay");
  assert.equal(result.normalizedDate, today);
  assert.equal(result.dayLabel, DAY_LABELS[result.dayOfWeek]);
});

test("resolveDateLabel('Ngày mai') trả đúng ngày mai", () => {
  const result = resolveDateLabel("Ngày mai");
  assert.equal(result.normalizedDate, getVietnamTomorrow());
});

test("getSameDayLabels gộp nhãn tương đối cùng trỏ một ngày", () => {
  const today = getVietnamToday();
  const tomorrow = getVietnamTomorrow();

  assert.deepEqual(getSameDayLabels(today), [today, "Hôm nay"]);
  assert.deepEqual(getSameDayLabels(tomorrow), [tomorrow, "Ngày mai"]);

  // Một ngày xa (hơn 1 năm) không trùng hôm nay/ngày mai -> chỉ có chính nó
  const farIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + 400 * 24 * 60 * 60 * 1000));
  const [farYear, farMonth, farDay] = farIso.split("-");
  const far = resolveDateLabel(`${farDay}/${farMonth}/${farYear}`).normalizedDate;
  assert.deepEqual(getSameDayLabels(far), [far]);
});
