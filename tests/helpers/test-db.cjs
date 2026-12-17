// ============================================================
// Helper kết nối PostgreSQL test thật cho Phase 1C.
// - Chỉ dùng database test (TEST_DATABASE_URL / .env.test).
// - Fail-closed: từ chối nếu trùng target production/audit hoặc thiếu xác nhận.
// - Không in connection string / credential.
// ============================================================
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const ROOT = path.resolve(__dirname, '..', '..');
const backendRequire = createRequire(path.join(ROOT, 'src', 'backend', 'package.json'));
const { PrismaClient } = backendRequire('@prisma/client');

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx < 1) continue;
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^"(.*)"$/, '$1');
  }
  return out;
}

function targetKey(urlText) {
  try {
    const url = new URL(urlText);
    return `${url.hostname.toLowerCase()}:${url.port || '5432'}/${decodeURIComponent((url.pathname || '').replace(/^\//, ''))}`;
  } catch {
    return null;
  }
}

function loadTestConfig() {
  const fileEnv = parseEnvFile(path.join(ROOT, 'src', 'backend', '.env.test'));
  const url = process.env.TEST_DATABASE_URL || fileEnv.TEST_DATABASE_URL;
  const name = process.env.TEST_DATABASE_NAME || fileEnv.TEST_DATABASE_NAME;
  const confirm = process.env.TEST_DB_CONFIRM || fileEnv.TEST_DB_CONFIRM;

  // Không có cấu hình test -> không lấy DATABASE_URL production làm fallback.
  // Trong CI bắt buộc phải có test DB để không báo pass khi bỏ qua real PostgreSQL suites.
  if (!url && !name && !confirm) {
    if (process.env.CI) {
      throw new Error(
        'CI yêu cầu cấu hình database test (TEST_DATABASE_URL/TEST_DATABASE_NAME/TEST_DB_CONFIRM); không được bỏ qua integration tests.'
      );
    }
    return null;
  }

  if (!url || !name || !confirm) {
    throw new Error('Cấu hình test database không đầy đủ (thiếu URL/NAME/CONFIRM).');
  }
  if (confirm !== 'PT_MANAGER_TEST') {
    throw new Error('TEST_DB_CONFIRM phải là PT_MANAGER_TEST.');
  }
  const testTarget = targetKey(url);
  if (!testTarget || !testTarget.endsWith('/' + name)) {
    throw new Error('TEST_DATABASE_URL không khớp TEST_DATABASE_NAME.');
  }

  const prodEnv = parseEnvFile(path.join(ROOT, 'src', 'backend', '.env'));
  const auditEnv = parseEnvFile(path.join(ROOT, 'src', 'backend', '.env.audit'));
  if (prodEnv.DATABASE_URL && targetKey(prodEnv.DATABASE_URL) === testTarget) {
    throw new Error('Từ chối chạy: TEST_DATABASE_URL trùng database production.');
  }
  if (auditEnv.AUDIT_DATABASE_URL && targetKey(auditEnv.AUDIT_DATABASE_URL) === testTarget) {
    throw new Error('Từ chối chạy: TEST_DATABASE_URL trùng database audit.');
  }

  return { url, name };
}

function createTestPrisma(config) {
  return new PrismaClient({
    datasources: { db: { url: config.url } },
    log: [],
  });
}

async function assertTestDbReady(prisma, config) {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT current_database() AS database_name,
           to_regclass('public."_prisma_migrations"')::text AS migrations_table
  `);
  const row = rows[0];
  if (String(row.database_name) !== config.name) {
    throw new Error('current_database() không khớp TEST_DATABASE_NAME.');
  }
  if (!row.migrations_table) {
    throw new Error('Database test chưa có migration Phase 1B.');
  }
  const migrations = await prisma.$queryRawUnsafe(`
    SELECT count(*)::int AS count
    FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
  `);
  if (Number(migrations[0].count) < 3) {
    throw new Error(
      'Database test chưa áp dụng đủ baseline + additive + Phase 1D migration.'
    );
  }
}

function makeUniquePhone() {
  const suffix = String(Date.now()).slice(-7) + String(Math.floor(Math.random() * 10));
  return ('09' + suffix).slice(0, 10);
}

module.exports = {
  ROOT,
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
};
