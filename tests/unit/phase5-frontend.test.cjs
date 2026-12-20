// ============================================================
// Kiểm tra tĩnh Phase 5: frontend CRM/InBody/Dashboard/Portal
// và tối ưu hiển thị lịch sử yêu cầu đổi lịch.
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

test('Mở Zalo tách khỏi xác nhận liên hệ, xác nhận gửi đúng zaloRevision', () => {
  const appContext = readApp('context/AppContext.jsx');
  const openBlock = /const contactClientViaZalo =[\s\S]*?\n  \};/.exec(
    appContext
  );
  assert.ok(openBlock);
  assert.equal(openBlock[0].includes('contactClientZaloApi'), false);
  assert.match(openBlock[0], /zalo\.me/);

  const confirmBlock = /const confirmClientContact = async[\s\S]*?\n  \};/.exec(
    appContext
  );
  assert.ok(confirmBlock);
  assert.match(confirmBlock[0], /contactClientZaloApi\(clientId, zaloRevision\)/);
  assert.match(confirmBlock[0], /error\.status === 409/);
  assert.match(confirmBlock[0], /refreshAllData/);

  const api = readApp('services/api.js');
  assert.match(api, /contactClientZaloApi = \(id, zaloRevision\)/);
  assert.match(api, /JSON\.stringify\(\{ zaloRevision \}\)/);

  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /Xác nhận đã liên hệ/);
  assert.match(clients, /onConfirmContact/);
  assert.match(clients, /formatZaloTimeLabel/);
  assert.match(clients, /Đang chờ liên hệ/);
  assert.match(clients, /Yêu cầu #/);

  const dashboard = readApp('pages/dashboard.jsx');
  assert.match(dashboard, /Xác nhận đã liên hệ/);
  assert.match(dashboard, /Mở Zalo/);
  assert.match(dashboard, /contactRequests/);
  assert.equal(dashboard.includes('Đã liên hệ qua Zalo'), false);
});

test('Dashboard frontend dùng số liệu backend, không hardcode và hiển thị cảnh báo/contact đúng', () => {
  const dashboard = readApp('pages/dashboard.jsx');
  assert.equal(dashboard.includes('value: "28"'), false);
  assert.equal(dashboard.includes('value: "67"'), false);
  assert.equal(dashboard.includes('value: "156"'), false);
  assert.match(dashboard, /dashboard\.inactiveClients/);
  assert.match(dashboard, /dashboard\.contactRequests/);
  assert.match(dashboard, /formatZaloTimeLabel/);
  assert.match(dashboard, /unreadCount/);
});

test('InBody frontend validate 0–100, chặn submit lặp và không tạo dữ liệu giả', () => {
  const progress = readApp('pages/progress.jsx');
  assert.match(progress, /pbf < 0 \|\| pbf > 100/);
  assert.match(progress, /pbf >= 0 && pbf <= 100/);
  assert.match(progress, /isSubmitting/);
  assert.match(progress, /isDeleting/);
  assert.match(progress, /saving/);
  assert.equal(progress.includes('Chưa có nhận xét cho lần đo này.'), false);
});

test('Ghi chú nội bộ hiển thị loại rõ ràng, không tự phân loại log legacy', () => {
  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /getInteractionKindBadge/);
  assert.match(clients, /Ghi chú nội bộ/);
  assert.match(clients, /Yêu cầu liên hệ/);
  assert.match(clients, /Đã xác nhận liên hệ/);
  assert.match(clients, /Hoàn thành buổi tập/);
  assert.match(clients, /Duyệt đổi lịch/);
  assert.match(clients, /Từ chối đổi lịch/);
  assert.match(clients, /Chưa phân loại/);
  assert.match(clients, /isAddingInteraction/);
});

test('Client Portal hiển thị tách biệt còn lại / đã đặt / có thể đặt và buổi quá giờ', () => {
  for (const file of ['pages/client/home.jsx', 'pages/client/profile.jsx']) {
    const content = readApp(file);
    assert.match(content, /scheduledSessions/);
    assert.match(content, /availableToBook/);
    assert.match(content, /PackageSummaryCard/);
    assert.match(content, /scheduledSessions=\{scheduledSessions\}/);
    assert.match(content, /availableToBook=\{availableToBook\}/);
  }
  // Nhãn dùng chung đã được tách sang PackageSummaryCard (refactor UI 1cf04b0)
  const packageSummary = readApp('components/client/package-summary.jsx');
  assert.match(packageSummary, /Buổi còn lại/);
  assert.match(packageSummary, /Đã đặt chưa kết thúc/);
  assert.match(packageSummary, /Có thể đặt thêm/);
  const sessions = readApp('pages/client/sessions.jsx');
  assert.match(sessions, /eligibility\.isOverdue/);
  assert.match(sessions, /Quá giờ chưa ghi nhận kết quả/);
});

test('Lịch sử yêu cầu đổi lịch mặc định thu gọn, ở cuối trang, nút đúng nhãn và không tự mở khi xử lý', () => {
  const workouts = readApp('pages/workouts.jsx');
  assert.match(workouts, /const \[showRequestHistory, setShowRequestHistory\] = useState\(false\)/);
  assert.match(workouts, /Hiển thị lịch sử yêu cầu \(\$\{processedRequests\.length\}\)/);
  assert.match(workouts, /Ẩn lịch sử yêu cầu/);
  assert.match(workouts, /Chưa có yêu cầu đổi lịch nào đã xử lý/);
  assert.match(workouts, /request\.invalidatedAt \|\| request\.updatedAt \|\| request\.createdAt/);
  assert.match(workouts, /REQUEST_STATUS\.APPROVED/);
  assert.match(workouts, /REQUEST_STATUS\.REJECTED/);
  assert.match(workouts, /REQUEST_STATUS\.INVALIDATED/);
  assert.equal(workouts.includes('setShowRequestHistory(true)'), false);

  const pendingIndex = workouts.indexOf('Yêu cầu đổi lịch chờ duyệt');
  const sessionListIndex = workouts.indexOf('{/* Session List - Grouped by Day */}');
  const historyIndex = workouts.indexOf('{/* Lịch sử yêu cầu đổi lịch (mặc định thu gọn, đặt cuối trang) */}');
  assert.ok(pendingIndex > 0);
  assert.ok(sessionListIndex > 0);
  assert.ok(historyIndex > sessionListIndex);
  assert.ok(historyIndex > pendingIndex);
});

test('Backend UC-08/UC-09/UC-10/UC-07 dùng chung logic và không tạo bảng/dependency mới', () => {
  const dashboard = readBackend('dashboard/dashboard.service.ts');
  assert.match(dashboard, /reconcilePendingRescheduleRequests/);
  assert.match(dashboard, /SESSION_STATUS\.CANCELLED/);
  assert.match(dashboard, /client: \{ isArchived: false \}/);
  assert.match(dashboard, /calcInactiveDaysFromWorkout/);
  assert.match(dashboard, /lastWorkoutDate/);
  assert.match(dashboard, /createdAt/);

  const inactive = readBackend('common/inactive-days.ts');
  assert.match(inactive, /getVietnamTodayYmd/);
  assert.match(inactive, /fromPrismaDate/);

  const inbody = readBackend('inbody/inbody.service.ts');
  assert.match(inbody, /Number\.isFinite/);
  assert.match(inbody, /getVietnamTodayYmd/);
  assert.match(inbody, /isArchived/);
  assert.match(inbody, /lockClientRow/);

  const interactions = readBackend('interactions/interactions.service.ts');
  assert.match(interactions, /INTERNAL_NOTE/);
  assert.match(interactions, /NOTE_CREATED/);
  assert.match(interactions, /lockClientRow/);

  const contactDto = readBackend('clients/dto/confirm-client-contact.dto.ts');
  assert.match(contactDto, /zaloRevision/);
});
