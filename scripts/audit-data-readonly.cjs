#!/usr/bin/env node
'use strict';

/**
 * Phase 1A — Audit dữ liệu chỉ đọc cho PT Manager CRM.
 *
 * Nguyên tắc an toàn:
 * - Không đọc src/backend/.env; bắt buộc truyền AUDIT_DATABASE_URL tường minh.
 * - Mở transaction và đặt SET TRANSACTION READ ONLY trước mọi truy vấn.
 * - Chỉ dùng SELECT; không UPDATE/INSERT/DELETE/DDL.
 * - Không in URL/mật khẩu; số điện thoại trong mẫu được che một phần.
 *
 * Cách dùng (bắt buộc xác nhận đúng database audit, tách khỏi DB test/production):
 *   AUDIT_DATABASE_URL="postgresql://..." \
 *   AUDIT_DATABASE_NAME="pt_manager_audit" \
 *   AUDIT_DB_CONFIRM="READ_ONLY_AUDIT" \
 *   node scripts/audit-data-readonly.cjs
 *   node scripts/audit-data-readonly.cjs --help
 */

const path = require('node:path');
const { createRequire } = require('node:module');

const ROOT = path.resolve(__dirname, '..');
const MAX_SAMPLES = 20;
const ACTIVE_SESSION_STATUSES = ['Sắp tới', 'Cần nhắc lịch'];
const VALID_SESSION_STATUSES = [
  'Sắp tới',
  'Cần nhắc lịch',
  'Đã hoàn thành',
  'Đã hủy',
  'Vắng mặt',
];
const VALID_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'INVALIDATED',
];
const STANDARD_TIME_SLOTS = [
  '06:30 - 07:30',
  '07:45 - 08:45',
  '09:00 - 10:00',
  '14:00 - 15:00',
  '16:00 - 17:00',
  '18:00 - 19:00',
  '19:30 - 20:30',
];
const BLOCKED_SLOT_OPTIONS = ['ALL', ...STANDARD_TIME_SLOTS];

function printHelp() {
  console.log(
    [
      'Audit dữ liệu read-only cho PT Manager CRM (Phase 1A).',
      '',
      'Yêu cầu biến môi trường:',
      '  AUDIT_DATABASE_URL   URL PostgreSQL của database audit/bản sao read-only.',
      '  AUDIT_DATABASE_NAME  Tên database phải khớp current_database().',
      '  AUDIT_DB_CONFIRM     Phải đúng giá trị READ_ONLY_AUDIT.',
      'Script không đọc src/backend/.env và không có URL mặc định.',
      '',
      'Cách dùng:',
      '  AUDIT_DATABASE_URL="postgresql://..." \\',
      '  AUDIT_DATABASE_NAME="pt_manager_audit" \\',
      '  AUDIT_DB_CONFIRM="READ_ONLY_AUDIT" \\',
      '  node scripts/audit-data-readonly.cjs',
      '',
      'Không chạy script này với database production hoặc database automated test.',
      'Script chỉ SELECT trong transaction READ ONLY và in báo cáo JSON ra stdout.',
    ].join('\n')
  );
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  printHelp();
  process.exit(0);
}

const databaseUrl = process.env.AUDIT_DATABASE_URL;
if (!databaseUrl) {
  console.error(
    'Thiếu AUDIT_DATABASE_URL. Hãy truyền URL database audit/bản sao read-only tường minh; script không tự đọc .env.'
  );
  process.exit(2);
}
if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) {
  console.error('AUDIT_DATABASE_URL phải là URL PostgreSQL hợp lệ.');
  process.exit(2);
}

const auditDatabaseName = process.env.AUDIT_DATABASE_NAME;
const auditConfirm = process.env.AUDIT_DB_CONFIRM;
if (!auditDatabaseName) {
  console.error('Thiếu AUDIT_DATABASE_NAME (tên database audit phải khớp current_database()).');
  process.exit(2);
}
if (auditConfirm !== 'READ_ONLY_AUDIT') {
  console.error('Thiếu/sai AUDIT_DB_CONFIRM. Phải đặt AUDIT_DB_CONFIRM=READ_ONLY_AUDIT.');
  process.exit(2);
}

function parseDatabaseTarget(urlText) {
  try {
    const parsed = new URL(urlText);
    return {
      host: parsed.hostname.toLowerCase(),
      port: parsed.port || '5432',
      database: decodeURIComponent((parsed.pathname || '').replace(/^\//, '')),
    };
  } catch {
    return null;
  }
}

function sameDatabaseTarget(a, b) {
  if (!a || !b) return false;
  return a.host === b.host && a.port === b.port && a.database === b.database;
}

const auditTarget = parseDatabaseTarget(databaseUrl);
if (!auditTarget || !auditTarget.database) {
  console.error('Không đọc được tên database từ AUDIT_DATABASE_URL.');
  process.exit(2);
}
if (auditTarget.database !== auditDatabaseName) {
  console.error(
    'AUDIT_DATABASE_NAME không khớp tên database trong AUDIT_DATABASE_URL. Dừng trước khi kết nối.'
  );
  process.exit(2);
}
for (const [envName, envValue] of [
  ['DATABASE_URL', process.env.DATABASE_URL],
  ['TEST_DATABASE_URL', process.env.TEST_DATABASE_URL],
]) {
  if (!envValue) continue;
  const otherTarget = parseDatabaseTarget(envValue);
  if (sameDatabaseTarget(auditTarget, otherTarget)) {
    console.error(
      `AUDIT_DATABASE_URL đang trùng database với ${envName}. Dừng để tránh chạy audit nhầm production/database test.`
    );
    process.exit(2);
  }
}

function sanitizeError(message) {
  const text = String(message || '');
  return text
    .replace(/postgres(ql)?:\/\/[^\s"'`]+/gi, '[REDACTED_DB_URL]')
    .replace(/AUDIT_DATABASE_URL\s*=\s*\S+/gi, 'AUDIT_DATABASE_URL=[REDACTED]');
}

function maskPhone(value) {
  const raw = String(value ?? '');
  const compact = raw.replace(/[\s.\-()]/g, '');
  if (!compact) return '(empty)';
  if (compact.length <= 4) return '***' + compact.slice(-2);
  return compact.slice(0, 3) + '***' + compact.slice(-3);
}

// Đề xuất helper Phase 4 (D14): bỏ khoảng trắng/dấu phân cách, +84 -> 0,
// kiểm tra số Việt Nam 10 chữ số bắt đầu bằng 0. Script chỉ audit, không ghi.
function normalizePhone(raw) {
  const original = String(raw ?? '');
  let normalized = original.trim().replace(/[\s.\-()]/g, '');
  if (normalized.startsWith('+84')) {
    normalized = '0' + normalized.slice(3);
  }
  return {
    original,
    normalized,
    valid: /^0\d{9}$/.test(normalized),
    changed: normalized !== original,
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// "DD/MM/YYYY" (cho phép 1-2 chữ số ngày/tháng) -> "YYYY-MM-DD" hoặc null.
function parseDdMmYyyy(value) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  if (!isReal) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function classifyDateLabel(value) {
  const label = String(value ?? '').trim();
  if (!label) return { kind: 'missing', ymd: null };
  if (label === 'Hôm nay' || label === 'Ngày mai') {
    return { kind: 'relative', ymd: null };
  }
  const ymd = parseDdMmYyyy(label);
  return ymd ? { kind: 'concrete', ymd } : { kind: 'invalid', ymd: null };
}

function vnYmdFromDate(value) {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function getVietnamTodayYmd() {
  return vnYmdFromDate(new Date());
}

function addSample(target, item) {
  if (target.length < MAX_SAMPLES) target.push(item);
}

function toNumber(value) {
  if (typeof value === 'bigint') return Number(value);
  return typeof value === 'number' ? value : Number(value ?? 0);
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

const requireFromBackend = createRequire(
  path.join(ROOT, 'src', 'backend', 'package.json')
);

let PrismaClient;
try {
  ({ PrismaClient } = requireFromBackend('@prisma/client'));
} catch (error) {
  console.error(
    'Không nạp được @prisma/client từ src/backend/node_modules. Hãy chạy npm install / prisma generate trong src/backend trước.'
  );
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: { db: { url: databaseUrl } },
  log: [],
});

async function auditWithinReadOnlyTransaction(tx) {
  // Bắt buộc transaction chỉ đọc trước mọi truy vấn; nếu DB từ chối thì dừng.
  await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
  const readOnlyRows = await tx.$queryRawUnsafe(
    `SELECT current_setting('transaction_read_only') AS read_only`
  );
  const readOnlyVerified =
    String(readOnlyRows[0]?.read_only ?? '').toLowerCase() === 'on';
  if (!readOnlyVerified) {
    throw new Error('Không xác minh được transaction_read_only = on; dừng audit.');
  }
  const databaseRows = await tx.$queryRawUnsafe(
    `SELECT current_database() AS database_name`
  );
  const currentDatabaseName = String(databaseRows[0]?.database_name ?? '');
  if (currentDatabaseName !== auditDatabaseName) {
    throw new Error(
      'current_database() không khớp AUDIT_DATABASE_NAME; dừng audit trước khi đọc dữ liệu.'
    );
  }

  const migrationTableRows = await tx.$queryRawUnsafe(
    `SELECT to_regclass('public."_prisma_migrations"')::text AS table_name`
  );
  const migrationTableExists = Boolean(migrationTableRows[0]?.table_name);
  let migrationHistory = {
    tableExists: migrationTableExists,
    count: 0,
    applied: [],
    pendingOrRolledBack: [],
    note: migrationTableExists
      ? 'Đọc từ _prisma_migrations (chỉ SELECT).'
      : 'Không có bảng _prisma_migrations trong schema public.',
  };
  if (migrationTableExists) {
    try {
      const rows = await tx.$queryRawUnsafe(
        `SELECT "migration_name", "started_at", "finished_at", "rolled_back_at", "applied_steps_count"
         FROM "_prisma_migrations"
         ORDER BY "started_at" ASC`
      );
      migrationHistory.count = rows.length;
      migrationHistory.applied = rows
        .filter((row) => row.finished_at && !row.rolled_back_at)
        .map((row) => ({
          name: row.migration_name,
          finishedAt: row.finished_at,
          appliedSteps: toNumber(row.applied_steps_count),
        }));
      migrationHistory.pendingOrRolledBack = rows
        .filter((row) => !row.finished_at || row.rolled_back_at)
        .map((row) => ({
          name: row.migration_name,
          startedAt: row.started_at,
          finishedAt: row.finished_at,
          rolledBackAt: row.rolled_back_at,
        }));
    } catch (error) {
      migrationHistory.error = sanitizeError(error.message);
    }
  }

  const expectedTables = [
    'Client',
    'Session',
    'InBodyRecord',
    'InteractionLog',
    'User',
    'RescheduleRequest',
    'WorkSchedule',
    'BlockedSlot',
  ];
  const tableRows = await tx.$queryRawUnsafe(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const existingTables = tableRows.map((row) => row.table_name);
  const missingTables = expectedTables.filter((name) => !existingTables.includes(name));
  if (missingTables.length > 0) {
    throw new Error(`Thiếu bảng: ${missingTables.join(', ')}`);
  }

  const todayYmd = getVietnamTodayYmd();

  const clients = await tx.$queryRawUnsafe(
    `SELECT "id", "phone", "packageTotal", "packageUsed", "status", "isArchived",
            "lastWorkoutDate", "createdAt", "hasUnreadZalo"
     FROM "Client" ORDER BY "id" ASC`
  );
  const users = await tx.$queryRawUnsafe(
    `SELECT "id", "phone", "role", "clientId" FROM "User" ORDER BY "id" ASC`
  );
  const sessionColumns = await tx.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'Session'`
  );
  const sessionColumnNames = new Set(sessionColumns.map((row) => row.column_name));
  const reminderStatusSelect = sessionColumnNames.has('reminderStatus')
    ? `"reminderStatus"`
    : `NULL::text AS "reminderStatus"`;
  const sessions = await tx.$queryRawUnsafe(
    `SELECT "id", "clientId", "dateLabel", "sessionDate", "time", "status", ${reminderStatusSelect}
     FROM "Session" ORDER BY "id" ASC`
  );
  const requests = await tx.$queryRawUnsafe(
    `SELECT "id", "sessionId", "clientId", "requestedDateLabel", "requestedTime", "status", "reason", "ptNote", "createdAt"
     FROM "RescheduleRequest" ORDER BY "id" ASC`
  );
  const blockedSlots = await tx.$queryRawUnsafe(
    `SELECT "id", "normalizedDate", "time", "reason", "createdAt"
     FROM "BlockedSlot" ORDER BY "id" ASC`
  );
  const workSchedules = await tx.$queryRawUnsafe(
    `SELECT "id", "dayOfWeek", "dayLabel", "isWorking", "activeSlots"
     FROM "WorkSchedule" ORDER BY "dayOfWeek" ASC`
  );
  const interactionColumns = await tx.$queryRawUnsafe(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'InteractionLog'
       AND column_name IN ('kind', 'eventType')`
  );
  const interactionColumnNames = new Set(
    interactionColumns.map((row) => row.column_name)
  );
  const hasInteractionKindColumn = interactionColumnNames.has('kind');
  const hasInteractionEventTypeColumn = interactionColumnNames.has('eventType');
  const inbodyCounts = await tx.$queryRawUnsafe(
    `SELECT
       count(*)::int AS total,
       count(*) FILTER (
         WHERE "weight" IS NULL OR NOT ("weight" > 0)
            OR "weight" = 'NaN'::float8 OR "weight" = 'Infinity'::float8 OR "weight" = '-Infinity'::float8
       )::int AS invalid_weight,
       count(*) FILTER (
         WHERE "bodyFat" IS NULL OR "bodyFat" < 1 OR "bodyFat" > 100
            OR "bodyFat" = 'NaN'::float8 OR "bodyFat" = 'Infinity'::float8 OR "bodyFat" = '-Infinity'::float8
       )::int AS invalid_body_fat,
       count(*) FILTER (
         WHERE "muscleMass" IS NULL OR NOT ("muscleMass" > 0)
            OR "muscleMass" = 'NaN'::float8 OR "muscleMass" = 'Infinity'::float8 OR "muscleMass" = '-Infinity'::float8
       )::int AS invalid_muscle_mass,
       count(*) FILTER (
         WHERE "bmi" IS NULL OR NOT ("bmi" > 0)
            OR "bmi" = 'NaN'::float8 OR "bmi" = 'Infinity'::float8 OR "bmi" = '-Infinity'::float8
       )::int AS invalid_bmi,
       count(*) FILTER (WHERE "measuredAt" IS NULL OR "measuredAt" > NOW())::int AS missing_or_future_measured_at
     FROM "InBodyRecord"`
  );
  const interactionCounts = await tx.$queryRawUnsafe(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE "content" IS NULL OR btrim("content") = '')::int AS blank_content
     FROM "InteractionLog"`
  );
  const sessionDateInfo = await tx.$queryRawUnsafe(
    `SELECT column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'Session' AND column_name IN ('dateLabel', 'sessionDate')`
  );
  const rescheduleDateInfo = await tx.$queryRawUnsafe(
    `SELECT column_name, data_type
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'RescheduleRequest' AND column_name IN ('requestedDateLabel', 'requestedDate')`
  );

  const clientById = new Map(clients.map((client) => [client.id, client]));
  const userByClientId = new Map();
  for (const user of users) {
    if (user.clientId != null) userByClientId.set(user.clientId, user);
  }
  const sessionById = new Map(sessions.map((session) => [session.id, session]));

  // ---------- Phone audit ----------
  const phoneRecords = [
    ...clients.map((client) => ({
      table: 'Client',
      id: client.id,
      clientId: client.id,
      role: null,
      rawPhone: client.phone,
      info: normalizePhone(client.phone),
    })),
    ...users.map((user) => ({
      table: 'User',
      id: user.id,
      clientId: user.clientId,
      role: user.role,
      rawPhone: user.phone,
      info: normalizePhone(user.phone),
    })),
  ];
  const invalidPhones = phoneRecords.filter((record) => !record.info.valid);
  const changedPhones = phoneRecords.filter(
    (record) => record.info.changed && record.info.normalized
  );

  function groupByNormalized(records) {
    const map = new Map();
    for (const record of records) {
      if (!record.info.normalized) continue;
      if (!map.has(record.info.normalized)) map.set(record.info.normalized, []);
      map.get(record.info.normalized).push(record);
    }
    return map;
  }

  const clientPhoneGroups = groupByNormalized(
    phoneRecords.filter((record) => record.table === 'Client')
  );
  const userPhoneGroups = groupByNormalized(
    phoneRecords.filter((record) => record.table === 'User')
  );
  const allPhoneGroups = groupByNormalized(phoneRecords);

  function formatPhoneGroup(group) {
    return {
      maskedNormalized: maskPhone(group[0].info.normalized),
      records: group.map((record) => ({
        table: record.table,
        id: record.id,
        clientId: record.clientId,
        role: record.role,
      })),
    };
  }

  const duplicateClientPhones = [];
  for (const group of clientPhoneGroups.values()) {
    if (group.length > 1) duplicateClientPhones.push(formatPhoneGroup(group));
  }
  const duplicateUserPhones = [];
  for (const group of userPhoneGroups.values()) {
    if (group.length > 1) duplicateUserPhones.push(formatPhoneGroup(group));
  }
  const duplicateCrossTablePhones = [];
  for (const group of allPhoneGroups.values()) {
    const clientRecords = group.filter((record) => record.table === 'Client');
    const userRecords = group.filter((record) => record.table === 'User');
    if (clientRecords.length === 0 || userRecords.length === 0) continue;
    const expectedPair =
      clientRecords.length === 1 &&
      userRecords.length === 1 &&
      userRecords[0].role === 'CLIENT' &&
      userRecords[0].clientId === clientRecords[0].clientId;
    if (!expectedPair) duplicateCrossTablePhones.push(formatPhoneGroup(group));
  }

  const clientsWithoutUser = clients
    .filter((client) => !userByClientId.has(client.id))
    .map((client) => client.id);
  const clientUsersMissingProfile = users
    .filter(
      (user) =>
        user.role === 'CLIENT' &&
        (user.clientId == null || !clientById.has(user.clientId))
    )
    .map((user) => user.id);
  const userRoleProblems = users
    .filter((user) => !['PT', 'CLIENT'].includes(user.role))
    .map((user) => ({ id: user.id, role: user.role }));
  const ptUsersWithClient = users
    .filter((user) => user.role === 'PT' && user.clientId != null)
    .map((user) => ({ id: user.id, clientId: user.clientId }));

  // ---------- Session/date audit ----------
  const sessionStatusCounts = {};
  const invalidSessionStatuses = [];
  const dateAudit = {
    relativeLabelCount: 0,
    concreteLabelCount: 0,
    invalidLabelCount: 0,
    missingLabelCount: 0,
    sessionDatePresentCount: 0,
    sessionDateMissingCount: 0,
    concreteLabelAndSessionDateMatch: 0,
    concreteLabelAndSessionDateMismatch: 0,
    safeConcreteLabelOnly: 0,
    relativeLabelManualReview: 0,
    missingBothDateSources: 0,
    overdueActiveSessionCandidates: 0,
    samples: {
      relativeLabel: [],
      mismatch: [],
      invalidLabel: [],
      missingBoth: [],
      overdueActive: [],
    },
  };

  const activeSlotGroupsByLabel = new Map();
  const activeSlotGroupsBySessionDate = new Map();
  const activeScheduledByClient = new Map();
  const archivedActiveSessions = [];

  for (const session of sessions) {
    sessionStatusCounts[session.status] = (sessionStatusCounts[session.status] || 0) + 1;
    if (!VALID_SESSION_STATUSES.includes(session.status)) {
      invalidSessionStatuses.push({
        id: session.id,
        clientId: session.clientId,
        status: session.status,
      });
    }

    const label = classifyDateLabel(session.dateLabel);
    const sessionDateYmd = vnYmdFromDate(session.sessionDate);
    const hasSessionDate = sessionDateYmd !== null || session.sessionDate != null;

    if (label.kind === 'relative') dateAudit.relativeLabelCount += 1;
    if (label.kind === 'concrete') dateAudit.concreteLabelCount += 1;
    if (label.kind === 'invalid') dateAudit.invalidLabelCount += 1;
    if (label.kind === 'missing') dateAudit.missingLabelCount += 1;
    if (hasSessionDate) dateAudit.sessionDatePresentCount += 1;
    else dateAudit.sessionDateMissingCount += 1;

    if (label.kind === 'concrete' && sessionDateYmd) {
      if (label.ymd === sessionDateYmd) {
        dateAudit.concreteLabelAndSessionDateMatch += 1;
      } else {
        dateAudit.concreteLabelAndSessionDateMismatch += 1;
        addSample(dateAudit.samples.mismatch, {
          id: session.id,
          dateLabel: session.dateLabel,
          sessionDateVn: sessionDateYmd,
        });
      }
    } else if (label.kind === 'concrete' && !sessionDateYmd) {
      dateAudit.safeConcreteLabelOnly += 1;
    }

    if (label.kind === 'relative') {
      dateAudit.relativeLabelManualReview += 1;
      addSample(dateAudit.samples.relativeLabel, {
        id: session.id,
        dateLabel: session.dateLabel,
        sessionDateVn: sessionDateYmd,
      });
    }
    if (
      (label.kind === 'invalid' || label.kind === 'missing') &&
      !hasSessionDate
    ) {
      dateAudit.missingBothDateSources += 1;
      addSample(dateAudit.samples.missingBoth, {
        id: session.id,
        dateLabel: session.dateLabel,
        sessionDate: session.sessionDate,
      });
    }
    if (label.kind === 'invalid') {
      addSample(dateAudit.samples.invalidLabel, {
        id: session.id,
        dateLabel: session.dateLabel,
      });
    }

    const isActive = ACTIVE_SESSION_STATUSES.includes(session.status);
    const effectiveYmd = sessionDateYmd || (label.kind === 'concrete' ? label.ymd : null);

    if (isActive) {
      activeScheduledByClient.set(
        session.clientId,
        (activeScheduledByClient.get(session.clientId) || 0) + 1
      );

      const labelKey = label.kind === 'concrete' ? label.ymd : `label:${String(session.dateLabel ?? '').trim()}`;
      const slotLabelKey = `${labelKey}|${session.time}`;
      if (!activeSlotGroupsByLabel.has(slotLabelKey)) {
        activeSlotGroupsByLabel.set(slotLabelKey, []);
      }
      activeSlotGroupsByLabel.get(slotLabelKey).push(session);

      if (sessionDateYmd) {
        const slotDateKey = `${sessionDateYmd}|${session.time}`;
        if (!activeSlotGroupsBySessionDate.has(slotDateKey)) {
          activeSlotGroupsBySessionDate.set(slotDateKey, []);
        }
        activeSlotGroupsBySessionDate.get(slotDateKey).push(session);
      }

      if (effectiveYmd && effectiveYmd < todayYmd) {
        dateAudit.overdueActiveSessionCandidates += 1;
        addSample(dateAudit.samples.overdueActive, {
          id: session.id,
          clientId: session.clientId,
          effectiveDate: effectiveYmd,
          time: session.time,
          status: session.status,
        });
      }

      const client = clientById.get(session.clientId);
      if (client?.isArchived) {
        archivedActiveSessions.push({
          sessionId: session.id,
          clientId: session.clientId,
          status: session.status,
          time: session.time,
        });
      }
    }
  }

  function duplicateActiveSlotGroups(map, label) {
    const output = [];
    for (const [key, group] of map.entries()) {
      if (group.length > 1) {
        output.push({
          key,
          count: group.length,
          sessionIds: group.map((session) => session.id),
          clients: uniqueSorted(group.map((session) => session.clientId)),
          statuses: [...new Set(group.map((session) => session.status))],
        });
      }
    }
    return { label, count: output.length, groups: output };
  }

  // ---------- Package/client audit ----------
  const packageIssues = [];
  const packageAvailableNegative = [];
  const clientStatusCounts = {};
  const invalidClientStatuses = [];
  const archivedClientsWithActiveSessions = archivedActiveSessions.map((item) => item.clientId);
  const archivedClientIds = uniqueSorted(archivedClientsWithActiveSessions);

  for (const client of clients) {
    clientStatusCounts[client.status] = (clientStatusCounts[client.status] || 0) + 1;
    if (!['Đang tập', 'Tạm nghỉ', 'Hết hạn'].includes(client.status)) {
      invalidClientStatuses.push({ id: client.id, status: client.status });
    }
    if (
      !Number.isInteger(client.packageTotal) ||
      !Number.isInteger(client.packageUsed) ||
      client.packageTotal < 1 ||
      client.packageUsed < 0 ||
      client.packageUsed > client.packageTotal
    ) {
      addSample(packageIssues, {
        id: client.id,
        packageTotal: client.packageTotal,
        packageUsed: client.packageUsed,
      });
    }
    const activeScheduled = activeScheduledByClient.get(client.id) || 0;
    const availableToBook =
      Number(client.packageTotal) - Number(client.packageUsed) - activeScheduled;
    if (availableToBook < 0) {
      addSample(packageAvailableNegative, {
        id: client.id,
        packageTotal: client.packageTotal,
        packageUsed: client.packageUsed,
        activeScheduled,
        availableToBook,
      });
    }
    if (client.isArchived) {
      // Theo dõi riêng ở phần request bên dưới.
    }
  }

  // ---------- Reschedule request audit ----------
  const requestStatusCounts = {};
  const invalidRequestStatuses = [];
  const pendingBySession = new Map();
  const pendingDateAudit = {
    totalPending: 0,
    concreteLabelCount: 0,
    relativeLabelCount: 0,
    invalidLabelCount: 0,
    concretePastCount: 0,
    samples: {
      relative: [],
      invalid: [],
      past: [],
      mismatchClientSession: [],
      invalidSession: [],
      archivedClient: [],
      duplicates: [],
    },
  };

  for (const request of requests) {
    requestStatusCounts[request.status] = (requestStatusCounts[request.status] || 0) + 1;
    if (!VALID_REQUEST_STATUSES.includes(request.status)) {
      invalidRequestStatuses.push({
        id: request.id,
        status: request.status,
        sessionId: request.sessionId,
      });
    }
    if (request.status !== 'PENDING') continue;
    pendingDateAudit.totalPending += 1;

    const session = sessionById.get(request.sessionId);
    const client = clientById.get(request.clientId);
    if (session && session.clientId !== request.clientId) {
      addSample(pendingDateAudit.samples.mismatchClientSession, {
        requestId: request.id,
        requestClientId: request.clientId,
        sessionClientId: session.clientId,
        sessionId: request.sessionId,
      });
    }
    if (!session || !ACTIVE_SESSION_STATUSES.includes(session.status)) {
      addSample(pendingDateAudit.samples.invalidSession, {
        requestId: request.id,
        sessionId: request.sessionId,
        sessionStatus: session ? session.status : 'MISSING',
      });
    }
    if (client?.isArchived) {
      addSample(pendingDateAudit.samples.archivedClient, {
        requestId: request.id,
        clientId: request.clientId,
        sessionId: request.sessionId,
      });
    }

    const label = classifyDateLabel(request.requestedDateLabel);
    if (label.kind === 'concrete') {
      pendingDateAudit.concreteLabelCount += 1;
      if (label.ymd < todayYmd) {
        pendingDateAudit.concretePastCount += 1;
        addSample(pendingDateAudit.samples.past, {
          requestId: request.id,
          requestedDate: label.ymd,
          requestedTime: request.requestedTime,
        });
      }
    } else if (label.kind === 'relative') {
      pendingDateAudit.relativeLabelCount += 1;
      addSample(pendingDateAudit.samples.relative, {
        requestId: request.id,
        requestedDateLabel: request.requestedDateLabel,
        requestedTime: request.requestedTime,
      });
    } else {
      pendingDateAudit.invalidLabelCount += 1;
      addSample(pendingDateAudit.samples.invalid, {
        requestId: request.id,
        requestedDateLabel: request.requestedDateLabel,
      });
    }

    if (!pendingBySession.has(request.sessionId)) {
      pendingBySession.set(request.sessionId, []);
    }
    pendingBySession.get(request.sessionId).push(request.id);
  }

  const duplicatePendingBySession = [];
  for (const [sessionId, requestIds] of pendingBySession.entries()) {
    if (requestIds.length > 1) {
      duplicatePendingBySession.push({ sessionId, requestIds, count: requestIds.length });
    }
  }
  if (duplicatePendingBySession.length > 0) {
    pendingDateAudit.samples.duplicates = duplicatePendingBySession.slice(0, MAX_SAMPLES);
  }

  // ---------- BlockedSlot audit ----------
  const blockedDateInvalid = [];
  const blockedExactGroups = new Map();
  const blockedByDate = new Map();
  const blockedInvalidTime = [];
  for (const slot of blockedSlots) {
    const ymd = parseDdMmYyyy(slot.normalizedDate);
    if (!ymd) {
      blockedDateInvalid.push({
        id: slot.id,
        normalizedDate: slot.normalizedDate,
        time: slot.time,
      });
    }
    if (!BLOCKED_SLOT_OPTIONS.includes(slot.time)) {
      blockedInvalidTime.push({ id: slot.id, time: slot.time });
    }
    const exactKey = `${String(slot.normalizedDate ?? '').trim()}|${slot.time}`;
    if (!blockedExactGroups.has(exactKey)) blockedExactGroups.set(exactKey, []);
    blockedExactGroups.get(exactKey).push(slot.id);
    const dateKey = String(slot.normalizedDate ?? '').trim();
    if (!blockedByDate.has(dateKey)) blockedByDate.set(dateKey, []);
    blockedByDate.get(dateKey).push(slot);
  }
  const blockedDuplicateExact = [];
  for (const [key, ids] of blockedExactGroups.entries()) {
    if (ids.length > 1) blockedDuplicateExact.push({ key, ids });
  }
  const blockedAllVsSlotConflicts = [];
  for (const [dateKey, slots] of blockedByDate.entries()) {
    const hasAll = slots.some((slot) => slot.time === 'ALL');
    const specific = slots.filter((slot) => slot.time !== 'ALL');
    if (hasAll && specific.length > 0) {
      blockedAllVsSlotConflicts.push({
        normalizedDate: dateKey,
        allIds: slots.filter((slot) => slot.time === 'ALL').map((slot) => slot.id),
        specificIds: specific.map((slot) => slot.id),
        specificTimes: specific.map((slot) => slot.time),
      });
    }
  }

  // ---------- WorkSchedule audit ----------
  const workScheduleAudit = {
    rowCount: workSchedules.length,
    missingDays: [],
    duplicateDays: [],
    invalidDays: [],
    invalidSlots: [],
    duplicateSlots: [],
    inactiveDayWithSlots: [],
  };
  const dayCounts = new Map();
  for (const row of workSchedules) {
    dayCounts.set(row.dayOfWeek, (dayCounts.get(row.dayOfWeek) || 0) + 1);
    if (!Number.isInteger(row.dayOfWeek) || row.dayOfWeek < 0 || row.dayOfWeek > 6) {
      workScheduleAudit.invalidDays.push({ id: row.id, dayOfWeek: row.dayOfWeek });
    }
    const slots = Array.isArray(row.activeSlots) ? row.activeSlots : [];
    const invalid = slots.filter((slot) => !STANDARD_TIME_SLOTS.includes(slot));
    if (invalid.length > 0) {
      workScheduleAudit.invalidSlots.push({ id: row.id, dayOfWeek: row.dayOfWeek, slots: invalid });
    }
    const dup = slots.filter((slot, index) => slots.indexOf(slot) !== index);
    if (dup.length > 0) {
      workScheduleAudit.duplicateSlots.push({
        id: row.id,
        dayOfWeek: row.dayOfWeek,
        duplicateSlots: [...new Set(dup)],
      });
    }
    if (!row.isWorking && slots.length > 0) {
      workScheduleAudit.inactiveDayWithSlots.push({
        id: row.id,
        dayOfWeek: row.dayOfWeek,
        slots,
      });
    }
  }
  for (let day = 0; day <= 6; day += 1) {
    if (!dayCounts.has(day)) workScheduleAudit.missingDays.push(day);
    if ((dayCounts.get(day) || 0) > 1) {
      workScheduleAudit.duplicateDays.push({ dayOfWeek: day, count: dayCounts.get(day) });
    }
  }

  // ---------- InBody / interactions summary ----------
  const inbody = inbodyCounts[0] || {};
  const interactions = interactionCounts[0] || {};

  return {
    generatedAt: new Date().toISOString(),
    mode: 'READ_ONLY',
    safety: {
      explicitDatabaseUrlFromEnv: true,
      databaseNameConfirmed: true,
      transactionReadOnlyVerified: readOnlyVerified,
      queryType: 'SELECT_ONLY',
    },
    schemaSnapshot: {
      sessionDateColumns: sessionDateInfo,
      rescheduleDateColumns: rescheduleDateInfo,
      interactionKindColumnExists: hasInteractionKindColumn,
      interactionEventTypeColumnExists: hasInteractionEventTypeColumn,
    },
    migrationHistory,
    summary: {
      clientCount: clients.length,
      archivedClientCount: clients.filter((client) => client.isArchived).length,
      userCount: users.length,
      sessionCount: sessions.length,
      rescheduleRequestCount: requests.length,
      pendingRescheduleCount: requests.filter((request) => request.status === 'PENDING').length,
      blockedSlotCount: blockedSlots.length,
      workScheduleCount: workSchedules.length,
      inBodyRecordCount: toNumber(inbody.total || 0),
      interactionLogCount: toNumber(interactions.total || 0),
      todayVietnam: todayYmd,
    },
    findings: {
      phones: {
        invalidCount: invalidPhones.length,
        invalidSamples: invalidPhones.slice(0, MAX_SAMPLES).map((record) => ({
          table: record.table,
          id: record.id,
          maskedPhone: maskPhone(record.rawPhone),
          normalizedCandidate: record.info.normalized,
        })),
        needsNormalizationCount: changedPhones.length,
        needsNormalizationSamples: changedPhones.slice(0, MAX_SAMPLES).map((record) => ({
          table: record.table,
          id: record.id,
          maskedOriginal: maskPhone(record.rawPhone),
          maskedNormalized: maskPhone(record.info.normalized),
        })),
        duplicateInClientCount: duplicateClientPhones.length,
        duplicateInClientSamples: duplicateClientPhones.slice(0, MAX_SAMPLES),
        duplicateInUserCount: duplicateUserPhones.length,
        duplicateInUserSamples: duplicateUserPhones.slice(0, MAX_SAMPLES),
        crossTableDuplicateCount: duplicateCrossTablePhones.length,
        crossTableDuplicateSamples: duplicateCrossTablePhones.slice(0, MAX_SAMPLES),
        clientsWithoutUserCount: clientsWithoutUser.length,
        clientsWithoutUserIds: clientsWithoutUser.slice(0, MAX_SAMPLES),
        clientUsersMissingProfileCount: clientUsersMissingProfile.length,
        clientUsersMissingProfileIds: clientUsersMissingProfile.slice(0, MAX_SAMPLES),
        invalidUserRoleCount: userRoleProblems.length,
        invalidUserRoleSamples: userRoleProblems.slice(0, MAX_SAMPLES),
        ptUsersWithClientCount: ptUsersWithClient.length,
        ptUsersWithClientSamples: ptUsersWithClient.slice(0, MAX_SAMPLES),
      },
      sessions: {
        statusCounts: sessionStatusCounts,
        legacyCanNhacLichCount: sessionStatusCounts['Cần nhắc lịch'] || 0,
        invalidStatusCount: invalidSessionStatuses.length,
        invalidStatusSamples: invalidSessionStatuses.slice(0, MAX_SAMPLES),
        dateAudit,
        duplicateActiveSlotByLabel: duplicateActiveSlotGroups(
          activeSlotGroupsByLabel,
          'dateLabelHoacTuongDoi+time'
        ),
        duplicateActiveSlotBySessionDate: duplicateActiveSlotGroups(
          activeSlotGroupsBySessionDate,
          'sessionDate+time'
        ),
        archivedClientsWithActiveSessionsCount: archivedClientIds.length,
        archivedClientsWithActiveSessions: archivedActiveSessions.slice(0, MAX_SAMPLES),
      },
      packages: {
        issueCount: packageIssues.length,
        issueSamples: packageIssues,
        availableToBookNegativeCount: packageAvailableNegative.length,
        availableToBookNegativeSamples: packageAvailableNegative,
        clientStatusCounts,
        invalidClientStatusCount: invalidClientStatuses.length,
        invalidClientStatusSamples: invalidClientStatuses.slice(0, MAX_SAMPLES),
      },
      rescheduleRequests: {
        statusCounts: requestStatusCounts,
        invalidStatusCount: invalidRequestStatuses.length,
        invalidStatusSamples: invalidRequestStatuses.slice(0, MAX_SAMPLES),
        duplicatePendingBySessionCount: duplicatePendingBySession.length,
        duplicatePendingBySessionSamples: duplicatePendingBySession.slice(0, MAX_SAMPLES),
        pendingAudit: pendingDateAudit,
        legacyPendingMissingBaselineNote:
          'Schema hiện tại chưa có snapshot buổi gốc; mọi yêu cầu PENDING cũ cần được rà soát trước khi bật kiểm tra baseline.',
      },
      blockedSlots: {
        invalidDateCount: blockedDateInvalid.length,
        invalidDateSamples: blockedDateInvalid.slice(0, MAX_SAMPLES),
        invalidTimeCount: blockedInvalidTime.length,
        invalidTimeSamples: blockedInvalidTime.slice(0, MAX_SAMPLES),
        duplicateExactCount: blockedDuplicateExact.length,
        duplicateExactSamples: blockedDuplicateExact.slice(0, MAX_SAMPLES),
        allVsSlotConflictCount: blockedAllVsSlotConflicts.length,
        allVsSlotConflictSamples: blockedAllVsSlotConflicts.slice(0, MAX_SAMPLES),
      },
      workSchedules: workScheduleAudit,
      inbody: {
        invalidWeightCount: toNumber(inbody.invalid_weight || 0),
        invalidBodyFatCount: toNumber(inbody.invalid_body_fat || 0),
        invalidMuscleMassCount: toNumber(inbody.invalid_muscle_mass || 0),
        invalidBmiCount: toNumber(inbody.invalid_bmi || 0),
        missingOrFutureMeasuredAtCount: toNumber(inbody.missing_or_future_measured_at || 0),
      },
      interactions: {
        total: toNumber(interactions.total || 0),
        blankContentCount: toNumber(interactions.blank_content || 0),
        kindColumnExists: hasInteractionKindColumn,
        eventTypeColumnExists: hasInteractionEventTypeColumn,
        legacyKindNote:
          'Không suy đoán kind/eventType cho bản ghi cũ; để NULL cho tới khi có quyết định xử lý dữ liệu lịch sử.',
      },
    },
  };
}

async function main() {
  let result;
  try {
    result = await prisma.$transaction(
      async (tx) => auditWithinReadOnlyTransaction(tx),
      { timeout: 120000, maxWait: 10000 }
    );
  } finally {
    await prisma.$disconnect();
  }
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error('Audit thất bại:', sanitizeError(error && error.message ? error.message : error));
  process.exit(1);
});
