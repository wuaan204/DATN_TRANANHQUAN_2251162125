// ============================================================
// Phase 3 — PostgreSQL concurrency tests (UC-05, UC-06)
// Dùng service thật trên 2 PrismaClient (2 connection độc lập),
// kiểm tra trạng thái cuối cùng trực tiếp trong PostgreSQL TEST.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 3 PostgreSQL concurrency tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { RescheduleRequestsService } = loadBackend(
    'reschedule-requests/reschedule-requests.service.js'
  );
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const { WorkScheduleService } = loadBackend(
    'work-schedule/work-schedule.service.js'
  );
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 giờ VN
  const NOTE_PREFIX = 'PHASE3C_TEST';
  const BLOCK_PREFIX = 'PHASE3C_TEST_BLOCK';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  let prismaA;
  let prismaB;
  let schedulesChanged = false;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function ensureAllActiveSchedules() {
    const rows = await prismaA.workSchedule.findMany();
    const allActive =
      rows.length === 7 &&
      rows.every(
        (row) =>
          row.isWorking &&
          Array.isArray(row.activeSlots) &&
          row.activeSlots.length === STANDARD_TIME_SLOTS.length
      );
    if (allActive) return;

    for (let day = 0; day <= 6; day += 1) {
      await prismaA.workSchedule.upsert({
        where: { dayOfWeek: day },
        update: {
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
        create: {
          dayOfWeek: day,
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
      });
    }
    schedulesChanged = true;
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prismaA.client.create({
      data: {
        name: `Phase 3C ${suffix}`,
        phone,
        goal: 'Kiểm thử concurrency Phase 3',
        packageTotal: 24,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prismaA.user.create({
      data: {
        phone,
        passwordHash: 'x',
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return { client, user };
  }

  function clientJwt(client, user) {
    return {
      userId: user.id,
      phone: user.phone,
      role: 'CLIENT',
      clientId: client.id,
      name: client.name,
    };
  }

  async function createDirectSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prismaA.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 3C test',
        ...overrides,
      },
    });
  }

  function countFulfilled(results) {
    return results.filter((item) => item.status === 'fulfilled').length;
  }

  function countRejected(results) {
    return results.filter((item) => item.status === 'rejected').length;
  }

  before(async () => {
    prismaA = createTestPrisma(config);
    prismaB = createTestPrisma(config);
    await assertTestDbReady(prismaA, config);
    await prismaA.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    await prismaA.blockedSlot.deleteMany({
      where: { reason: { startsWith: BLOCK_PREFIX } },
    });
    await ensureAllActiveSchedules();
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prismaA.blockedSlot
        .deleteMany({ where: { reason: { startsWith: BLOCK_PREFIX } } })
        .catch(() => {});
      if (schedulesChanged) {
        for (let day = 0; day <= 6; day += 1) {
          await prismaA.workSchedule
            .upsert({
              where: { dayOfWeek: day },
              update: {
                dayLabel: DAY_LABELS[day],
                isWorking: true,
                activeSlots: [...STANDARD_TIME_SLOTS],
              },
              create: {
                dayOfWeek: day,
                dayLabel: DAY_LABELS[day],
                isWorking: true,
                activeSlots: [...STANDARD_TIME_SLOTS],
              },
            })
            .catch(() => {});
        }
      }
      await prismaA.$disconnect();
    }
    if (prismaB) await prismaB.$disconnect();
  });

  test('C1 — Hai yêu cầu gửi đồng thời cho cùng một buổi tập: chỉ một PENDING', async () => {
    const { client, user } = await createLinkedClient('C1');
    const session = await createDirectSession(
      client.id,
      '2099-11-01',
      STANDARD_TIME_SLOTS[0]
    );
    const jwt = clientJwt(client, user);
    const dto = {
      sessionId: session.id,
      requestedDateLabel: '16/11/2099',
      requestedTime: STANDARD_TIME_SLOTS[1],
      reason: 'Đồng thời',
    };

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).create(jwt, dto, NOW),
      new RescheduleRequestsService(prismaB).create(jwt, dto, NOW),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);
    const rejected = results.find((item) => item.status === 'rejected');
    assert.equal(statusOf(rejected.reason), 409);

    const pending = await prismaA.rescheduleRequest.findMany({
      where: { sessionId: session.id, status: 'PENDING' },
    });
    assert.equal(pending.length, 1);
    const total = await prismaA.rescheduleRequest.count({
      where: { sessionId: session.id },
    });
    assert.equal(total, 1);
  });

  test('C2 — Hai PT duyệt đồng thời cùng một yêu cầu: chỉ một thành công, một log', async () => {
    const { client, user } = await createLinkedClient('C2');
    const session = await createDirectSession(
      client.id,
      '2099-11-02',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(client, user),
      {
        sessionId: session.id,
        requestedDateLabel: '17/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[1],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(
        created.id,
        { ptNote: 'PT A' },
        NOW
      ),
      new RescheduleRequestsService(prismaB).approve(
        created.id,
        { ptNote: 'PT B' },
        NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'APPROVED');
    assert.equal(dbRequest.invalidatedAt, null);

    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-11-17'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);

    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    assert.equal(logs, 1);
  });

  test('C3 — Phê duyệt và từ chối đồng thời: chỉ một thắng, trạng thái cuối nhất quán', async () => {
    const { client, user } = await createLinkedClient('C3');
    const session = await createDirectSession(
      client.id,
      '2099-11-03',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(client, user),
      {
        sessionId: session.id,
        requestedDateLabel: '18/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[1],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(
        created.id,
        { ptNote: 'Duyệt' },
        NOW
      ),
      new RescheduleRequestsService(prismaB).reject(
        created.id,
        { ptNote: 'Từ chối' },
        NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const approveLogs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    const rejectLogs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        eventType: 'RESCHEDULE_REJECTED',
      },
    });

    if (dbRequest.status === 'APPROVED') {
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-18'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
      assert.equal(approveLogs, 1);
      assert.equal(rejectLogs, 0);
    } else {
      assert.equal(dbRequest.status, 'REJECTED');
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-03'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
      assert.equal(approveLogs, 0);
      assert.equal(rejectLogs, 1);
    }
    const totalLogs = approveLogs + rejectLogs;
    assert.equal(totalLogs, 1);
  });

  test('C4 — Hai yêu cầu khác nhau duyệt đồng thời vào cùng khung giờ: chỉ một thành công, yêu cầu thua vẫn PENDING', async () => {
    const a = await createLinkedClient('C4A');
    const b = await createLinkedClient('C4B');
    const sessionA = await createDirectSession(
      a.client.id,
      '2099-11-04',
      STANDARD_TIME_SLOTS[0]
    );
    const sessionB = await createDirectSession(
      b.client.id,
      '2099-11-04',
      STANDARD_TIME_SLOTS[1]
    );
    const serviceA = new RescheduleRequestsService(prismaA);
    const reqA = await serviceA.create(
      clientJwt(a.client, a.user),
      {
        sessionId: sessionA.id,
        requestedDateLabel: '19/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[2],
      },
      NOW
    );
    const reqB = await serviceA.create(
      clientJwt(b.client, b.user),
      {
        sessionId: sessionB.id,
        requestedDateLabel: '19/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[2],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(reqA.id, {}, NOW),
      new RescheduleRequestsService(prismaB).approve(reqB.id, {}, NOW),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);
    const rejected = results.find((item) => item.status === 'rejected');
    assert.equal(statusOf(rejected.reason), 409);

    const dbReqA = await prismaA.rescheduleRequest.findUnique({
      where: { id: reqA.id },
    });
    const dbReqB = await prismaA.rescheduleRequest.findUnique({
      where: { id: reqB.id },
    });
    const statuses = [dbReqA.status, dbReqB.status].sort();
    assert.deepEqual(statuses, ['APPROVED', 'PENDING']);

    const loser =
      dbReqA.status === 'PENDING' ? { req: dbReqA, sessionId: sessionA.id, ymd: '2099-11-04', time: STANDARD_TIME_SLOTS[0] } : { req: dbReqB, sessionId: sessionB.id, ymd: '2099-11-04', time: STANDARD_TIME_SLOTS[1] };
    assert.equal(loser.req.invalidatedAt, null);
    assert.equal(loser.req.invalidatedReason, null);
    const loserSession = await prismaA.session.findUnique({
      where: { id: loser.sessionId },
    });
    assert.equal(
      dateUtils.fromPrismaDate(loserSession.sessionDateCanonical),
      loser.ymd
    );
    assert.equal(loserSession.time, loser.time);

    const targetSessions = await prismaA.session.count({
      where: {
        sessionDateCanonical: dateUtils.toPrismaDate('2099-11-19'),
        time: STANDARD_TIME_SLOTS[2],
        status: 'Sắp tới',
      },
    });
    assert.equal(targetSessions, 1);
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: { in: [a.client.id, b.client.id] },
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    assert.equal(logs, 1);
  });

  test('C5 — Duyệt đồng thời với tạo buổi tập tại khung mong muốn: dữ liệu cuối nhất quán', async () => {
    const a = await createLinkedClient('C5A');
    const b = await createLinkedClient('C5B');
    const session = await createDirectSession(
      a.client.id,
      '2099-11-05',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(a.client, a.user),
      {
        sessionId: session.id,
        requestedDateLabel: '20/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[3],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(created.id, {}, NOW),
      new SessionsService(prismaB).create(
        {
          clientId: b.client.id,
          dateLabel: '20/11/2099',
          time: STANDARD_TIME_SLOTS[3],
          workoutType: 'C5 create',
        },
        NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const targetSessions = await prismaA.session.findMany({
      where: {
        sessionDateCanonical: dateUtils.toPrismaDate('2099-11-20'),
        time: STANDARD_TIME_SLOTS[3],
        status: 'Sắp tới',
      },
    });
    assert.equal(targetSessions.length, 1);

    if (dbRequest.status === 'APPROVED') {
      assert.equal(targetSessions[0].id, session.id);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-20'
      );
      const bSessions = await prismaA.session.count({
        where: { clientId: b.client.id },
      });
      assert.equal(bSessions, 0);
    } else {
      assert.equal(dbRequest.status, 'PENDING');
      assert.equal(targetSessions[0].clientId, b.client.id);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-05'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
    }
  });

  test('C6 — Duyệt đồng thời với chặn khung giờ: chỉ một thao tác thắng', async () => {
    const { client, user } = await createLinkedClient('C6');
    const session = await createDirectSession(
      client.id,
      '2099-11-06',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(client, user),
      {
        sessionId: session.id,
        requestedDateLabel: '21/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[4],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(created.id, {}, NOW),
      new WorkScheduleService(prismaB).createBlockedSlot(
        {
          dateLabel: '21/11/2099',
          time: STANDARD_TIME_SLOTS[4],
          reason: `${BLOCK_PREFIX}_C6`,
        },
        NOW
      ),
    ]);

    assert.equal(countFulfilled(results), 1);
    assert.equal(countRejected(results), 1);

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const blockCount = await prismaA.blockedSlot.count({
      where: {
        blockedDate: dateUtils.toPrismaDate('2099-11-21'),
        time: STANDARD_TIME_SLOTS[4],
      },
    });

    if (dbRequest.status === 'APPROVED') {
      assert.equal(blockCount, 0);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-21'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[4]);
    } else {
      assert.equal(dbRequest.status, 'PENDING');
      assert.equal(dbRequest.invalidatedAt, null);
      assert.equal(blockCount, 1);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-06'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
    }
  });

  test('C7 — Duyệt đồng thời với PT đổi lịch trực tiếp buổi gốc: không APPROVED sai lệch', async () => {
    const { client, user } = await createLinkedClient('C7');
    const session = await createDirectSession(
      client.id,
      '2099-11-07',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(client, user),
      {
        sessionId: session.id,
        requestedDateLabel: '22/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[5],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(created.id, {}, NOW),
      new SessionsService(prismaB).reschedule(
        session.id,
        { dateLabel: '23/11/2099', time: STANDARD_TIME_SLOTS[6] },
        NOW
      ),
    ]);

    assert.equal(results[1].status, 'fulfilled');

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-11-23'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[6]);

    const approveLogs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    if (results[0].status === 'fulfilled') {
      assert.equal(dbRequest.status, 'APPROVED');
      assert.equal(dbRequest.invalidatedAt, null);
      assert.equal(approveLogs, 1);
    } else {
      assert.equal(dbRequest.status, 'INVALIDATED');
      assert.ok(dbRequest.invalidatedAt);
      assert.match(dbRequest.invalidatedReason, /đổi lịch trực tiếp/);
      assert.equal(approveLogs, 0);
    }
  });

  test('C8 — Duyệt đồng thời với hủy buổi gốc: không APPROVED sai lệch', async () => {
    const { client, user } = await createLinkedClient('C8');
    const session = await createDirectSession(
      client.id,
      '2099-11-08',
      STANDARD_TIME_SLOTS[0]
    );
    const created = await new RescheduleRequestsService(prismaA).create(
      clientJwt(client, user),
      {
        sessionId: session.id,
        requestedDateLabel: '24/11/2099',
        requestedTime: STANDARD_TIME_SLOTS[1],
      },
      NOW
    );

    const results = await Promise.allSettled([
      new RescheduleRequestsService(prismaA).approve(created.id, {}, NOW),
      new SessionsService(prismaB).cancel(
        session.id,
        { status: 'Đã hủy' },
        NOW
      ),
    ]);

    assert.equal(results[1].status, 'fulfilled');

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.status, 'Đã hủy');

    const approveLogs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    if (results[0].status === 'fulfilled') {
      // Duyệt xong rồi mới hủy: buổi tập đã dời sang khung mới rồi bị hủy
      assert.equal(dbRequest.status, 'APPROVED');
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-24'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
      assert.equal(approveLogs, 1);
    } else {
      // Hủy xong mới duyệt: yêu cầu bị INVALIDATED, buổi gốc giữ nguyên khung cũ
      assert.equal(dbRequest.status, 'INVALIDATED');
      assert.ok(dbRequest.invalidatedAt);
      assert.equal(
        dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
        '2099-11-08'
      );
      assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
      assert.equal(approveLogs, 0);
    }
  });
}
