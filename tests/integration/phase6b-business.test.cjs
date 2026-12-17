// ============================================================
// Phase 6B — Targeted PostgreSQL integration tests
// AUD-04 interaction integrity, AUD-07 concurrency/lifecycle gaps,
// AUD-11 API validation on real test database.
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
    'Phase 6B PostgreSQL business/concurrency tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const { RescheduleRequestsService } = loadBackend(
    'reschedule-requests/reschedule-requests.service.js'
  );
  const { InteractionsService } = loadBackend('interactions/interactions.service.js');
  const { ClientsService } = loadBackend('clients/clients.service.js');
  const { InbodyService } = loadBackend('inbody/inbody.service.js');
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS, SESSION_STATUS, REMINDER_STATUS } = loadBackend(
    'sessions/sessions.constants.js'
  );

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 VN
  const NOTE_PREFIX = 'PHASE6B_TEST';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const FUTURE_YMD = '2099-07-20';

  let prismaA;
  let prismaB;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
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

  async function createClient(suffix, overrides = {}, withUser = true) {
    const phone = makeUniquePhone();
    const client = await prismaA.client.create({
      data: {
        name: `Phase 6B ${suffix}`,
        phone,
        goal: 'Kiểm thử Phase 6B',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    let user = null;
    if (withUser) {
      user = await prismaA.user.create({
        data: {
          phone,
          passwordHash: 'test-only-hash',
          name: client.name,
          role: 'CLIENT',
          clientId: client.id,
        },
      });
    }
    return { client, user };
  }

  async function createSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prismaA.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 6B test',
        status: 'Sắp tới',
        reminderStatus: 'Chưa nhắc',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(clientId, session, requestedYmd, requestedTime, status = 'PENDING') {
    const originalYmd = dateUtils.fromPrismaDate(session.sessionDateCanonical);
    return prismaA.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: display(requestedYmd),
        requestedDate: dateUtils.toPrismaDate(requestedYmd),
        requestedTime,
        originalSessionDate: dateUtils.toPrismaDate(originalYmd),
        originalTime: session.time,
        reason: 'Phase 6B pending',
        status,
      },
    });
  }

  before(async () => {
    prismaA = createTestPrisma(config);
    prismaB = createTestPrisma(config);
    await assertTestDbReady(prismaA, config);
    await prismaA.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    await setAllActiveSchedules();
  });

  after(async () => {
    if (prismaA) {
      await prismaA.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await setAllActiveSchedules().catch(() => {});
      await prismaA.$disconnect();
    }
    if (prismaB) await prismaB.$disconnect();
  });

  test('C-direct — Hai PT đổi lịch trực tiếp đồng thời vào cùng slot: chỉ một thắng, slot còn 1 buổi', async () => {
    const a = await createClient('DIRECT_A');
    const b = await createClient('DIRECT_B');
    const sourceSlot = STANDARD_TIME_SLOTS[0];
    const targetSlot = STANDARD_TIME_SLOTS[3];
    const sessionA = await createSession(a.client.id, '2099-07-21', sourceSlot);
    const sessionB = await createSession(b.client.id, '2099-07-22', sourceSlot);

    const results = await Promise.allSettled([
      new SessionsService(prismaA).reschedule(
        sessionA.id,
        { dateLabel: display(FUTURE_YMD), time: targetSlot },
        NOW
      ),
      new SessionsService(prismaB).reschedule(
        sessionB.id,
        { dateLabel: display(FUTURE_YMD), time: targetSlot },
        NOW
      ),
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const rejected = results.find((r) => r.status === 'rejected');
    assert.ok(rejected);
    assert.equal(statusOf(rejected.reason), 409);

    const activeAtTarget = await prismaA.session.count({
      where: {
        sessionDateCanonical: dateUtils.toPrismaDate(FUTURE_YMD),
        time: targetSlot,
        status: SESSION_STATUS.SCHEDULED,
      },
    });
    assert.equal(activeAtTarget, 1);

    const dbA = await prismaA.session.findUnique({ where: { id: sessionA.id } });
    const dbB = await prismaA.session.findUnique({ where: { id: sessionB.id } });
    const moved = [dbA, dbB].filter(
      (s) =>
        dateUtils.fromPrismaDate(s.sessionDateCanonical) === FUTURE_YMD &&
        s.time === targetSlot
    );
    assert.equal(moved.length, 1);
    const unchanged = [dbA, dbB].find(
      (s) =>
        dateUtils.fromPrismaDate(s.sessionDateCanonical) !== FUTURE_YMD ||
        s.time !== targetSlot
    );
    assert.equal(unchanged.status, SESSION_STATUS.SCHEDULED);
  });

  test('C-remind — Hai yêu cầu nhắc lịch đồng thời: idempotent, chỉ 1 log REMINDER_CONFIRMED', async () => {
    const linked = await createClient('REMIND');
    const session = await createSession(
      linked.client.id,
      '2099-07-23',
      STANDARD_TIME_SLOTS[0]
    );

    const results = await Promise.allSettled([
      new SessionsService(prismaA).remind(session.id, NOW),
      new SessionsService(prismaB).remind(session.id, NOW),
    ]);

    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2);
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.reminderStatus, REMINDER_STATUS.REMINDED);
    assert.equal(dbSession.status, SESSION_STATUS.SCHEDULED);
    const logs = await prismaA.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'SYSTEM_EVENT',
        eventType: 'REMINDER_CONFIRMED',
      },
    });
    assert.equal(logs, 1);
  });

  test('MISSING-USER — Sessions.create từ chối học viên thiếu tài khoản liên kết', async () => {
    const raw = await createClient('NOUSER_SESSION', {}, false);
    const service = new SessionsService(prismaA);

    await assert.rejects(
      () =>
        service.create(
          {
            clientId: raw.client.id,
            dateLabel: display(FUTURE_YMD),
            time: STANDARD_TIME_SLOTS[0],
            workoutType: 'Không có tài khoản',
          },
          NOW
        ),
      (error) =>
        statusOf(error) === 400 &&
        /tài khoản liên kết hợp lệ/.test(error.message)
    );

    const count = await prismaA.session.count({
      where: { clientId: raw.client.id },
    });
    assert.equal(count, 0);
  });

  test('MISSING-USER — approve reschedule từ chối học viên thiếu tài khoản liên kết', async () => {
    const raw = await createClient('NOUSER_APPROVE', {}, false);
    const session = await createSession(
      raw.client.id,
      '2099-07-24',
      STANDARD_TIME_SLOTS[1]
    );
    const request = await createPendingRequest(
      raw.client.id,
      session,
      '2099-07-25',
      STANDARD_TIME_SLOTS[2]
    );

    const service = new RescheduleRequestsService(prismaA);
    await assert.rejects(
      () => service.approve(request.id, {}, NOW),
      (error) =>
        statusOf(error) === 400 &&
        /tài khoản liên kết hợp lệ/.test(error.message)
    );

    const dbRequest = await prismaA.rescheduleRequest.findUnique({
      where: { id: request.id },
    });
    const dbSession = await prismaA.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbRequest.status, 'PENDING');
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-07-24'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
  });

  test('AUD-04 — Chỉ INTERNAL_NOTE active được toggle/delete; event/contact/legacy/archived bị từ chối', async () => {
    const linked = await createClient('INTERACTION_POLICY');
    const service = new InteractionsService(prismaA);

    const note = await service.create(
      { clientId: linked.client.id, content: 'Ghi chú được sửa', nextAction: 'Việc A' },
      NOW
    );
    const toggled = await service.toggleAction(note.id);
    assert.equal(toggled.isActionDone, true);
    const removed = await service.remove(note.id);
    assert.match(removed.message, /Đã xóa/);
    assert.equal(
      await prismaA.interactionLog.count({ where: { id: note.id } }),
      0
    );

    const eventLog = await prismaA.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Hoàn thành buổi',
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    const contactLog = await prismaA.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Liên hệ',
        nextAction: 'Trả lời',
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_SENT',
      },
    });
    const legacyLog = await prismaA.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Legacy null',
        nextAction: 'Không được sửa',
      },
    });

    for (const protectedLog of [eventLog, contactLog, legacyLog]) {
      await assert.rejects(
        () => service.toggleAction(protectedLog.id),
        (error) => statusOf(error) === 400
      );
      await assert.rejects(
        () => service.remove(protectedLog.id),
        (error) => statusOf(error) === 400
      );
      const unchanged = await prismaA.interactionLog.findUnique({
        where: { id: protectedLog.id },
      });
      assert.ok(unchanged);
      assert.equal(unchanged.isActionDone, false);
      assert.equal(unchanged.content, protectedLog.content);
    }

    await assert.rejects(
      () => service.toggleAction(999999999),
      (error) => statusOf(error) === 404
    );
    await assert.rejects(
      () => service.remove(999999999),
      (error) => statusOf(error) === 404
    );

    const archived = await createClient('INTERACTION_ARCHIVED', {
      isArchived: true,
    });
    const archivedNote = await prismaA.interactionLog.create({
      data: {
        clientId: archived.client.id,
        content: 'Ghi chú đã lưu trữ',
        kind: 'INTERNAL_NOTE',
        eventType: 'NOTE_CREATED',
      },
    });
    await assert.rejects(
      () => service.toggleAction(archivedNote.id),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () => service.remove(archivedNote.id),
      (error) => statusOf(error) === 400
    );
    const archivedLog = await prismaA.interactionLog.findUnique({
      where: { id: archivedNote.id },
    });
    assert.ok(archivedLog);
    assert.equal(archivedLog.isActionDone, false);
  });

  test('AUD-04 — Archive đồng thời với toggle note: không mutation nào sau khi đã lưu trữ', async () => {
    const linked = await createClient('ARCHIVE_RACE');
    const note = await prismaA.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Ghi chú race',
        kind: 'INTERNAL_NOTE',
        eventType: 'NOTE_CREATED',
      },
    });

    const results = await Promise.allSettled([
      new ClientsService(prismaA).remove(linked.client.id, NOW),
      new InteractionsService(prismaB).toggleAction(note.id),
    ]);

    assert.equal(results[0].status, 'fulfilled');
    const toggleFulfilled = results[1].status === 'fulfilled';
    if (!toggleFulfilled) {
      assert.equal(statusOf(results[1].reason), 400);
    }

    const dbClient = await prismaA.client.findUnique({
      where: { id: linked.client.id },
    });
    const dbLog = await prismaA.interactionLog.findUnique({
      where: { id: note.id },
    });
    assert.equal(dbClient.isArchived, true);
    assert.ok(dbLog);
    assert.equal(dbLog.isActionDone, toggleFulfilled);
  });

  test('AUD-11 — clientId=0/âm bị 400; không truyền clientId vẫn trả danh sách; InBody PATCH rỗng bị 400', async () => {
    const linked = await createClient('VALIDATION');
    const inbody = new InbodyService(prismaA);
    const interactions = new InteractionsService(prismaA);

    for (const invalidId of [0, -1]) {
      await assert.rejects(
        () => inbody.findAll(invalidId),
        (error) => statusOf(error) === 400
      );
      await assert.rejects(
        () => interactions.findAll(invalidId),
        (error) => statusOf(error) === 400
      );
    }
    assert.ok(Array.isArray(await inbody.findAll(undefined)));
    assert.ok(Array.isArray(await interactions.findAll(undefined)));
    assert.deepEqual(await inbody.findAll(linked.client.id), []);

    const created = await inbody.create(
      {
        clientId: linked.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-06-10').toISOString(),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
      NOW
    );
    await assert.rejects(
      () => inbody.update(created.id, {}, NOW),
      (error) => statusOf(error) === 400
    );
    const unchanged = await prismaA.inBodyRecord.findUnique({
      where: { id: created.id },
    });
    assert.equal(unchanged.weight, 70);
  });
}
