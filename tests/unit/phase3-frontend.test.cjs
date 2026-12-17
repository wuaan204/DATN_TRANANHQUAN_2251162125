// ============================================================
// Kiểm tra tĩnh Phase 3 cho Frontend và DTO backend:
// - PT hiển thị đủ 4 trạng thái yêu cầu, lý do từ chối / hết hiệu lực.
// - Lý do từ chối bắt buộc ở cả UI lẫn DTO/service.
// - Học viên không gửi thêm khi đã có PENDING / buổi đã bắt đầu.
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

test('PT hiển thị đủ 4 trạng thái yêu cầu, lý do từ chối và lý do hết hiệu lực', () => {
  const workouts = readApp('pages/workouts.jsx');
  assert.match(workouts, /REQUEST_STATUS\.APPROVED/);
  assert.match(workouts, /REQUEST_STATUS\.REJECTED/);
  assert.match(workouts, /REQUEST_STATUS\.INVALIDATED/);
  assert.match(workouts, /REQUEST_STATUS\.PENDING/);
  assert.match(workouts, /Lý do từ chối/);
  assert.match(workouts, /invalidatedReason/);
  assert.match(workouts, /Không còn hiệu lực/);
  assert.match(workouts, /refreshAllData/);
});

test('PT bắt buộc nhập lý do từ chối và chặn gửi lặp', () => {
  const workouts = readApp('pages/workouts.jsx');
  assert.match(workouts, /if \(!trimmedNote\)/);
  assert.match(workouts, /Vui lòng nhập lý do từ chối/);
  assert.match(workouts, /if \(processingRequestId !== null\) return/);
  assert.match(workouts, /placeholder="Nhập lý do từ chối \(bắt buộc\)"/);
  assert.equal(
    workouts.includes('placeholder="Ghi chú gửi học viên (không bắt buộc)"'),
    false
  );
});

test('Học viên không gửi yêu cầu khi buổi đã bắt đầu hoặc đã có PENDING', () => {
  const clientSessions = readApp('pages/client/sessions.jsx');
  assert.match(clientSessions, /getSessionTimeEligibility/);
  assert.match(clientSessions, /hasPendingRequest/);
  assert.match(clientSessions, /eligibility\.canReschedule/);
  assert.match(clientSessions, /REQUEST_STATUS\.PENDING/);
  assert.match(clientSessions, /REQUEST_STATUS\.REJECTED/);
  assert.match(clientSessions, /REQUEST_STATUS\.APPROVED/);
  assert.match(clientSessions, /REQUEST_STATUS\.INVALIDATED/);
  assert.match(clientSessions, /invalidatedReason/);
  assert.match(clientSessions, /Lý do từ chối/);
  assert.match(clientSessions, /if \(isSubmitting\) return/);
});

test('DTO và service từ chối bắt buộc lý do sau khi trim', () => {
  const dto = readBackend(
    'reschedule-requests/dto/reject-reschedule-request.dto.ts'
  );
  assert.match(dto, /Transform/);
  assert.match(dto, /trim\(\)/);
  assert.match(dto, /IsNotEmpty/);
  const service = readBackend(
    'reschedule-requests/reschedule-requests.service.ts'
  );
  assert.match(service, /const ptNote = \(dto\?\.ptNote \?\? ''\)\.trim\(\)/);
  assert.match(service, /Vui lòng nhập lý do từ chối/);
});
