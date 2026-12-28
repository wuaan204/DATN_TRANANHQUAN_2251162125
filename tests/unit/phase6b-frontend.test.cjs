// ============================================================
// Phase 6B — Static contract checks for final bug fixes
// (AUD-01/02/03/04/05/06/10/11).
// ============================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const APP_SRC = path.join(ROOT, 'src', 'my-app', 'src');
const BACKEND_SRC = path.join(ROOT, 'src', 'backend', 'src');

function readApp(relativePath) {
  return fs.readFileSync(path.join(APP_SRC, relativePath), 'utf8');
}

function readBackend(relativePath) {
  return fs.readFileSync(path.join(BACKEND_SRC, relativePath), 'utf8');
}

test('AUD-01: không còn chỉnh sửa/xóa ghi chú buổi tập local-only hoặc báo lưu giả', () => {
  const workouts = readApp('pages/workouts.jsx');
  const appContext = readApp('context/AppContext.jsx');
  assert.equal(workouts.includes('handleSaveNotes'), false);
  assert.equal(workouts.includes('handleDeleteNote'), false);
  assert.equal(workouts.includes('Đã lưu ghi chú!'), false);
  assert.equal(workouts.includes('Lưu ghi chú mới'), false);
  assert.equal(workouts.includes('Nhập ghi chú mới cho buổi tập'), false);
  assert.equal(workouts.includes('updateSession'), false);
  assert.match(workouts, /Ghi chú buổi tập/);
  assert.match(workouts, /localSession\.notes/);
  assert.equal(appContext.includes('const updateSession'), false);
  assert.equal(appContext.includes('const deleteSession'), false);
  // Các mutation nghiệp vụ Session khác vẫn còn
  assert.match(appContext, /const completeSession = async/);
  assert.match(appContext, /const cancelSession = async/);
  assert.match(appContext, /const remindSession = async/);
  assert.match(appContext, /const addSession = async/);
});

test('AUD-02: InBody UI/payload chỉ dùng các trường được lưu, chiều cao chỉ hỗ trợ BMI', () => {
  const progress = readApp('pages/progress.jsx');
  const appContext = readApp('context/AppContext.jsx');

  for (const removed of [
    'inbodyScore',
    'bodyFatMass',
    'form.tbw',
    'form.bmr',
    'visceralFat',
    'form.waist',
    'form.hip',
    'form.chest',
  ]) {
    assert.equal(
      progress.includes(removed),
      false,
      `progress.jsx còn trường không được lưu: ${removed}`
    );
  }
  assert.match(progress, /Chiều cao chỉ dùng để tính BMI/);
  assert.match(progress, /không (?:được )?lưu (?:vào )?lịch sử/i);
  assert.match(progress, /pbf < 0 \|\| pbf > 100/);
  assert.match(progress, /pbf >= 0 && pbf <= 100/);

  // Normalization không suy diễn/lưu chiều cao hoặc khối lượng mỡ như dữ liệu đo
  assert.equal(appContext.includes('bodyFatMass'), false);
  assert.equal(appContext.includes('record.height'), false);
  assert.equal(appContext.includes('client.height'), false);
  assert.match(appContext, /vnDateToNoonInstantIso/);
  assert.equal(appContext.includes('T12:00:00'), false);
  assert.match(appContext, /weight: Number\(record\.weight\)/);
  assert.match(appContext, /smm: Number\(record\.muscleMass\)/);
  assert.match(appContext, /pbf: Number\(record\.bodyFat\)/);

  const dateHelper = readApp('utils/dateHelper.js');
  assert.match(dateHelper, /export function vnDateToNoonInstantIso/);
  assert.match(dateHelper, /Date\.UTC\(parts\.year, parts\.month - 1, parts\.day, 5, 0, 0\)/);
});

test('AUD-03/10: ReschedulePanel dùng API availability, không fallback/keywords lỗi; có busy guards', () => {
  const clients = readApp('pages/clients.jsx');
  const workouts = readApp('pages/workouts.jsx');
  const appContext = readApp('context/AppContext.jsx');
  const reschedulePanel = clients.slice(
    clients.indexOf('function ReschedulePanel'),
    clients.indexOf('function ClientRow')
  );

  assert.match(reschedulePanel, /fetchSlotAvailability\(selectedRescheduleDay\)/);
  assert.equal(reschedulePanel.includes('getSlotAvailability'), false);
  assert.equal(reschedulePanel.includes('Đã kín ({slot.bookedBy})'), false);
  assert.match(reschedulePanel, /isLoadingSlots/);
  assert.match(reschedulePanel, /slotError/);
  assert.match(reschedulePanel, /isSubmittingSlot/);
  assert.match(reschedulePanel, /formatSlotUnavailable/);
  assert.match(reschedulePanel, /normalizeSessionStatus\(s\.status\) === SESSION_STATUS\.SCHEDULED/);
  assert.match(reschedulePanel, /getSessionTimeEligibility\(s\)\.canReschedule/);
  assert.equal(reschedulePanel.includes('Đã dời lịch'), false);
  assert.equal(appContext.includes('slotCache'), false);
  assert.equal(appContext.includes('getSlotAvailability'), false);

  assert.match(workouts, /isSubmittingSlot/);
  assert.match(workouts, /slotsRefreshKey/);
  assert.match(workouts, /isSubmitting/);
  assert.match(workouts, /isUpdatingStatus/);
  assert.match(workouts, /busySessionId/);
  assert.match(workouts, /getClientBookingState/);
  assert.match(workouts, /không còn buổi có thể đặt/i);
  assert.match(workouts, /disabled=\{isBusy\}/);
  assert.match(workouts, /disabled=\{isBusy \|\| !eligibility\.canComplete\}/);

  const clientSessions = readApp('pages/client/sessions.jsx');
  assert.match(clientSessions, /slotsRequestRef/);
  assert.match(clientSessions, /String\(b\.requestedDate \|\| ""\)\.localeCompare/);
  const clientHome = readApp('pages/client/home.jsx');
  assert.match(clientHome, /getSessionTimeEligibility\(session\)\.isOverdue/);
  assert.match(clientHome, /!getSessionTimeEligibility\(session\)\.isOverdue/);
});

test('AUD-04: interaction mutation bị giới hạn theo loại log và archived ở cả backend/frontend', () => {
  const interactions = readBackend('interactions/interactions.service.ts');
  assert.match(interactions, /isMutableInternalNote/);
  assert.match(interactions, /log\.kind === 'INTERNAL_NOTE' && log\.eventType === 'NOTE_CREATED'/);
  assert.match(interactions, /assertMutableLogInTransaction/);
  assert.match(interactions, /lockClientRow\(tx, initial\.clientId\)/);
  assert.match(interactions, /client\.isArchived/);
  assert.match(interactions, /Không thể thay đổi lịch sử tương tác của học viên đã lưu trữ/);
  assert.match(interactions, /\$transaction/);

  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /const canMutateLog =/);
  assert.match(clients, /!isArchived/);
  assert.match(clients, /log\.kind === "INTERNAL_NOTE"/);
  assert.match(clients, /log\.eventType === "NOTE_CREATED"/);
  assert.match(clients, /Học viên đã lưu trữ: lịch sử tương tác chỉ được xem/);
  assert.match(clients, /!isArchived &&/);
});

test('AUD-05: GET work-schedule chỉ PT; client portal không gọi work-schedule', () => {
  const controller = readBackend('work-schedule/work-schedule.controller.ts');
  assert.match(controller, /@Roles\('PT'\)\s*@Get\(\)/);
  assert.equal(controller.includes("@Roles('PT', 'CLIENT')\n  @Get()"), false);

  const appContext = readApp('context/AppContext.jsx');
  const clientBranch = /if \(userObj\.role === "CLIENT"\) \{([\s\S]*?)\n      \}/.exec(
    appContext
  );
  assert.ok(clientBranch, 'Thiếu nhánh refresh CLIENT');
  assert.equal(clientBranch[1].includes('fetchWorkScheduleApi'), false);
  assert.equal(clientBranch[1].includes('storeWorkScheduleData'), false);
  // PT vẫn tải lịch làm việc để quản lý
  assert.match(appContext, /fetchWorkScheduleApi\(\)/);
});

test('AUD-06: bulk seed/reset đã bị vô hiệu hóa ở UI/API; seed fixture có phân loại và invariant', () => {
  const controller = readBackend('clients/clients.controller.ts');
  assert.equal(controller.includes('demo/bulk-seed'), false);
  assert.equal(controller.includes('demo/reset'), false);
  assert.equal(controller.includes('seedBulkClients'), false);
  assert.equal(controller.includes('resetDemoData'), false);

  const api = readApp('services/api.js');
  assert.equal(api.includes('bulkSeedClientsApi'), false);
  assert.equal(api.includes('resetDemoClientsApi'), false);
  assert.equal(api.includes('/clients/demo/'), false);

  const appContext = readApp('context/AppContext.jsx');
  assert.equal(appContext.includes('generateBulkClients'), false);
  assert.equal(appContext.includes('resetDefaultClients'), false);
  assert.equal(appContext.includes('bulkSeedClientsApi'), false);
  assert.equal(appContext.includes('resetDemoClientsApi'), false);

  const clients = readApp('pages/clients.jsx');
  for (const removed of [
    'Tạo 500 học viên mẫu',
    'Khôi phục 5 học viên gốc',
    'handleGenerateBulk',
    'handleResetClients',
  ]) {
    assert.equal(clients.includes(removed), false, `clients.jsx còn UI demo cũ: ${removed}`);
  }

  const seed = readBackend('common/seed-data.ts');
  assert.match(seed, /pickSeedSessionPlan/);
  assert.match(seed, /client\.status === 'Đang tập'/);
  assert.match(seed, /remaining > 0/);
  assert.match(seed, /progressText: `Buổi \$\{client\.packageUsed\}\/\$\{client\.packageTotal\}`/);
  assert.match(seed, /kind: 'INTERNAL_NOTE'/);
  assert.match(seed, /eventType: 'NOTE_CREATED'/);
  assert.match(seed, /zaloRevision: 0/);
  assert.match(seed, /STANDARD_TIME_SLOTS\.includes\(slot\)/);
  assert.match(seed, /getSlotDateRange\(ymd, slot\)\.start\.getTime\(\) > now\.getTime\(\)/);
  assert.equal(seed.includes("2026-10-15"), false);
  assert.equal(seed.includes("2026-10-16"), false);
});

test('AUD-11: backend validate clientId=0/âm, reject empty InBody PATCH, API .env.example an toàn', () => {
  const inbody = readBackend('inbody/inbody.service.ts');
  assert.match(inbody, /clientId !== undefined/);
  assert.match(inbody, /!Number\.isInteger\(clientId\) \|\| clientId < 1/);
  assert.match(inbody, /Object\.keys\(data\)\.length === 0/);
  assert.match(inbody, /Cần cung cấp ít nhất một trường để cập nhật/);

  const interactions = readBackend('interactions/interactions.service.ts');
  assert.match(interactions, /clientId !== undefined/);
  assert.match(interactions, /!Number\.isInteger\(clientId\) \|\| clientId < 1/);

  const envExample = fs.readFileSync(
    path.join(ROOT, 'src', 'backend', '.env.example'),
    'utf8'
  );
  assert.match(envExample, /JWT_SECRET=""/);
  assert.equal(envExample.includes('pt-manager-thesis-secret-change-in-prod'), false);
});
