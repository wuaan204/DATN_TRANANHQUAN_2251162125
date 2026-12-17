// ============================================================
// Test Phase 1C cho helper ngày chuẩn (clock cố định, không phụ thuộc giờ chạy)
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');

const {
  getVietnamTodayYmd,
  getVietnamTomorrowYmd,
  resolveBusinessDate,
  resolveDateLabel,
  formatDisplayDateLabel,
  toPrismaDate,
  fromPrismaDate,
  getSlotDateRange,
  getVietnamWeekRangeYmd,
} = loadBackend('sessions/date-utils.js');

// 2026-12-17 23:59:00 giờ Việt Nam (UTC+7) = 16:59 UTC
const BEFORE_MIDNIGHT = new Date('2026-12-17T16:59:00.000Z');
// 2026-12-18 00:00:00 giờ Việt Nam
const AFTER_MIDNIGHT = new Date('2026-12-17T17:00:00.000Z');

test("Quy đổi 'Hôm nay' thành ngày tuyệt đối theo giờ Việt Nam", () => {
  assert.equal(getVietnamTodayYmd(BEFORE_MIDNIGHT), '2026-12-17');
  assert.equal(getVietnamTodayYmd(AFTER_MIDNIGHT), '2026-12-18');
  assert.equal(resolveBusinessDate('Hôm nay', BEFORE_MIDNIGHT).ymd, '2026-12-17');
  assert.equal(resolveBusinessDate('Hôm nay', AFTER_MIDNIGHT).ymd, '2026-12-18');
  assert.equal(resolveBusinessDate('Hôm nay', BEFORE_MIDNIGHT).normalizedDate, '17/12/2026');
});

test("Quy đổi 'Ngày mai' thành ngày tuyệt đối theo giờ Việt Nam", () => {
  assert.equal(getVietnamTomorrowYmd(BEFORE_MIDNIGHT), '2026-12-18');
  assert.equal(getVietnamTomorrowYmd(AFTER_MIDNIGHT), '2026-12-19');
  const resolved = resolveBusinessDate('Ngày mai', BEFORE_MIDNIGHT);
  assert.equal(resolved.ymd, '2026-12-18');
  assert.equal(resolved.normalizedDate, '18/12/2026');
});

test('Ngày quy đổi không đổi ý nghĩa khi qua nửa đêm', () => {
  const converted = resolveBusinessDate('Hôm nay', BEFORE_MIDNIGHT);
  // Dù thời điểm hiển thị đã sang ngày mới, ngày tuyệt đối vẫn giữ 2026-12-17.
  assert.equal(converted.ymd, '2026-12-17');
  assert.equal(formatDisplayDateLabel(converted.ymd, BEFORE_MIDNIGHT), 'Hôm nay');
  assert.equal(formatDisplayDateLabel(converted.ymd, AFTER_MIDNIGHT), '17/12/2026');
  assert.equal(
    formatDisplayDateLabel('2026-12-18', BEFORE_MIDNIGHT),
    'Ngày mai'
  );
  assert.equal(
    formatDisplayDateLabel('2026-12-18', AFTER_MIDNIGHT),
    'Hôm nay'
  );
});

test('Chuyển đổi YYYY-MM-DD <-> PostgreSQL DATE không lệch múi giờ', () => {
  const prismaDate = toPrismaDate('2026-12-18');
  assert.equal(prismaDate.toISOString(), '2026-12-18T00:00:00.000Z');
  assert.equal(fromPrismaDate(prismaDate), '2026-12-18');
  assert.equal(fromPrismaDate('2026-12-18T00:00:00.000Z'), '2026-12-18');
  assert.equal(fromPrismaDate('18/12/2026'), null);
});

test('Tính thời điểm bắt đầu/kết thúc khung giờ theo giờ Việt Nam', () => {
  const range = getSlotDateRange('2026-12-18', '06:30 - 07:30');
  // 06:30 giờ VN = 23:30 UTC ngày hôm trước
  assert.equal(range.start.toISOString(), '2026-12-17T23:30:00.000Z');
  assert.equal(range.end.toISOString(), '2026-12-18T00:30:00.000Z');
});

test('Tính tuần thứ Hai - Chủ nhật theo giờ Việt Nam', () => {
  const week = getVietnamWeekRangeYmd(
    new Date('2026-12-17T03:00:00.000Z')
  );
  assert.equal(week.startYmd, '2026-12-14');
  assert.equal(week.endYmd, '2026-12-21');
});

test('Từ chối ngày không hợp lệ', () => {
  for (const bad of ['31/02/2026', '29/02/2027', '2026-02-29', '2026-13-01', 'abc']) {
    assert.throws(
      () => resolveBusinessDate(bad, BEFORE_MIDNIGHT),
      (error) => statusOf(error) === 400
    );
  }
});

test('resolveDateLabel tương thích cũ vẫn trả đúng shape', () => {
  const result = resolveDateLabel('25/12/2026', BEFORE_MIDNIGHT);
  assert.deepEqual(result, {
    normalizedDate: '25/12/2026',
    dayOfWeek: 5,
    dayLabel: 'T6',
  });
});
