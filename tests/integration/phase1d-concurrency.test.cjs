// ============================================================
// Phase 1D — Concurrency foundation tests trên PostgreSQL TEST thật.
// Kiểm tra trực tiếp helper transaction + hai kết nối độc lập.
// Các test nghiệp vụ hoàn chỉnh sẽ bổ sung ở Phase 2/3.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 1D PostgreSQL concurrency foundation tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const {
    acquireCalendarLock,
    lockClientRow,
    updateOneConditional,
    throwMappedConstraintError,
    CALENDAR_ADVISORY_LOCK_KEY,
  } = loadBackend('common/transaction-locks.js');

  const NOTE_PREFIX = 'PHASE1D_CONCURRENCY_TEST';
  const SLOT_TIME = '06:30 - 07:30';
  let prismaA;
  let prismaB;
  let client;

  function date(day) {
    return new Date(Date.UTC(2030, 1, day));
  }

  function sessionData(day, extra = {}) {
    return {
      clientId: client.id,
      dateLabel: `${String(day).padStart(2, '0')}/02/2030`,
      sessionDateCanonical: date(day),
      time: SLOT_TIME,
      workoutType: 'Phase 1D concurrency',
      status: 'Sắp tới',
      ...extra,
    };
  }

  function requestData(sessionId, day) {
    const d = date(day);
    return {
      sessionId,
      clientId: client.id,
      requestedDateLabel: `${String(day).padStart(2, '0')}/02/2030`,
      requestedDate: d,
      requestedTime: SLOT_TIME,
      originalSessionDate: d,
      originalTime: SLOT_TIME,
      reason: 'Phase 1D concurrency',
      status: 'PENDING',
    };
  }

  before(async () => {
    prismaA = createTestPrisma(config);
    prismaB = createTestPrisma(config);
    await assertTestDbReady(prismaA, config);
    await prismaA.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    client = await prismaA.client.create({
      data: {
        name: 'Phase 1D Concurrency Client',
        phone: makeUniquePhone(),
        goal: 'Kiểm thử concurrency',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_MAIN`,
      },
    });
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prismaA.$disconnect();
    }
    if (prismaB) {
      await prismaB.$disconnect();
    }
  });

  async function advisoryScenario(mode) {
    let releaseGate;
    const gate = new Promise((resolve) => {
      releaseGate = resolve;
    });
    let signalAcquired;
    const acquired = new Promise((resolve) => {
      signalAcquired = resolve;
    });

    const txPromise = prismaA.$transaction(
      async (tx) => {
        const pidRows = await tx.$queryRawUnsafe(
          `SELECT pg_backend_pid()::int AS pid`
        );
        await acquireCalendarLock(tx);
        signalAcquired(pidRows[0].pid);
        await gate;
        if (mode === 'rollback') {
          throw new Error('intentional_rollback_for_lock_test');
        }
        return 'committed';
      },
      { timeout: 45000, maxWait: 10000 }
    );

    const pidA = await acquired;
    const whileHeld = await prismaB.$queryRawUnsafe(
      `SELECT pg_backend_pid()::int AS pid,
              pg_try_advisory_xact_lock($1::bigint) AS acquired`,
      CALENDAR_ADVISORY_LOCK_KEY
    );
    releaseGate();
    let outcome;
    try {
      outcome = await txPromise;
    } catch (error) {
      outcome =
        error.message === 'intentional_rollback_for_lock_test'
          ? 'rolled_back'
          : 'unexpected_error';
    }
    // Các file integration khác có thể đang dùng cùng calendar lock trong lúc
    // chạy song song; chờ lock thực sự rảnh sau khi transaction A kết thúc.
    let releasedAfter = false;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const afterRelease = await prismaB.$queryRawUnsafe(
        `SELECT pg_try_advisory_xact_lock($1::bigint) AS acquired`,
        CALENDAR_ADVISORY_LOCK_KEY
      );
      if (afterRelease[0].acquired === true) {
        releasedAfter = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }

    return {
      differentConnections: pidA !== whileHeld[0].pid,
      blockedWhileHeld: whileHeld[0].acquired === false,
      releasedAfter,
      outcome,
    };
  }

  test('Advisory lock hoạt động trên transaction thực tế, giải phóng sau commit', async () => {
    const result = await advisoryScenario('commit');
    assert.equal(result.differentConnections, true);
    assert.equal(result.blockedWhileHeld, true);
    assert.equal(result.releasedAfter, true);
    assert.equal(result.outcome, 'committed');
  });

  test('Advisory lock giải phóng sau rollback', async () => {
    const result = await advisoryScenario('rollback');
    assert.equal(result.differentConnections, true);
    assert.equal(result.blockedWhileHeld, true);
    assert.equal(result.releasedAfter, true);
    assert.equal(result.outcome, 'rolled_back');
  });

  test('Client row lock chặn connection khác và giải phóng sau commit', async () => {
    let releaseGate;
    const gate = new Promise((resolve) => {
      releaseGate = resolve;
    });
    let signalAcquired;
    const acquired = new Promise((resolve) => {
      signalAcquired = resolve;
    });

    const txA = prismaA.$transaction(
      async (tx) => {
        const locked = await lockClientRow(tx, client.id);
        assert.equal(locked?.id, client.id);
        signalAcquired();
        await gate;
        return 'committed';
      },
      { timeout: 45000, maxWait: 10000 }
    );

    await acquired;
    let blocked = false;
    try {
      await prismaB.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '200ms'`);
        await tx.$queryRawUnsafe(
          `SELECT "id" FROM "Client" WHERE "id" = $1 FOR UPDATE`,
          client.id
        );
      });
    } catch (error) {
      blocked = true;
    }
    releaseGate();
    assert.equal(await txA, 'committed');
    assert.equal(blocked, true);

    let lockedAfter = null;
    await prismaB.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, client.id);
      lockedAfter = locked?.id ?? null;
    });
    assert.equal(lockedAfter, client.id);

    const missing = await prismaA.$transaction(async (tx) =>
      lockClientRow(tx, 999999999)
    );
    assert.equal(missing, null);
  });

  test('Conditional update chỉ thắng đúng một lần', async () => {
    const session = await prismaA.session.create({
      data: sessionData(10),
    });

    await updateOneConditional(
      prismaA.session.updateMany({
        where: { id: session.id, status: 'Sắp tới' },
        data: { status: 'Đã hoàn thành' },
      }),
      'Buổi tập đã được xử lý trước đó'
    );

    await assert.rejects(
      () =>
        updateOneConditional(
          prismaA.session.updateMany({
            where: { id: session.id, status: 'Sắp tới' },
            data: { status: 'Đã hủy' },
          }),
          'Buổi tập đã được xử lý trước đó'
        ),
      (error) => statusOf(error) === 409
    );

    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.status, 'Đã hoàn thành');
  });

  test('Hai kết nối độc lập ghi cùng khung giờ: DB chỉ cho phép một bản ghi', async () => {
    const data = sessionData(11);
    const results = await Promise.allSettled([
      prismaA.session.create({ data }),
      prismaB.session.create({ data }),
    ]);
    const fulfilled = results.filter((item) => item.status === 'fulfilled');
    const rejected = results.filter((item) => item.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    const count = await prismaA.session.count({
      where: {
        clientId: client.id,
        sessionDateCanonical: date(11),
        time: SLOT_TIME,
        status: 'Sắp tới',
      },
    });
    assert.equal(count, 1);
  });

  test('Hai kết nối độc lập tạo PENDING cùng buổi: DB chỉ cho phép một request', async () => {
    const session = await prismaA.session.create({
      data: sessionData(12),
    });
    const data = requestData(session.id, 13);
    const results = await Promise.allSettled([
      prismaA.rescheduleRequest.create({ data }),
      prismaB.rescheduleRequest.create({ data }),
    ]);
    const fulfilled = results.filter((item) => item.status === 'fulfilled');
    const rejected = results.filter((item) => item.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    const count = await prismaA.rescheduleRequest.count({
      where: { sessionId: session.id, status: 'PENDING' },
    });
    assert.equal(count, 1);
  });

  test('Helper xử lý constraint violation trả lỗi HTTP thân thiện, không lộ SQL thô', async () => {
    // Unique violation -> Conflict 409
    const existing = await prismaA.session.create({
      data: sessionData(14),
    });
    assert.ok(existing.id);
    let uniqueError = null;
    try {
      await prismaA.session.create({ data: sessionData(14) });
    } catch (error) {
      uniqueError = error;
    }
    assert.ok(uniqueError);
    assert.throws(
      () =>
        throwMappedConstraintError(uniqueError, {
          unique: 'Khung giờ này đã có học viên đặt',
        }),
      (error) =>
        statusOf(error) === 409 &&
        error.message === 'Khung giờ này đã có học viên đặt'
    );

    // CHECK violation -> BadRequest 400
    let checkError = null;
    try {
      await prismaA.client.create({
        data: {
          name: 'Invalid package',
          phone: makeUniquePhone(),
          goal: 'x',
          packageTotal: 1,
          packageUsed: 2,
          status: 'Đang tập',
          note: `${NOTE_PREFIX}_BAD_CHECK`,
        },
      });
    } catch (error) {
      checkError = error;
    }
    assert.ok(checkError);
    assert.throws(
      () =>
        throwMappedConstraintError(checkError, {
          check: 'Dữ liệu gói tập không hợp lệ',
        }),
      (error) =>
        statusOf(error) === 400 &&
        error.message === 'Dữ liệu gói tập không hợp lệ'
    );
  });
}
