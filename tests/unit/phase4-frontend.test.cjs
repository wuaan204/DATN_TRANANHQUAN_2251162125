// ============================================================
// Kiểm tra tĩnh Phase 4: frontend auth/client management + backend guards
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

test('Frontend hiển thị mật khẩu khởi tạo một lần, hỗ trợ sao chép, không lưu persistent storage', () => {
  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /createdAccount/);
  assert.match(clients, /initialPassword/);
  assert.match(clients, /handleCopyAccount/);
  assert.match(clients, /navigator\.clipboard/);
  assert.match(clients, /chỉ hiển thị một lần/i);
  assert.match(clients, /Sao chép/);
  assert.equal(clients.includes('mật khẩu mặc định: 123456'), false);
  assert.equal(clients.includes('handleAddSession'), false);
  assert.equal(clients.includes('handleRenewPackage'), false);
  assert.equal(clients.includes('localStorage'), false);
  assert.equal(clients.includes('sessionStorage'), false);
});

test('Frontend gia hạn gói riêng và không còn sửa trực tiếp packageTotal/packageUsed', () => {
  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /renewClientPackage/);
  assert.match(clients, /handleRenewSubmit/);
  assert.match(clients, /Tổng sau gia hạn/);
  assert.equal(clients.includes('editForm.packageTotal'), false);
  assert.equal(clients.includes('editForm.packageUsed'), false);
  assert.equal(clients.includes('packageTotal,') && clients.includes('packageUsed,'), false);
  assert.equal(clients.includes('updateClient(client.id, { packageUsed'), false);

  const appContext = readApp('context/AppContext.jsx');
  const updateFieldsBlock = /const CLIENT_UPDATE_FIELDS = \[([\s\S]*?)\];/.exec(
    appContext
  );
  assert.ok(updateFieldsBlock);
  assert.equal(updateFieldsBlock[1].includes('packageTotal'), false);
  assert.equal(updateFieldsBlock[1].includes('packageUsed'), false);
  assert.match(appContext, /renewClientPackageApi\(id, additionalSessions\)/);
  assert.match(appContext, /initialPassword: created\.initialPassword/);
  const addClientBlock = /const addClient = async[\s\S]*?\n  \};/.exec(appContext);
  assert.ok(addClientBlock);
  assert.equal(addClientBlock[0].includes('packageUsed:'), false);
  assert.equal(addClientBlock[0].includes('status:'), false);

  const api = readApp('services/api.js');
  assert.match(api, /renewClientPackageApi/);
  assert.match(api, /additionalSessions/);
  assert.match(api, /\/clients\/\$\{id\}\/renew/);
  assert.match(api, /error\.status = response\.status/);
  assert.match(api, /error\.data = data/);
});

test('Frontend hiển thị lỗi buổi cần xử lý trước khi lưu trữ và chặn submit lặp', () => {
  const clients = readApp('pages/clients.jsx');
  assert.match(clients, /archiveAffectedSessions/);
  assert.match(clients, /affectedSessions/);
  assert.match(clients, /Buổi tập cần xử lý trước khi lưu trữ/);
  assert.match(clients, /isArchiving/);
  assert.match(clients, /Đang lưu trữ/);
  assert.match(clients, /isSubmitting/);
  assert.match(clients, /isRenewing/);
  assert.match(clients, /isSavingProfile/);
});

test('Backend dùng shared phone helper, mật khẩu random an toàn và guard kiểm tra DB', () => {
  const phone = readBackend('common/phone.ts');
  assert.match(phone, /\+84/);
  assert.match(phone, /replace\(\/\[\\s\.-\]\/g/);

  const password = readBackend('common/password.ts');
  assert.match(password, /randomInt/);
  assert.match(password, /node:crypto/);

  const authModule = readBackend('auth/auth.module.ts');
  assert.match(authModule, /resolveJwtSecret/);
  assert.match(authModule, /JWT_SECRET chưa được cấu hình hợp lệ/);
  assert.equal(authModule.includes("|| DEFAULT_JWT_SECRET"), false);
  assert.equal(authModule.includes("|| 'pt-manager-thesis"), false);

  const guard = readBackend('auth/jwt-auth.guard.ts');
  assert.match(guard, /this\.prisma\.user\.findUnique/);
  assert.match(guard, /isArchived/);
  assert.match(guard, /INVALID_SESSION_MESSAGE/);

  const authService = readBackend('auth/auth.service.ts');
  assert.match(authService, /normalizePhone/);
  assert.match(authService, /INVALID_CREDENTIALS_MESSAGE/);
  assert.match(authService, /include: \{ client: true \}/);

  const updateDto = readBackend('clients/dto/update-client.dto.ts').replace(
    /\/\/.*$/gm,
    ''
  );
  assert.equal(updateDto.includes('packageTotal'), false);
  assert.equal(updateDto.includes('packageUsed'), false);
  assert.equal(updateDto.includes('isArchived'), false);
  assert.equal(updateDto.includes('passwordHash'), false);
});
