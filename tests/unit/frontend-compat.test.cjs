// ============================================================
// Kiểm tra tĩnh Phase 1C cho Frontend:
// - Không còn ngày hardcode.
// - Không dùng "Cần nhắc lịch" làm trạng thái nghiệp vụ trong logic hiển thị/lọc.
// - Có hiển thị trạng thái nhắc riêng và trạng thái INVALIDATED.
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const APP_SRC = path.join(ROOT, 'src', 'my-app', 'src');
const BACKEND_SRC = path.join(ROOT, 'src', 'backend', 'src');

function read(relativePath) {
  return fs.readFileSync(path.join(relativePath.startsWith('src') ? ROOT : APP_SRC, relativePath), 'utf8');
}

test('Frontend không còn ngày hardcode 2026-10-15/2026-10-16', () => {
  const files = [
    'context/AppContext.jsx',
    'pages/workouts.jsx',
    'pages/dashboard.jsx',
    'pages/clients.jsx',
    'pages/client/sessions.jsx',
    'pages/client/home.jsx',
    'components/work-schedule-panel.jsx',
    'utils/dateHelper.js',
  ];
  for (const file of files) {
    const content = read(file);
    assert.equal(content.includes('2026-10-15'), false, `${file} còn hardcode 2026-10-15`);
    assert.equal(content.includes('2026-10-16'), false, `${file} còn hardcode 2026-10-16`);
  }
  const appContext = read('context/AppContext.jsx');
  assert.equal(/export\s+const\s+today\s*=/.test(appContext), false);
  assert.equal(/export\s+const\s+tomorrow\s*=/.test(appContext), false);
});

test('Frontend dùng helper ngày Việt Nam và không dùng "Cần nhắc lịch" trong badge/filter/công thức', () => {
  const dateHelper = read('utils/dateHelper.js');
  assert.match(dateHelper, /VIETNAM_OFFSET_MS/);
  assert.match(dateHelper, /getVietnamTodayYmd/);
  assert.match(dateHelper, /getVietnamTomorrowYmd/);

  const files = [
    'context/AppContext.jsx',
    'pages/workouts.jsx',
    'pages/dashboard.jsx',
    'pages/client/sessions.jsx',
    'pages/client/home.jsx',
  ];
  for (const file of files) {
    const content = read(file);
    assert.equal(
      content.includes('"Cần nhắc lịch"') || content.includes("'Cần nhắc lịch'"),
      false,
      `${file} vẫn dùng chuỗi Cần nhắc lịch trực tiếp`
    );
  }
});

test('Frontend có trạng thái nhắc riêng và hỗ trợ INVALIDATED', () => {
  const workouts = read('pages/workouts.jsx');
  assert.match(workouts, /reminderStatus/);
  assert.match(workouts, /getReminderStatus/);
  const clientSessions = read('pages/client/sessions.jsx');
  assert.match(clientSessions, /REQUEST_STATUS\.INVALIDATED/);
  assert.match(clientSessions, /Không còn hiệu lực/);
  assert.match(clientSessions, /getReminderStatus/);
  const statusHelper = read('utils/sessionStatus.js');
  assert.match(statusHelper, /REMINDER_STATUS/);
  assert.match(statusHelper, /LEGACY_REMINDER_STATUS/);
});

test('Seed không còn ngày mẫu cố định hoặc trạng thái Cần nhắc lịch làm dữ liệu seed', () => {
  const seed = fs.readFileSync(
    path.join(BACKEND_SRC, 'common', 'seed-data.ts'),
    'utf8'
  );
  assert.equal(seed.includes('2026-10-15'), false);
  assert.equal(seed.includes('2026-10-16'), false);
  assert.equal(seed.includes("status: 'Cần nhắc lịch'"), false);
});
