// ============================================================
// Phase 1D — Constraint tests trực tiếp trên PostgreSQL TEST.
// Mục tiêu: xác minh constraint/index thực sự tồn tại và chặn dữ liệu sai.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 1D PostgreSQL constraint tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const NOTE_PREFIX = 'PHASE1D_CONSTRAINT_TEST';
  const BLOCK_REASON_PREFIX = 'PHASE1D_TEST_BLOCK';
  let prisma;
  let client;

  const slotTime = '06:30 - 07:30';

  function date(day) {
    return new Date(Date.UTC(2030, 0, day));
  }

  async function expectRejected(fn) {
    let error = null;
    try {
      await fn();
    } catch (caught) {
      error = caught;
    }
    assert.ok(error, 'Thao tác phải bị PostgreSQL từ chối');
    return error;
  }

  async function createValidClient(suffix, extra = {}) {
    return prisma.client.create({
      data: {
        name: `Phase 1D ${suffix}`,
        phone: makeUniquePhone(),
        goal: 'Kiểm thử constraint',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...extra,
      },
    });
  }

  async function createSession(clientId, day, extra = {}) {
    const d = date(day);
    return prisma.session.create({
      data: {
        clientId,
        dateLabel: `${String(day).padStart(2, '0')}/01/2030`,
        sessionDateCanonical: d,
        time: slotTime,
        workoutType: 'Phase 1D test',
        ...extra,
      },
    });
  }

  async function createRequest(clientId, sessionId, day, extra = {}) {
    const d = date(day);
    return prisma.rescheduleRequest.create({
      data: {
        sessionId,
        clientId,
        requestedDateLabel: `${String(day).padStart(2, '0')}/01/2030`,
        requestedDate: d,
        requestedTime: slotTime,
        originalSessionDate: d,
        originalTime: slotTime,
        reason: 'Phase 1D test',
        status: 'PENDING',
        ...extra,
      },
    });
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    await prisma.blockedSlot.deleteMany({
      where: { reason: { startsWith: BLOCK_REASON_PREFIX } },
    });
    client = await createValidClient('MAIN');
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prisma.blockedSlot
        .deleteMany({ where: { reason: { startsWith: BLOCK_REASON_PREFIX } } })
        .catch(() => {});
      await prisma.$disconnect();
    }
  });

  test('Catalog PostgreSQL có đủ CHECK constraint, partial unique index và NOT NULL', async () => {
    const constraints = await prisma.$queryRawUnsafe(`
      SELECT conname FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace
        AND conname IN (
          'Session_status_allowed', 'Session_reminder_status_allowed',
          'RescheduleRequest_status_allowed',
          'Client_package_total_positive', 'Client_package_used_nonnegative',
          'Client_package_used_not_over_total', 'Client_zalo_revision_nonnegative',
          'BlockedSlot_time_allowed',
          'InteractionLog_kind_allowed', 'InteractionLog_event_type_allowed',
          'InteractionLog_kind_event_pair'
        )
      ORDER BY conname
    `);
    const names = constraints.map((row) => row.conname);
    for (const required of [
      'Session_status_allowed',
      'Session_reminder_status_allowed',
      'RescheduleRequest_status_allowed',
      'Client_package_total_positive',
      'Client_package_used_nonnegative',
      'Client_package_used_not_over_total',
      'Client_zalo_revision_nonnegative',
      'BlockedSlot_time_allowed',
      'InteractionLog_kind_allowed',
      'InteractionLog_event_type_allowed',
      'InteractionLog_kind_event_pair',
    ]) {
      assert.ok(names.includes(required), `Thiếu constraint ${required}`);
    }

    const indexes = await prisma.$queryRawUnsafe(`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'Session_active_slot_unique',
          'RescheduleRequest_one_pending_per_session',
          'BlockedSlot_blockedDate_time_key'
        )
    `);
    for (const required of [
      'Session_active_slot_unique',
      'RescheduleRequest_one_pending_per_session',
      'BlockedSlot_blockedDate_time_key',
    ]) {
      const found = indexes.find((item) => item.indexname === required);
      assert.ok(found, `Thiếu index ${required}`);
    }
    const activeSlotIndex = indexes.find(
      (item) => item.indexname === 'Session_active_slot_unique'
    );
    assert.match(activeSlotIndex.indexdef, /WHERE.*Sắp tới/);
    const pendingIndex = indexes.find(
      (item) => item.indexname === 'RescheduleRequest_one_pending_per_session'
    );
    assert.match(pendingIndex.indexdef, /WHERE.*PENDING/);

    const columns = await prisma.$queryRawUnsafe(`
      SELECT table_name, column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN (
          ('Session', 'sessionDateCanonical'),
          ('RescheduleRequest', 'requestedDate'),
          ('RescheduleRequest', 'originalSessionDate'),
          ('RescheduleRequest', 'originalTime'),
          ('BlockedSlot', 'blockedDate')
        )
    `);
    const expectedColumns = [
      'Session.sessionDateCanonical',
      'RescheduleRequest.requestedDate',
      'RescheduleRequest.originalSessionDate',
      'RescheduleRequest.originalTime',
      'BlockedSlot.blockedDate',
    ];
    for (const required of expectedColumns) {
      const [table, column] = required.split('.');
      const found = columns.find(
        (row) => row.table_name === table && row.column_name === column
      );
      assert.ok(found, `Thiếu cột ${required}`);
      assert.equal(found.is_nullable, 'NO', `${required} phải NOT NULL`);
    }
  });

  test('Hai buổi Sắp tới cùng ngày + khung giờ: chỉ một bản ghi được phép', async () => {
    const first = await createSession(client.id, 10);
    await expectRejected(() => createSession(client.id, 10));
    const count = await prisma.session.count({
      where: {
        sessionDateCanonical: date(10),
        time: slotTime,
        status: 'Sắp tới',
      },
    });
    assert.equal(count, 1);
    assert.ok(first.id);
  });

  test('Hai buổi khác ngày nhưng cùng khung giờ được phép tồn tại', async () => {
    const a = await createSession(client.id, 11);
    const b = await createSession(client.id, 12);
    assert.notEqual(a.id, b.id);
  });

  test('Buổi đã hủy và buổi Sắp tới cùng khung giờ không bị chặn sai', async () => {
    const cancelled = await createSession(client.id, 13, {
      status: 'Đã hủy',
    });
    const scheduled = await createSession(client.id, 13, {
      status: 'Sắp tới',
    });
    assert.equal(cancelled.status, 'Đã hủy');
    assert.equal(scheduled.status, 'Sắp tới');
    // Có thể có nhiều buổi đã hủy/kết thúc cùng khung giờ lịch sử.
    const anotherCancelled = await createSession(client.id, 13, {
      status: 'Đã hủy',
    });
    assert.ok(anotherCancelled.id);
  });

  test('Hai yêu cầu PENDING trên cùng buổi: chỉ một yêu cầu được phép', async () => {
    const session = await createSession(client.id, 14);
    await createRequest(client.id, session.id, 15);
    await expectRejected(() =>
      createRequest(client.id, session.id, 16)
    );
    const count = await prisma.rescheduleRequest.count({
      where: { sessionId: session.id, status: 'PENDING' },
    });
    assert.equal(count, 1);
  });

  test('Nhiều yêu cầu lịch sử APPROVED/REJECTED/INVALIDATED của cùng buổi được phép', async () => {
    const session = await createSession(client.id, 17);
    const approved = await createRequest(client.id, session.id, 18, {
      status: 'APPROVED',
    });
    const rejected = await createRequest(client.id, session.id, 19, {
      status: 'REJECTED',
    });
    const invalidated = await createRequest(client.id, session.id, 20, {
      status: 'INVALIDATED',
    });
    assert.equal(approved.status, 'APPROVED');
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(invalidated.status, 'INVALIDATED');
  });

  test('CHECK constraint gói tập Client từ chối dữ liệu không hợp lệ', async () => {
    await expectRejected(() =>
      prisma.client.create({
        data: {
          name: 'Over used',
          phone: makeUniquePhone(),
          goal: 'x',
          packageTotal: 5,
          packageUsed: 6,
          status: 'Đang tập',
          note: `${NOTE_PREFIX}_OVER_USED`,
        },
      })
    );
    await expectRejected(() =>
      prisma.client.create({
        data: {
          name: 'Negative used',
          phone: makeUniquePhone(),
          goal: 'x',
          packageTotal: 5,
          packageUsed: -1,
          status: 'Đang tập',
          note: `${NOTE_PREFIX}_NEG_USED`,
        },
      })
    );
    for (const invalidTotal of [0, -2]) {
      await expectRejected(() =>
        prisma.client.create({
          data: {
            name: 'Invalid total',
            phone: makeUniquePhone(),
            goal: 'x',
            packageTotal: invalidTotal,
            packageUsed: 0,
            status: 'Đang tập',
            note: `${NOTE_PREFIX}_BAD_TOTAL`,
          },
        })
      );
    }
    await expectRejected(() =>
      prisma.client.update({
        where: { id: client.id },
        data: { zaloRevision: -1 },
      })
    );
    const badRows = await prisma.client.count({
      where: { note: { startsWith: `${NOTE_PREFIX}_` } },
    });
    // Chỉ còn client MAIN/PKG hợp lệ (các attempt trên phải bị DB từ chối).
    assert.ok(badRows >= 1);
  });

  test('CHECK constraint trạng thái Session/Reminder/Request từ chối giá trị không hợp lệ', async () => {
    await expectRejected(() =>
      createSession(client.id, 21, { status: 'Cần nhắc lịch' })
    );
    await expectRejected(() =>
      createSession(client.id, 21, { reminderStatus: 'Không hợp lệ' })
    );

    const session = await createSession(client.id, 22);
    await expectRejected(() =>
      createRequest(client.id, session.id, 23, { status: 'UNKNOWN' })
    );
  });

  test('BlockedSlot unique theo blockedDate + time nhưng vẫn cho phép ALL + từng khung', async () => {
    const blockedDate = date(24);
    const first = await prisma.blockedSlot.create({
      data: {
        normalizedDate: '24/01/2030',
        blockedDate,
        time: 'ALL',
        reason: `${BLOCK_REASON_PREFIX}_ALL`,
      },
    });
    // Cố tình dùng normalizedDate khác để chứng minh unique canonical chặn thật.
    await expectRejected(() =>
      prisma.blockedSlot.create({
        data: {
          normalizedDate: '24/01/2030-copy',
          blockedDate,
          time: 'ALL',
          reason: `${BLOCK_REASON_PREFIX}_DUP`,
        },
      })
    );
    const specific = await prisma.blockedSlot.create({
      data: {
        normalizedDate: '24/01/2030',
        blockedDate,
        time: '06:30 - 07:30',
        reason: `${BLOCK_REASON_PREFIX}_SLOT`,
      },
    });
    assert.ok(first.id);
    assert.ok(specific.id);
  });

  test('Trường canonical NOT NULL từ chối NULL ở mức database', async () => {
    await expectRejected(() =>
      prisma.$executeRawUnsafe(
        `INSERT INTO "Session" ("clientId", "dateLabel", "time", "workoutType", "updatedAt")
         VALUES ($1, 'x', '06:30 - 07:30', 'x', NOW())`,
        client.id
      )
    );

    const session = await createSession(client.id, 25);
    await expectRejected(() =>
      prisma.$executeRawUnsafe(
        `INSERT INTO "RescheduleRequest"
           ("sessionId", "clientId", "requestedDateLabel", "requestedTime", "updatedAt")
         VALUES ($1, $2, 'x', '06:30 - 07:30', NOW())`,
        session.id,
        client.id
      )
    );

    await expectRejected(() =>
      prisma.$executeRawUnsafe(
        `INSERT INTO "BlockedSlot" ("normalizedDate", "time")
         VALUES ('25/01/2030', 'ALL')`
      )
    );
  });

  test('InteractionLog cho phép legacy NULL nhưng chặn kind/eventType không hợp lệ hoặc lệch cặp', async () => {
    const legacy = await prisma.interactionLog.create({
      data: { clientId: client.id, content: 'Legacy không phân loại' },
    });
    assert.equal(legacy.kind, null);
    assert.equal(legacy.eventType, null);

    await expectRejected(() =>
      prisma.interactionLog.create({
        data: {
          clientId: client.id,
          content: 'Bad kind',
          kind: 'UNKNOWN_KIND',
          eventType: 'NOTE_CREATED',
        },
      })
    );
    await expectRejected(() =>
      prisma.interactionLog.create({
        data: {
          clientId: client.id,
          content: 'Bad event',
          kind: 'INTERNAL_NOTE',
          eventType: 'UNKNOWN_EVENT',
        },
      })
    );
    await expectRejected(() =>
      prisma.interactionLog.create({
        data: {
          clientId: client.id,
          content: 'Pair mismatch',
          kind: 'INTERNAL_NOTE',
          eventType: null,
        },
      })
    );
  });
}
