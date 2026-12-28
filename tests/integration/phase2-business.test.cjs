// ============================================================
// Phase 2 — Business integration tests trên PostgreSQL TEST thật
// UC-11 (lịch buổi tập), UC-04 (hoàn thành & trừ gói), UC-03 (lịch làm việc)
// Dùng service thật + transaction/locking thật; kiểm tra trạng thái cuối DB.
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
    'Phase 2 PostgreSQL business tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const { WorkScheduleService } = loadBackend('work-schedule/work-schedule.service.js');
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 giờ VN
  const NOTE_PREFIX = 'PHASE2_TEST';
  const BLOCK_PREFIX = 'PHASE2_TEST_BLOCK';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  let prismaA;
  let prismaB;

  function fullWeekSchedules(excludeByDay = {}) {
    return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      isWorking: true,
      activeSlots: STANDARD_TIME_SLOTS.filter(
        (slot) => !(excludeByDay[dayOfWeek] || []).includes(slot)
      ),
    }));
  }

  async function setAllActiveSchedules() {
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
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prismaA.client.create({
      data: {
        name: `Phase 2 ${suffix}`,
        phone,
        goal: 'Kiểm thử Phase 2',
        packageTotal: 24,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    await prismaA.user.create({
      data: {
        phone,
        passwordHash: 'x',
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return client;
  }

  async function createDirectSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prismaA.session.create({
      data: {
        clientId,
        dateLabel: dateUtils.ymdToDisplayDate(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 2 test',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(clientId, sessionId, ymd, time) {
    const d = dateUtils.toPrismaDate(ymd);
    return prismaA.rescheduleRequest.create({
      data: {
        sessionId,
        clientId,
        requestedDateLabel: dateUtils.ymdToDisplayDate(ymd),
        requestedDate: d,
        requestedTime: time,
        originalSessionDate: d,
        originalTime: time,
        reason: 'Phase 2 pending test',
        status: 'PENDING',
      },
    });
  }

  async function dateForWeekday(dayOfWeek, startYmd = '2099-07-01') {
    for (let offset = 0; offset < 14; offset += 1) {
      const ymd = dateUtils.addDaysYmd(startYmd, offset);
      if (dateUtils.resolveBusinessDate(ymd, NOW).dayOfWeek === dayOfWeek) {
        return ymd;
      }
    }
    throw new Error('Không tìm thấy ngày cho thứ mong muốn');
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
    await setAllActiveSchedules();
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prismaA.blockedSlot
        .deleteMany({ where: { reason: { startsWith: BLOCK_PREFIX } } })
        .catch(() => {});
      await setAllActiveSchedules().catch(() => {});
      await prismaA.$disconnect();
    }
    if (prismaB) await prismaB.$disconnect();
  });

  // ==========================================================
  // Nhóm A — Tạo lịch
  // ==========================================================
  test('A1 — Tạo lịch hợp lệ: Sắp tới, Chưa nhắc, không trừ gói', async () => {
    const client = await createLinkedClient('A1');
    const service = new SessionsService(prismaA);
    const ymd = '2099-07-01';
    const created = await service.create(
      {
        clientId: client.id,
        dateLabel: dateUtils.ymdToDisplayDate(ymd),
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'A1',
      },
      NOW
    );
    const dbSession = await prismaA.session.findUnique({
      where: { id: created.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDateCanonical), ymd);
    assert.equal(dbClient.packageUsed, 0);
  });

  test('A2 — Không tạo lịch vào quá khứ', async () => {
    const client = await createLinkedClient('A2');
    const service = new SessionsService(prismaA);
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: client.id,
            dateLabel: '01/05/2099',
            time: STANDARD_TIME_SLOTS[0],
            workoutType: 'A2',
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    const count = await prismaA.session.count({
      where: { clientId: client.id },
    });
    assert.equal(count, 0);
  });

  test('A3 — Không tạo lịch cho học viên Tạm nghỉ', async () => {
    const client = await createLinkedClient('A3', { status: 'Tạm nghỉ' });
    const service = new SessionsService(prismaA);
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: client.id,
            dateLabel: '02/07/2099',
            time: STANDARD_TIME_SLOTS[0],
            workoutType: 'A3',
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
  });

  test('A4 — Không tạo lịch cho học viên Hết hạn', async () => {
    const client = await createLinkedClient('A4', { status: 'Hết hạn' });
    const service = new SessionsService(prismaA);
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: client.id,
            dateLabel: '03/07/2099',
            time: STANDARD_TIME_SLOTS[0],
            workoutType: 'A4',
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
  });

  test('A5 — Không tạo lịch cho học viên đã lưu trữ', async () => {
    const client = await createLinkedClient('A5', { isArchived: true });
    const service = new SessionsService(prismaA);
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: client.id,
            dateLabel: '04/07/2099',
            time: STANDARD_TIME_SLOTS[0],
            workoutType: 'A5',
          },
          NOW
        ),
      (error) => [400, 404].includes(statusOf(error))
    );
  });

  test('A6 — Không đặt vượt availableToBook', async () => {
    const client = await createLinkedClient('A6', {
      packageTotal: 1,
      packageUsed: 0,
    });
    const service = new SessionsService(prismaA);
    await service.create(
      {
        clientId: client.id,
        dateLabel: '05/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'A6 first',
      },
      NOW
    );
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: client.id,
            dateLabel: '05/07/2099',
            time: STANDARD_TIME_SLOTS[1],
            workoutType: 'A6 second',
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    const scheduled = await prismaA.session.count({
      where: { clientId: client.id, status: 'Sắp tới' },
    });
    assert.equal(scheduled, 1);
  });

  test('A7 — Hai request đồng thời đặt cùng khung giờ: chỉ một thành công', async () => {
    const clientA = await createLinkedClient('A7A');
    const clientB = await createLinkedClient('A7B');
    const dtoA = {
      clientId: clientA.id,
      dateLabel: '06/07/2099',
      time: STANDARD_TIME_SLOTS[0],
      workoutType: 'A7A',
    };
    const dtoB = { ...dtoA, clientId: clientB.id, workoutType: 'A7B' };
    const results = await Promise.allSettled([
      new SessionsService(prismaA).create(dtoA, NOW),
      new SessionsService(prismaB).create(dtoB, NOW),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const count = await prismaA.session.count({
      where: {
        sessionDateCanonical: dateUtils.toPrismaDate('2099-07-06'),
        time: STANDARD_TIME_SLOTS[0],
        status: 'Sắp tới',
      },
    });
    assert.equal(count, 1);
  });

  test('A8 — Hai request đồng thời đặt hai khung khác nhau, học viên chỉ còn 1 buổi: chỉ một thành công', async () => {
    const client = await createLinkedClient('A8', {
      packageTotal: 1,
      packageUsed: 0,
    });
    const results = await Promise.allSettled([
      new SessionsService(prismaA).create(
        {
          clientId: client.id,
          dateLabel: '07/07/2099',
          time: STANDARD_TIME_SLOTS[0],
          workoutType: 'A8 slot 1',
        },
        NOW
      ),
      new SessionsService(prismaB).create(
        {
          clientId: client.id,
          dateLabel: '07/07/2099',
          time: STANDARD_TIME_SLOTS[1],
          workoutType: 'A8 slot 2',
        },
        NOW
      ),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const count = await prismaA.session.count({
      where: { clientId: client.id, status: 'Sắp tới' },
    });
    assert.equal(count, 1);
  });

  // ==========================================================
  // Nhóm B — Hoàn thành buổi tập
  // ==========================================================
  test('B1 — Hoàn thành hợp lệ: trừ 1 buổi, cập nhật lastWorkoutDate, đóng PENDING, ghi log', async () => {
    const client = await createLinkedClient('B1', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-10',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      client.id,
      session.id,
      '2099-07-10',
      STANDARD_TIME_SLOTS[1]
    );
    const result = await new SessionsService(prismaA).complete(session.id, NOW);

    assert.equal(result.session.status, 'Đã hoàn thành');
    assert.equal(result.client.packageUsed, 1);
    assert.equal(
      dateUtils.fromPrismaDate(result.client.lastWorkoutDate),
      '2099-05-10'
    );
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbPending.status, 'INVALIDATED');
    assert.ok(dbPending.invalidatedAt);
    const logCount = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    assert.equal(logCount, 1);
  });

  test('B2 — Trước bắt đầu, trong buổi hoặc trước kết thúc 1 giây bị từ chối; không đổi dữ liệu', async () => {
    const client = await createLinkedClient('B2', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-11',
      STANDARD_TIME_SLOTS[3]
    );
    const pending = await createPendingRequest(
      client.id,
      session.id,
      '2099-07-10',
      STANDARD_TIME_SLOTS[1]
    );
    const range = dateUtils.getSlotDateRange(
      '2099-05-11',
      STANDARD_TIME_SLOTS[3]
    );
    const service = new SessionsService(prismaA);
    const rejectedTimes = [
      new Date(range.start.getTime() - 1000),
      new Date(range.start.getTime() + 30 * 60 * 1000),
      new Date(range.end.getTime() - 1000),
    ];

    for (const at of rejectedTimes) {
      await assert.rejects(
        () => service.complete(session.id, at),
        (error) =>
          statusOf(error) === 400 &&
          /Chưa thể hoàn thành buổi tập trước thời điểm kết thúc/.test(
            error.message
          )
      );
    }

    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    const logCount = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(dbPending.status, 'PENDING');
    assert.equal(logCount, 0);
  });

  test('B3 — Hoàn thành đúng thời điểm kết thúc được phép', async () => {
    const client = await createLinkedClient('B3', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-12',
      STANDARD_TIME_SLOTS[0]
    );
    const range = dateUtils.getSlotDateRange(
      '2099-05-12',
      STANDARD_TIME_SLOTS[0]
    );
    const result = await new SessionsService(prismaA).complete(
      session.id,
      range.end
    );
    assert.equal(result.session.status, 'Đã hoàn thành');
    assert.equal(result.client.packageUsed, 1);
  });

  test('B3b — Hoàn thành sau thời điểm kết thúc được phép', async () => {
    const client = await createLinkedClient('B3b', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-12',
      STANDARD_TIME_SLOTS[1]
    );
    const range = dateUtils.getSlotDateRange(
      '2099-05-12',
      STANDARD_TIME_SLOTS[1]
    );
    const result = await new SessionsService(prismaA).complete(
      session.id,
      new Date(range.end.getTime() + 1000)
    );
    assert.equal(result.session.status, 'Đã hoàn thành');
    assert.equal(result.client.packageUsed, 1);
  });

  test('B4 — Không hoàn thành buổi đã hủy hoặc vắng mặt', async () => {
    const client = await createLinkedClient('B4', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const cancelled = await createDirectSession(
      client.id,
      '2099-05-13',
      STANDARD_TIME_SLOTS[0],
      { status: 'Đã hủy' }
    );
    const absent = await createDirectSession(
      client.id,
      '2099-05-13',
      STANDARD_TIME_SLOTS[1],
      { status: 'Vắng mặt' }
    );
    for (const session of [cancelled, absent]) {
      await assert.rejects(
        () => new SessionsService(prismaA).complete(session.id, NOW),
        (error) => statusOf(error) === 400
      );
    }
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 0);
  });

  test('B5 — Không hoàn thành buổi đã hoàn thành lần hai', async () => {
    const client = await createLinkedClient('B5', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-14',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new SessionsService(prismaA);
    await service.complete(session.id, NOW);
    await assert.rejects(
      () => service.complete(session.id, NOW),
      (error) => statusOf(error) === 400
    );
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 1);
  });

  test('B6 — Không hoàn thành khi gói hết buổi', async () => {
    const client = await createLinkedClient('B6', {
      packageTotal: 1,
      packageUsed: 1,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-15',
      STANDARD_TIME_SLOTS[0]
    );
    await assert.rejects(
      () => new SessionsService(prismaA).complete(session.id, NOW),
      (error) => statusOf(error) === 400
    );
    const db = await prismaA.session.findUnique({ where: { id: session.id } });
    assert.equal(db.status, 'Sắp tới');
  });

  test('B7 — Hai request hoàn thành cùng một buổi: chỉ một thành công, trừ 1 lần, 1 log', async () => {
    const client = await createLinkedClient('B7', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-16',
      STANDARD_TIME_SLOTS[0]
    );
    const results = await Promise.allSettled([
      new SessionsService(prismaA).complete(session.id, NOW),
      new SessionsService(prismaB).complete(session.id, NOW),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbClient.packageUsed, 1);
    assert.equal(dbSession.status, 'Đã hoàn thành');
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    assert.equal(logs, 1);
  });

  test('B8a — Hoàn thành đồng thời hai buổi của một học viên (đủ gói): cả hai thành công', async () => {
    const client = await createLinkedClient('B8a', {
      packageTotal: 2,
      packageUsed: 0,
    });
    const s1 = await createDirectSession(
      client.id,
      '2099-05-17',
      STANDARD_TIME_SLOTS[0]
    );
    const s2 = await createDirectSession(
      client.id,
      '2099-05-18',
      STANDARD_TIME_SLOTS[0]
    );
    const results = await Promise.allSettled([
      new SessionsService(prismaA).complete(s1.id, NOW),
      new SessionsService(prismaB).complete(s2.id, NOW),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2);
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 2);
    assert.equal(dbClient.status, 'Hết hạn');
    const completed = await prismaA.session.count({
      where: { clientId: client.id, status: 'Đã hoàn thành' },
    });
    assert.equal(completed, 2);
  });

  test('B8b — Hoàn thành đồng thời hai buổi khi chỉ còn 1 buổi: chỉ một thành công', async () => {
    const client = await createLinkedClient('B8b', {
      packageTotal: 1,
      packageUsed: 0,
    });
    const s1 = await createDirectSession(
      client.id,
      '2099-05-19',
      STANDARD_TIME_SLOTS[0]
    );
    const s2 = await createDirectSession(
      client.id,
      '2099-05-20',
      STANDARD_TIME_SLOTS[0]
    );
    const results = await Promise.allSettled([
      new SessionsService(prismaA).complete(s1.id, NOW),
      new SessionsService(prismaB).complete(s2.id, NOW),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 1);
    const completed = await prismaA.session.count({
      where: { clientId: client.id, status: 'Đã hoàn thành' },
    });
    assert.equal(completed, 1);
  });

  test('B9 — Cập nhật muộn buổi cũ không lùi lastWorkoutDate', async () => {
    const client = await createLinkedClient('B9', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const later = await createDirectSession(
      client.id,
      '2099-05-25',
      STANDARD_TIME_SLOTS[0]
    );
    const earlier = await createDirectSession(
      client.id,
      '2099-05-24',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new SessionsService(prismaA);
    await service.complete(later.id, NOW);
    const result = await service.complete(earlier.id, NOW);
    assert.equal(
      dateUtils.fromPrismaDate(result.client.lastWorkoutDate),
      '2099-05-25'
    );
  });

  test('B10 — Rollback toàn bộ khi bước ghi log thất bại', async () => {
    const client = await createLinkedClient('B10', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-05-26',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      client.id,
      session.id,
      '2099-07-15',
      STANDARD_TIME_SLOTS[1]
    );

    const fnName = `phase2_fail_log_${client.id}`;
    const triggerName = `phase2_fail_log_trg_${client.id}`;
    await prismaA.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger AS $$
       BEGIN
         IF NEW."clientId" = ${client.id} THEN
           RAISE EXCEPTION 'forced failure for rollback test';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql;`
    );
    await prismaA.$executeRawUnsafe(
      `CREATE TRIGGER ${triggerName} BEFORE INSERT ON "InteractionLog"
       FOR EACH ROW EXECUTE FUNCTION ${fnName}();`
    );
    try {
      await assert.rejects(
        () => new SessionsService(prismaA).complete(session.id, NOW),
        () => true
      );
    } finally {
      await prismaA.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS ${triggerName} ON "InteractionLog";`
      );
      await prismaA.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS ${fnName}();`
      );
    }

    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(dbPending.status, 'PENDING');
  });

  test('B11 — Buổi đã hoàn thành vẫn giữ khung giờ, không cho đặt trùng', async () => {
    const client = await createLinkedClient('B11', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const other = await createLinkedClient('B11Other', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const session = await createDirectSession(
      client.id,
      '2099-07-18',
      STANDARD_TIME_SLOTS[2],
      { status: 'Đã hoàn thành' }
    );
    const service = new SessionsService(prismaA);
    assert.equal(session.status, 'Đã hoàn thành');

    const slots = await service.getSlotAvailability('18/07/2099', 'PT', NOW);
    const slot = slots.find((item) => item.time === STANDARD_TIME_SLOTS[2]);
    assert.equal(slot.isAvailable, false);
    assert.equal(slot.bookedBy, client.name);

    await assert.rejects(
      () =>
        service.create(
          {
            clientId: other.id,
            dateLabel: '18/07/2099',
            time: STANDARD_TIME_SLOTS[2],
            workoutType: 'B11 duplicate slot',
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
  });

  // ==========================================================
  // Nhóm C — Vòng đời Session
  // ==========================================================
  test('C1 — Hủy hợp lệ trước bắt đầu: không trừ gói, đóng PENDING', async () => {
    const client = await createLinkedClient('C1', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const service = new SessionsService(prismaA);
    const session = await service.create(
      {
        clientId: client.id,
        dateLabel: '08/07/2099',
        time: STANDARD_TIME_SLOTS[2],
        workoutType: 'C1',
      },
      NOW
    );
    const pending = await createPendingRequest(
      client.id,
      session.id,
      '2099-07-09',
      STANDARD_TIME_SLOTS[2]
    );
    await service.cancel(session.id, { status: 'Đã hủy' }, NOW);
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbSession.status, 'Đã hủy');
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(dbPending.status, 'INVALIDATED');
    assert.ok(dbPending.invalidatedAt);
  });

  test('C2 — Không hủy sau thời điểm bắt đầu', async () => {
    const client = await createLinkedClient('C2');
    const session = await createDirectSession(
      client.id,
      '2099-05-27',
      STANDARD_TIME_SLOTS[0]
    );
    await assert.rejects(
      () =>
        new SessionsService(prismaA).cancel(
          session.id,
          { status: 'Đã hủy' },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.status, 'Sắp tới');
  });

  test('C3 — Vắng mặt chỉ được ghi sau thời điểm kết thúc', async () => {
    const client = await createLinkedClient('C3', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const future = await createDirectSession(
      client.id,
      '2099-07-09',
      STANDARD_TIME_SLOTS[0]
    );
    await assert.rejects(
      () =>
        new SessionsService(prismaA).cancel(
          future.id,
          { status: 'Vắng mặt' },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    const past = await createDirectSession(
      client.id,
      '2099-05-28',
      STANDARD_TIME_SLOTS[0]
    );
    const pending = await createPendingRequest(
      client.id,
      past.id,
      '2099-07-16',
      STANDARD_TIME_SLOTS[1]
    );
    await new SessionsService(prismaA).cancel(
      past.id,
      { status: 'Vắng mặt' },
      NOW
    );
    const dbSession = await prismaA.session.findUnique({
      where: { id: past.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbSession.status, 'Vắng mặt');
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(dbPending.status, 'INVALIDATED');
  });

  test('C4 — Không đổi lịch sang chính khung giờ cũ', async () => {
    const client = await createLinkedClient('C4');
    const session = await new SessionsService(prismaA).create(
      {
        clientId: client.id,
        dateLabel: '10/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'C4',
      },
      NOW
    );
    await assert.rejects(
      () =>
        new SessionsService(prismaA).reschedule(
          session.id,
          { dateLabel: '10/07/2099', time: STANDARD_TIME_SLOTS[0] },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    const db = await prismaA.session.findUnique({ where: { id: session.id } });
    assert.equal(dateUtils.fromPrismaDate(db.sessionDateCanonical), '2099-07-10');
    assert.equal(db.time, STANDARD_TIME_SLOTS[0]);
  });

  test('C5 — Không đổi lịch sang khung giờ quá khứ', async () => {
    const client = await createLinkedClient('C5');
    const session = await new SessionsService(prismaA).create(
      {
        clientId: client.id,
        dateLabel: '11/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'C5',
      },
      NOW
    );
    await assert.rejects(
      () =>
        new SessionsService(prismaA).reschedule(
          session.id,
          { dateLabel: '29/05/2099', time: STANDARD_TIME_SLOTS[0] },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    const db = await prismaA.session.findUnique({ where: { id: session.id } });
    assert.equal(db.time, STANDARD_TIME_SLOTS[0]);
  });

  test('C6 — Không đổi lịch sang khung đã có buổi tập khác', async () => {
    const client = await createLinkedClient('C6');
    const other = await createLinkedClient('C6Other');
    const session = await new SessionsService(prismaA).create(
      {
        clientId: client.id,
        dateLabel: '12/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'C6',
      },
      NOW
    );
    await createDirectSession(other.id, '2099-07-13', STANDARD_TIME_SLOTS[0]);
    await assert.rejects(
      () =>
        new SessionsService(prismaA).reschedule(
          session.id,
          { dateLabel: '13/07/2099', time: STANDARD_TIME_SLOTS[0] },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
    const db = await prismaA.session.findUnique({ where: { id: session.id } });
    assert.equal(dateUtils.fromPrismaDate(db.sessionDateCanonical), '2099-07-12');
  });

  test('C7 — Không đổi lịch buổi đã kết thúc', async () => {
    const client = await createLinkedClient('C7');
    for (const status of ['Đã hoàn thành', 'Đã hủy', 'Vắng mặt']) {
      const session = await createDirectSession(
        client.id,
        '2099-05-29',
        STANDARD_TIME_SLOTS[0],
        { status }
      );
      await assert.rejects(
        () =>
          new SessionsService(prismaA).reschedule(
            session.id,
            { dateLabel: '14/07/2099', time: STANDARD_TIME_SLOTS[0] },
            NOW
          ),
        (error) => statusOf(error) === 400
      );
    }
  });

  test('C8 — Đổi lịch reset nhắc, đóng PENDING, giữ cờ Zalo và packageUsed', async () => {
    const client = await createLinkedClient('C8', {
      packageTotal: 10,
      packageUsed: 1,
      hasUnreadZalo: true,
      lastZaloMessage: 'Tin nhắn chưa xử lý',
    });
    const service = new SessionsService(prismaA);
    const session = await service.create(
      {
        clientId: client.id,
        dateLabel: '15/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'C8',
      },
      NOW
    );
    await service.remind(session.id, NOW);
    const pending = await createPendingRequest(
      client.id,
      session.id,
      '2099-07-16',
      STANDARD_TIME_SLOTS[1]
    );
    await service.reschedule(
      session.id,
      { dateLabel: '16/07/2099', time: STANDARD_TIME_SLOTS[1] },
      NOW
    );

    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    const dbClient = await prismaA.client.findUnique({
      where: { id: client.id },
    });
    const dbPending = await prismaA.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDateCanonical), '2099-07-16');
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');
    assert.equal(dbClient.packageUsed, 1);
    assert.equal(dbClient.hasUnreadZalo, true);
    assert.equal(dbClient.lastZaloMessage, 'Tin nhắn chưa xử lý');
    assert.equal(dbPending.status, 'INVALIDATED');
    assert.ok(dbPending.invalidatedAt);
  });

  test('C9 — Nhắc lịch không đổi business status và không tạo log trùng', async () => {
    const client = await createLinkedClient('C9');
    const service = new SessionsService(prismaA);
    const session = await service.create(
      {
        clientId: client.id,
        dateLabel: '17/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'C9',
      },
      NOW
    );
    const first = await service.remind(session.id, NOW);
    const second = await service.remind(session.id, NOW);
    assert.equal(first.status, 'Sắp tới');
    assert.equal(first.reminderStatus, 'Đã nhắc');
    assert.equal(second.status, 'Sắp tới');
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: client.id,
        kind: 'SYSTEM_EVENT',
        eventType: 'REMINDER_CONFIRMED',
      },
    });
    assert.equal(logs, 1);

    const started = await createDirectSession(
      client.id,
      '2099-06-15',
      STANDARD_TIME_SLOTS[0]
    );
    await assert.rejects(
      () => service.remind(started.id, NOW),
      (error) => statusOf(error) === 400
    );
  });

  // ==========================================================
  // Nhóm D — Lịch làm việc
  // ==========================================================
  test('D1 — Cập nhật đủ 7 ngày hợp lệ', async () => {
    const result = await new WorkScheduleService(prismaA).update(
      { schedules: fullWeekSchedules() },
      NOW
    );
    assert.equal(result.length, 7);
    assert.deepEqual(
      result.map((row) => row.dayOfWeek),
      [1, 2, 3, 4, 5, 6, 0]
    );
  });

  test('D2 — Từ chối trùng ngày, trùng khung, khung không hợp lệ', async () => {
    const service = new WorkScheduleService(prismaA);
    const duplicateDay = fullWeekSchedules();
    duplicateDay[6].dayOfWeek = 1;
    await assert.rejects(
      () => service.update({ schedules: duplicateDay }, NOW),
      (error) => statusOf(error) === 400
    );

    const duplicateSlot = fullWeekSchedules();
    duplicateSlot[0].activeSlots = [
      STANDARD_TIME_SLOTS[0],
      STANDARD_TIME_SLOTS[0],
    ];
    await assert.rejects(
      () => service.update({ schedules: duplicateSlot }, NOW),
      (error) => statusOf(error) === 400
    );

    const invalidSlot = fullWeekSchedules();
    invalidSlot[0].activeSlots = ['23:00 - 23:59'];
    await assert.rejects(
      () => service.update({ schedules: invalidSlot }, NOW),
      (error) => statusOf(error) === 400
    );
  });

  test('D3 — Không chặn khung/ngày đang có buổi giữ chỗ chưa diễn ra', async () => {
    const client = await createLinkedClient('D3');
    const ymd = '2099-07-18';
    const service = new SessionsService(prismaA);
    await service.create(
      {
        clientId: client.id,
        dateLabel: dateUtils.ymdToDisplayDate(ymd),
        time: STANDARD_TIME_SLOTS[3],
        workoutType: 'D3',
      },
      NOW
    );
    const scheduleService = new WorkScheduleService(prismaA);
    await assert.rejects(
      () =>
        scheduleService.createBlockedSlot(
          {
            dateLabel: dateUtils.ymdToDisplayDate(ymd),
            time: STANDARD_TIME_SLOTS[3],
            reason: `${BLOCK_PREFIX}_D3_SLOT`,
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
    await assert.rejects(
      () =>
        scheduleService.createBlockedSlot(
          {
            dateLabel: dateUtils.ymdToDisplayDate(ymd),
            time: 'ALL',
            reason: `${BLOCK_PREFIX}_D3_ALL`,
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
    const blockCount = await prismaA.blockedSlot.count({
      where: {
        blockedDate: dateUtils.toPrismaDate(ymd),
      },
    });
    assert.equal(blockCount, 0);
  });

  test('D4 — Xung đột ALL với khung riêng theo cả hai chiều', async () => {
    const service = new WorkScheduleService(prismaA);
    const ymd1 = '2099-07-19';
    await service.createBlockedSlot(
      {
        dateLabel: dateUtils.ymdToDisplayDate(ymd1),
        time: STANDARD_TIME_SLOTS[4],
        reason: `${BLOCK_PREFIX}_D4_SPEC`,
      },
      NOW
    );
    await assert.rejects(
      () =>
        service.createBlockedSlot(
          {
            dateLabel: dateUtils.ymdToDisplayDate(ymd1),
            time: 'ALL',
            reason: `${BLOCK_PREFIX}_D4_ALL`,
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );

    const ymd2 = '2099-07-20';
    await service.createBlockedSlot(
      {
        dateLabel: dateUtils.ymdToDisplayDate(ymd2),
        time: 'ALL',
        reason: `${BLOCK_PREFIX}_D4_ALL2`,
      },
      NOW
    );
    await assert.rejects(
      () =>
        service.createBlockedSlot(
          {
            dateLabel: dateUtils.ymdToDisplayDate(ymd2),
            time: STANDARD_TIME_SLOTS[4],
            reason: `${BLOCK_PREFIX}_D4_SPEC2`,
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
  });

  test('D5 — Thay đổi giờ làm việc ảnh hưởng buổi đã đặt bị từ chối kèm thông tin', async () => {
    const client = await createLinkedClient('D5');
    const ymd = await dateForWeekday(1, '2099-08-01');
    const service = new SessionsService(prismaA);
    const session = await service.create(
      {
        clientId: client.id,
        dateLabel: dateUtils.ymdToDisplayDate(ymd),
        time: STANDARD_TIME_SLOTS[6],
        workoutType: 'D5',
      },
      NOW
    );
    const dayOfWeek = dateUtils.resolveBusinessDate(ymd, NOW).dayOfWeek;
    const scheduleService = new WorkScheduleService(prismaA);
    let error;
    try {
      await scheduleService.update(
        { schedules: fullWeekSchedules({ [dayOfWeek]: [STANDARD_TIME_SLOTS[6]] }) },
        NOW
      );
    } catch (caught) {
      error = caught;
    }
    assert.ok(error);
    assert.equal(statusOf(error), 409);
    const response = error.getResponse();
    assert.ok(
      Array.isArray(response.affectedSessions) &&
        response.affectedSessions.some((item) => item.id === session.id)
    );
    const stored = await prismaA.workSchedule.findUnique({
      where: { dayOfWeek },
    });
    assert.ok(stored.activeSlots.includes(STANDARD_TIME_SLOTS[6]));
  });

  test('D6 — Tạo lịch đồng thời với chặn khung giờ: không tạo cả hai', async () => {
    const client = await createLinkedClient('D6');
    const ymd = '2099-07-22';
    const results = await Promise.allSettled([
      new SessionsService(prismaA).create(
        {
          clientId: client.id,
          dateLabel: dateUtils.ymdToDisplayDate(ymd),
          time: STANDARD_TIME_SLOTS[5],
          workoutType: 'D6',
        },
        NOW
      ),
      new WorkScheduleService(prismaB).createBlockedSlot(
        {
          dateLabel: dateUtils.ymdToDisplayDate(ymd),
          time: STANDARD_TIME_SLOTS[5],
          reason: `${BLOCK_PREFIX}_D6`,
        },
        NOW
      ),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const sessionCount = await prismaA.session.count({
      where: {
        sessionDateCanonical: dateUtils.toPrismaDate(ymd),
        time: STANDARD_TIME_SLOTS[5],
        status: 'Sắp tới',
      },
    });
    const blockCount = await prismaA.blockedSlot.count({
      where: {
        blockedDate: dateUtils.toPrismaDate(ymd),
        time: STANDARD_TIME_SLOTS[5],
      },
    });
    assert.equal(sessionCount + blockCount, 1);
  });

  test('D7 — Tạo lịch đồng thời với thay đổi lịch làm việc: dữ liệu nhất quán', async () => {
    const client = await createLinkedClient('D7');
    const ymd = await dateForWeekday(2, '2099-08-01');
    const dayOfWeek = dateUtils.resolveBusinessDate(ymd, NOW).dayOfWeek;
    const scheduleService = new WorkScheduleService(prismaB);
    let results;
    try {
      results = await Promise.allSettled([
        new SessionsService(prismaA).create(
          {
            clientId: client.id,
            dateLabel: dateUtils.ymdToDisplayDate(ymd),
            time: STANDARD_TIME_SLOTS[6],
            workoutType: 'D7',
          },
          NOW
        ),
        scheduleService.update(
          {
            schedules: fullWeekSchedules({
              [dayOfWeek]: [STANDARD_TIME_SLOTS[6]],
            }),
          },
          NOW
        ),
      ]);
    } finally {
      await setAllActiveSchedules();
    }
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);
    const sessionCount = await prismaA.session.count({
      where: {
        clientId: client.id,
        sessionDateCanonical: dateUtils.toPrismaDate(ymd),
        time: STANDARD_TIME_SLOTS[6],
        status: 'Sắp tới',
      },
    });
    if (sessionCount === 1) {
      const stored = await prismaA.workSchedule.findUnique({
        where: { dayOfWeek },
      });
      assert.ok(stored.activeSlots.includes(STANDARD_TIME_SLOTS[6]));
    } else {
      assert.equal(sessionCount, 0);
    }
  });

  test('D8 — Mở chặn nhưng khung vẫn không khả dụng do ngoài giờ làm việc', async () => {
    const ymd = await dateForWeekday(3, '2099-08-01');
    const dayOfWeek = dateUtils.resolveBusinessDate(ymd, NOW).dayOfWeek;
    const scheduleService = new WorkScheduleService(prismaA);
    try {
      await scheduleService.update(
        {
          schedules: fullWeekSchedules({
            [dayOfWeek]: [STANDARD_TIME_SLOTS[6]],
          }),
        },
        NOW
      );
      const created = await scheduleService.createBlockedSlot(
        {
          dateLabel: dateUtils.ymdToDisplayDate(ymd),
          time: STANDARD_TIME_SLOTS[6],
          reason: `${BLOCK_PREFIX}_D8`,
        },
        NOW
      );
      await scheduleService.removeBlockedSlot(created.id);
      const slots = await new SessionsService(prismaA).getSlotAvailability(
        dateUtils.ymdToDisplayDate(ymd),
        'PT',
        NOW
      );
      const slot = slots.find((item) => item.time === STANDARD_TIME_SLOTS[6]);
      assert.equal(slot.isAvailable, false);
      assert.equal(slot.unavailableReason, 'Ngoài giờ làm việc');
    } finally {
      await setAllActiveSchedules();
    }
  });

  test('D9 — Availability: thời gian đã qua và ẩn thông tin học viên khác với CLIENT', async () => {
    const client = await createLinkedClient('D9');
    const future = await new SessionsService(prismaA).create(
      {
        clientId: client.id,
        dateLabel: '25/07/2099',
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'D9',
      },
      NOW
    );
    const pastSlots = await new SessionsService(prismaA).getSlotAvailability(
      '01/05/2099',
      'PT',
      NOW
    );
    assert.ok(
      pastSlots.every((slot) => slot.unavailableReason === 'Thời gian đã qua')
    );

    const clientSlots = await new SessionsService(prismaA).getSlotAvailability(
      '25/07/2099',
      'CLIENT',
      NOW
    );
    const booked = clientSlots.find(
      (slot) => slot.time === STANDARD_TIME_SLOTS[0]
    );
    assert.equal(booked.isAvailable, false);
    assert.equal(booked.bookedBy, 'Đã có lịch');
    assert.equal(booked.sessionId, null);
    assert.ok(
      clientSlots.every(
        (slot) => slot.sessionId === null && slot.blockedSlotId === null
      )
    );
    assert.ok(!JSON.stringify(clientSlots).includes(client.name));
    assert.ok(future.id);
  });
}
