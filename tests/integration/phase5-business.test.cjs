// ============================================================
// Phase 5 — Business integration tests trên PostgreSQL TEST thật
// UC-07 contact/Zalo revision, UC-08 dashboard D11/D12, UC-09 InBody,
// UC-10 interaction history D13, UC-12 Client Portal.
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
const { getBackendLibs } = require('../helpers/http-test-app.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 5 PostgreSQL business tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { ClientPortalService } = loadBackend(
    'client-portal/client-portal.service.js'
  );
  const { ClientsService } = loadBackend('clients/clients.service.js');
  const { DashboardService } = loadBackend('dashboard/dashboard.service.js');
  const { InbodyService } = loadBackend('inbody/inbody.service.js');
  const { InteractionsService } = loadBackend(
    'interactions/interactions.service.js'
  );
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');
  const { hash } = getBackendLibs();

  const NOW = new Date('2099-06-15T03:00:00.000Z'); // 10:00 15/06/2099 VN
  const CONFIRM_NOW = new Date('2099-06-15T04:00:00.000Z');
  // 01:30 ngày 11/03/2097 giờ VN (UTC vẫn ngày 10/03) để test ranh giới ngày VN
  const DASH_NOW = new Date('2097-03-10T18:30:00.000Z');
  const NOTE_PREFIX = 'PHASE5_TEST';

  let prisma;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prisma.client.create({
      data: {
        name: `Phase 5 ${suffix}`,
        phone,
        goal: 'Kiểm thử Phase 5',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prisma.user.create({
      data: {
        phone,
        passwordHash: await hash('TestPass123!', 4),
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return { client, user };
  }

  function jwtFor(client, user) {
    return {
      userId: user.id,
      phone: user.phone,
      role: 'CLIENT',
      clientId: client.id,
      name: client.name,
    };
  }

  async function createSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prisma.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 5 test',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(
    clientId,
    session,
    requestedYmd,
    requestedTime
  ) {
    const originalYmd = dateUtils.fromPrismaDate(session.sessionDateCanonical);
    return prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: display(requestedYmd),
        requestedDate: dateUtils.toPrismaDate(requestedYmd),
        requestedTime,
        originalSessionDate: dateUtils.toPrismaDate(originalYmd),
        originalTime: session.time,
        reason: 'Phase 5 pending',
        status: 'PENDING',
      },
    });
  }

  async function installLogFailTrigger(clientId, suffix) {
    const fnName = `phase5_fail_log_${suffix}`;
    const triggerName = `phase5_fail_log_trg_${suffix}`;
    await prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger AS $$
       BEGIN
         IF NEW."clientId" = ${clientId} THEN
           RAISE EXCEPTION 'forced failure for phase5 rollback test';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql;`
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER ${triggerName} BEFORE INSERT ON "InteractionLog"
       FOR EACH ROW EXECUTE FUNCTION ${fnName}();`
    );
    return async () => {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS ${triggerName} ON "InteractionLog";`
      );
      await prisma.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS ${fnName}();`
      );
    };
  }

  function cleanupClientWhere() {
    return {
      OR: [
        { note: { startsWith: NOTE_PREFIX } },
        {
          AND: [
            { name: { startsWith: 'Phase 5 ' } },
            { NOT: { name: { startsWith: 'Phase 5 HTTP' } } },
          ],
        },
      ],
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({ where: cleanupClientWhere() });
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: cleanupClientWhere() })
        .catch(() => {});
      await prisma.$disconnect();
    }
  });

  // ==========================================================
  // Nhóm A — UC-07 Yêu cầu liên hệ
  // ==========================================================
  test('A1 — CLIENT gửi yêu cầu hợp lệ: trim, tăng revision 1, log CONTACT_SENT, không đổi gói/lịch tập', async () => {
    const linked = await createLinkedClient('A1', {
      packageTotal: 10,
      packageUsed: 3,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-05-01'),
      zaloRevision: 2,
      lastZaloMessage: 'Tin cũ',
      lastZaloTime: '2026-12-01T00:00:00.000Z',
    });
    const session = await createSession(
      linked.client.id,
      '2099-12-01',
      STANDARD_TIME_SLOTS[0]
    );

    const result = await new ClientPortalService(prisma).sendZaloMessage(
      jwtFor(linked.client, linked.user),
      { messageText: '   PT ơi đổi lịch  ', clientId: 999999 },
      NOW
    );

    assert.equal(result.success, true);
    assert.equal(result.zaloRevision, 3);
    assert.equal(result.hasUnreadZalo, true);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.hasUnreadZalo, true);
    assert.equal(dbClient.lastZaloMessage, 'PT ơi đổi lịch');
    assert.equal(dbClient.lastZaloTime, NOW.toISOString());
    assert.equal(dbClient.lastInteractionAt.getTime(), NOW.getTime());
    assert.equal(dbClient.zaloRevision, 3);
    assert.equal(dbClient.packageTotal, 10);
    assert.equal(dbClient.packageUsed, 3);
    assert.equal(
      dateUtils.fromPrismaDate(dbClient.lastWorkoutDate),
      '2099-05-01'
    );

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);

    const logs = await prisma.interactionLog.findMany({
      where: { clientId: linked.client.id },
    });
    assert.equal(logs.length, 1);
    assert.equal(logs[0].kind, 'CLIENT_CONTACT');
    assert.equal(logs[0].eventType, 'CONTACT_SENT');
    assert.equal(logs[0].content, '[Zalo OA - Học viên nhắn]: PT ơi đổi lịch');
    assert.equal(logs[0].nextAction, 'Phản hồi tin nhắn Zalo của học viên');
    assert.equal(logs[0].createdAt.getTime(), NOW.getTime());
  });

  test('A2 — Học viên Tạm nghỉ / Hết hạn vẫn gửi được yêu cầu liên hệ', async () => {
    for (const status of ['Tạm nghỉ', 'Hết hạn']) {
      const linked = await createLinkedClient(`A2_${status}`, { status });
      const result = await new ClientPortalService(prisma).sendZaloMessage(
        jwtFor(linked.client, linked.user),
        { messageText: `Xin hỗ trợ ${status}` },
        NOW
      );
      assert.equal(result.success, true);
      const db = await prisma.client.findUnique({
        where: { id: linked.client.id },
      });
      assert.equal(db.hasUnreadZalo, true);
      assert.equal(db.zaloRevision, 1);
      assert.equal(db.lastZaloMessage, `Xin hỗ trợ ${status}`);
    }
  });

  test('A3 — Học viên đã lưu trữ bị chặn gửi yêu cầu liên hệ', async () => {
    const linked = await createLinkedClient('A3', { isArchived: true });
    await assert.rejects(
      () =>
        new ClientPortalService(prisma).sendZaloMessage(
          jwtFor(linked.client, linked.user),
          { messageText: 'Không được gửi' },
          NOW
        ),
      (error) => statusOf(error) === 403
    );
    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, false);
    assert.equal(db.zaloRevision, 0);
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('A4 — Nội dung rỗng / toàn khoảng trắng bị chặn', async () => {
    const linked = await createLinkedClient('A4');
    const service = new ClientPortalService(prisma);
    for (const messageText of ['', '    ', undefined]) {
      await assert.rejects(
        () =>
          service.sendZaloMessage(
            jwtFor(linked.client, linked.user),
            { messageText },
            NOW
          ),
        (error) => statusOf(error) === 400
      );
    }
    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.zaloRevision, 0);
    assert.equal(db.hasUnreadZalo, false);
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('A5 — Gửi nhiều yêu cầu tăng revision đúng 1 mỗi lần, yêu cầu mới giữ hasUnreadZalo=true', async () => {
    const linked = await createLinkedClient('A5');
    const service = new ClientPortalService(prisma);
    const jwt = jwtFor(linked.client, linked.user);

    await service.sendZaloMessage(jwt, { messageText: 'Yêu cầu 1' }, NOW);
    const secondTime = new Date(NOW.getTime() + 60_000);
    await service.sendZaloMessage(
      jwt,
      { messageText: 'Yêu cầu 2' },
      secondTime
    );

    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.zaloRevision, 2);
    assert.equal(db.hasUnreadZalo, true);
    assert.equal(db.lastZaloMessage, 'Yêu cầu 2');
    assert.equal(db.lastZaloTime, secondTime.toISOString());
    const logs = await prisma.interactionLog.findMany({
      where: {
        clientId: linked.client.id,
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_SENT',
      },
    });
    assert.equal(logs.length, 2);
  });

  test('A6 — PT xác nhận đúng revision: tắt chờ liên hệ, giữ nội dung/thời điểm/revision, ghi CONTACT_CONFIRMED', async () => {
    const linked = await createLinkedClient('A6', {
      packageTotal: 8,
      packageUsed: 2,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-04-01'),
    });
    await new ClientPortalService(prisma).sendZaloMessage(
      jwtFor(linked.client, linked.user),
      { messageText: 'Nội dung chờ xử lý' },
      NOW
    );
    const before = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });

    const result = await new ClientsService(prisma).markZaloContacted(
      linked.client.id,
      { zaloRevision: before.zaloRevision },
      CONFIRM_NOW
    );
    assert.equal(result.hasUnreadZalo, false);
    assert.equal(result.alreadyConfirmed, false);

    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, false);
    assert.equal(db.zaloRevision, before.zaloRevision);
    assert.equal(db.lastZaloMessage, 'Nội dung chờ xử lý');
    assert.equal(db.lastZaloTime, before.lastZaloTime);
    assert.equal(db.lastInteractionAt.getTime(), CONFIRM_NOW.getTime());
    assert.equal(db.packageTotal, 8);
    assert.equal(db.packageUsed, 2);
    assert.equal(
      dateUtils.fromPrismaDate(db.lastWorkoutDate),
      '2099-04-01'
    );

    const confirmLogs = await prisma.interactionLog.findMany({
      where: {
        clientId: linked.client.id,
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_CONFIRMED',
      },
    });
    assert.equal(confirmLogs.length, 1);
    assert.match(confirmLogs[0].content, new RegExp(`#${before.zaloRevision}`));
  });

  test('A7 — PT xác nhận revision cũ nhận 409, giữ nguyên yêu cầu mới nhất và không ghi log', async () => {
    const linked = await createLinkedClient('A7');
    const portal = new ClientPortalService(prisma);
    const jwt = jwtFor(linked.client, linked.user);
    await portal.sendZaloMessage(jwt, { messageText: 'Yêu cầu cũ' }, NOW);
    await portal.sendZaloMessage(
      jwt,
      { messageText: 'Yêu cầu mới nhất' },
      new Date(NOW.getTime() + 5_000)
    );

    let caught;
    try {
      await new ClientsService(prisma).markZaloContacted(
        linked.client.id,
        { zaloRevision: 1 },
        CONFIRM_NOW
      );
    } catch (error) {
      caught = error;
    }
    assert.ok(caught);
    assert.equal(statusOf(caught), 409);
    assert.equal(caught.getResponse().currentZaloRevision, 2);

    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, true);
    assert.equal(db.zaloRevision, 2);
    assert.equal(db.lastZaloMessage, 'Yêu cầu mới nhất');
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      0
    );
  });

  test('A8 — Xác nhận lặp cùng revision idempotent, không tạo log trùng; yêu cầu mới không bị xóa', async () => {
    const linked = await createLinkedClient('A8');
    const portal = new ClientPortalService(prisma);
    const clientsService = new ClientsService(prisma);
    const jwt = jwtFor(linked.client, linked.user);

    await portal.sendZaloMessage(jwt, { messageText: 'Yêu cầu 1' }, NOW);
    await clientsService.markZaloContacted(
      linked.client.id,
      { zaloRevision: 1 },
      CONFIRM_NOW
    );
    const afterFirstConfirm = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const repeat = await clientsService.markZaloContacted(
      linked.client.id,
      { zaloRevision: 1 },
      new Date(CONFIRM_NOW.getTime() + 60_000)
    );
    assert.equal(repeat.alreadyConfirmed, true);
    assert.equal(repeat.hasUnreadZalo, false);
    const afterRepeat = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(
      afterRepeat.lastInteractionAt.getTime(),
      afterFirstConfirm.lastInteractionAt.getTime(),
      "xác nhận lặp không ghi đè lastInteractionAt"
    );
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      1
    );

    // Yêu cầu mới đến sau -> revision tăng, nội dung mới không bị xác nhận cũ xóa
    const later = new Date(CONFIRM_NOW.getTime() + 120_000);
    await portal.sendZaloMessage(jwt, { messageText: 'Yêu cầu 2' }, later);
    let staleError;
    try {
      await clientsService.markZaloContacted(
        linked.client.id,
        { zaloRevision: 1 },
        later
      );
    } catch (error) {
      staleError = error;
    }
    assert.equal(statusOf(staleError), 409);
    const afterStale = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(afterStale.hasUnreadZalo, true);
    assert.equal(afterStale.zaloRevision, 2);
    assert.equal(afterStale.lastZaloMessage, 'Yêu cầu 2');

    const confirmed = await clientsService.markZaloContacted(
      linked.client.id,
      { zaloRevision: 2 },
      new Date(later.getTime() + 60_000)
    );
    assert.equal(confirmed.hasUnreadZalo, false);
    const finalClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(finalClient.lastZaloMessage, 'Yêu cầu 2');
    assert.equal(finalClient.lastZaloTime, later.toISOString());
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      2
    );
  });

  test('A9 — Xác nhận khi không có yêu cầu chờ bị chặn', async () => {
    const linked = await createLinkedClient('A9');
    await assert.rejects(
      () =>
        new ClientsService(prisma).markZaloContacted(
          linked.client.id,
          { zaloRevision: 0 },
          NOW
        ),
      (error) => statusOf(error) === 409
    );
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('A10 — Rollback toàn bộ khi ghi log CONTACT_SENT thất bại', async () => {
    const linked = await createLinkedClient('A10', {
      hasUnreadZalo: false,
      zaloRevision: 4,
      lastZaloMessage: 'Tin trước',
    });
    const drop = await installLogFailTrigger(linked.client.id, 'contact_sent');
    try {
      await assert.rejects(
        () =>
          new ClientPortalService(prisma).sendZaloMessage(
            jwtFor(linked.client, linked.user),
            { messageText: 'Tin mới' },
            NOW
          ),
        () => true
      );
    } finally {
      await drop();
    }
    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, false);
    assert.equal(db.zaloRevision, 4);
    assert.equal(db.lastZaloMessage, 'Tin trước');
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('A11 — Rollback toàn bộ khi ghi log CONTACT_CONFIRMED thất bại', async () => {
    const linked = await createLinkedClient('A11');
    await new ClientPortalService(prisma).sendZaloMessage(
      jwtFor(linked.client, linked.user),
      { messageText: 'Tin cần xác nhận' },
      NOW
    );
    const before = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const drop = await installLogFailTrigger(
      linked.client.id,
      'contact_confirm'
    );
    try {
      await assert.rejects(
        () =>
          new ClientsService(prisma).markZaloContacted(
            linked.client.id,
            { zaloRevision: before.zaloRevision },
            CONFIRM_NOW
          ),
        () => true
      );
    } finally {
      await drop();
    }
    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.hasUnreadZalo, true);
    assert.equal(db.zaloRevision, before.zaloRevision);
    assert.equal(
      db.lastInteractionAt.getTime(),
      before.lastInteractionAt.getTime()
    );
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      0
    );
  });

  // ==========================================================
  // Nhóm B — UC-08 Dashboard
  // ==========================================================
  test('B1 — Dashboard chỉ tính học viên chưa lưu trữ cho tổng/đang tập/trạng thái', async () => {
    const todayYmd = dateUtils.getVietnamTodayYmd(DASH_NOW);
    const oldWorkout = dateUtils.toPrismaDate(
      dateUtils.addDaysYmd(todayYmd, -20)
    );
    const active = await createLinkedClient('B1Active', {
      lastWorkoutDate: oldWorkout,
    });
    const archived = await createLinkedClient('B1Archived', {
      isArchived: true,
      lastWorkoutDate: oldWorkout,
    });
    const service = new DashboardService(prisma);
    const summary = await service.getSummary(DASH_NOW);

    assert.ok(summary.totalClients >= 1);
    assert.ok(summary.activeClients >= 1);
    assert.ok(summary.activeClients <= summary.totalClients);
    assert.ok(summary.pausedClients >= 0);
    assert.ok(summary.expiredClients >= 0);
    assert.ok(
      summary.inactiveClients.some((c) => c.id === active.client.id),
      'học viên Đang tập chưa lưu trữ phải được tính'
    );
    assert.ok(
      !summary.inactiveClients.some((c) => c.id === archived.client.id),
      'học viên đã lưu trữ không được tính'
    );
  });

  test('B2 — Dashboard thống kê tuần theo thứ Hai–Chủ nhật giờ VN, không tính Đã hủy, không dùng createdAt', async () => {
    const linked = await createLinkedClient('B2');
    const todayYmd = dateUtils.getVietnamTodayYmd(DASH_NOW);
    const { startYmd, endYmd } = dateUtils.getVietnamWeekRangeYmd(DASH_NOW);
    const prevSundayYmd = dateUtils.addDaysYmd(startYmd, -1);
    const lastDayYmd = dateUtils.addDaysYmd(endYmd, -1);
    assert.notEqual(todayYmd, DASH_NOW.toISOString().slice(0, 10));

    const monday = await createSession(
      linked.client.id,
      startYmd,
      STANDARD_TIME_SLOTS[0],
      { status: 'Đã hoàn thành', createdAt: new Date('2020-01-01') }
    );
    const sunday = await createSession(
      linked.client.id,
      lastDayYmd,
      STANDARD_TIME_SLOTS[6],
      { status: 'Sắp tới' }
    );
    const cancelledInWeek = await createSession(
      linked.client.id,
      startYmd,
      STANDARD_TIME_SLOTS[1],
      { status: 'Đã hủy' }
    );
    const prevSunday = await createSession(
      linked.client.id,
      prevSundayYmd,
      STANDARD_TIME_SLOTS[2]
    );
    const nextMonday = await createSession(
      linked.client.id,
      endYmd,
      STANDARD_TIME_SLOTS[2]
    );
    const todaySession = await createSession(
      linked.client.id,
      todayYmd,
      STANDARD_TIME_SLOTS[3],
      { status: 'Sắp tới', createdAt: new Date('2020-01-01') }
    );
    const todayCancelled = await createSession(
      linked.client.id,
      todayYmd,
      STANDARD_TIME_SLOTS[4],
      { status: 'Đã hủy' }
    );
    assert.ok(monday && sunday && cancelledInWeek && prevSunday && nextMonday);

    const summary = await new DashboardService(prisma).getSummary(DASH_NOW);
    assert.equal(
      summary.sessionsThisWeek,
      3,
      'chỉ tính 3 buổi đúng tuần (gồm hôm nay), không tính hủy/ngoài tuần'
    );
    assert.ok(summary.todaySessions.some((s) => s.id === todaySession.id));
    assert.ok(
      !summary.todaySessions.some((s) => s.id === todayCancelled.id)
    );
  });

  test('B3 — Dashboard chỉ đếm yêu cầu PENDING còn hiệu lực và lưu INVALIDATED', async () => {
    const linked = await createLinkedClient('B3');
    const expiredSession = await createSession(
      linked.client.id,
      '2097-03-01',
      STANDARD_TIME_SLOTS[0]
    );
    const expiredRequest = await createPendingRequest(
      linked.client.id,
      expiredSession,
      '2097-04-01',
      STANDARD_TIME_SLOTS[1]
    );
    const validSession = await createSession(
      linked.client.id,
      '2097-04-10',
      STANDARD_TIME_SLOTS[0]
    );
    const validRequest = await createPendingRequest(
      linked.client.id,
      validSession,
      '2097-04-11',
      STANDARD_TIME_SLOTS[1]
    );

    const summary = await new DashboardService(prisma).getSummary(DASH_NOW);
    const dbExpired = await prisma.rescheduleRequest.findUnique({
      where: { id: expiredRequest.id },
    });
    const dbValid = await prisma.rescheduleRequest.findUnique({
      where: { id: validRequest.id },
    });
    assert.equal(dbExpired.status, 'INVALIDATED');
    assert.ok(dbExpired.invalidatedAt);
    assert.equal(dbValid.status, 'PENDING');
    assert.ok(summary.pendingRescheduleCount >= 1);
  });

  test('B4 — Dashboard cảnh báo chưa tập mốc 6/7 ngày, dùng createdAt nếu chưa từng tập, loại trạng thái/archived khác', async () => {
    const todayYmd = dateUtils.getVietnamTodayYmd(DASH_NOW);
    const dayDate = (offset) =>
      dateUtils.toPrismaDate(dateUtils.addDaysYmd(todayYmd, offset));

    const sixDays = await createLinkedClient('B4Six', {
      lastWorkoutDate: dayDate(-6),
    });
    const sevenDays = await createLinkedClient('B4Seven', {
      lastWorkoutDate: dayDate(-7),
      lastInteractionAt: new Date('2097-03-11T00:00:00.000Z'),
    });
    const neverTrainedOld = await createLinkedClient('B4Never', {
      lastWorkoutDate: null,
      createdAt: dayDate(-7),
    });
    const neverTrainedNew = await createLinkedClient('B4NeverNew', {
      lastWorkoutDate: null,
      createdAt: dayDate(-6),
    });
    const paused = await createLinkedClient('B4Paused', {
      status: 'Tạm nghỉ',
      lastWorkoutDate: dayDate(-20),
    });
    const expired = await createLinkedClient('B4Expired', {
      status: 'Hết hạn',
      lastWorkoutDate: dayDate(-20),
    });
    const archived = await createLinkedClient('B4Archived', {
      isArchived: true,
      lastWorkoutDate: dayDate(-20),
    });

    const summary = await new DashboardService(prisma).getSummary(DASH_NOW);
    const ourIds = new Set([
      sixDays.client.id,
      sevenDays.client.id,
      neverTrainedOld.client.id,
      neverTrainedNew.client.id,
      paused.client.id,
      expired.client.id,
      archived.client.id,
    ]);
    const ourInactive = summary.inactiveClients.filter((c) =>
      ourIds.has(c.id)
    );
    assert.deepEqual(
      ourInactive.map((c) => c.id).sort((a, b) => a - b),
      [sevenDays.client.id, neverTrainedOld.client.id].sort((a, b) => a - b)
    );
    const sevenItem = ourInactive.find((c) => c.id === sevenDays.client.id);
    assert.equal(sevenItem.inactiveDays, 7);
    const neverItem = ourInactive.find(
      (c) => c.id === neverTrainedOld.client.id
    );
    assert.equal(neverItem.inactiveDays, 7);
  });

  test('B5 — Ghi chú nội bộ / xác nhận liên hệ không làm mất cảnh báo lâu chưa tập', async () => {
    const todayYmd = dateUtils.getVietnamTodayYmd(DASH_NOW);
    const lastWorkout = dateUtils.addDaysYmd(todayYmd, -10);
    const linked = await createLinkedClient('B5', {
      lastWorkoutDate: dateUtils.toPrismaDate(lastWorkout),
      lastInteractionAt: DASH_NOW,
      packageTotal: 10,
      packageUsed: 2,
    });
    const dashboard = new DashboardService(prisma);
    let summary = await dashboard.getSummary(DASH_NOW);
    assert.ok(summary.inactiveClients.some((c) => c.id === linked.client.id));

    await new InteractionsService(prisma).create(
      { clientId: linked.client.id, content: 'Ghi chú mới' },
      DASH_NOW
    );
    await new ClientPortalService(prisma).sendZaloMessage(
      jwtFor(linked.client, linked.user),
      { messageText: 'Yêu cầu hỗ trợ' },
      DASH_NOW
    );
    const beforeConfirm = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    await new ClientsService(prisma).markZaloContacted(
      linked.client.id,
      { zaloRevision: beforeConfirm.zaloRevision },
      new Date(DASH_NOW.getTime() + 60_000)
    );

    const after = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dateUtils.fromPrismaDate(after.lastWorkoutDate), lastWorkout);
    assert.equal(after.packageTotal, 10);
    assert.equal(after.packageUsed, 2);
    summary = await dashboard.getSummary(DASH_NOW);
    const item = summary.inactiveClients.find(
      (c) => c.id === linked.client.id
    );
    assert.ok(item, 'cảnh báo lâu chưa tập phải còn sau ghi chú/xác nhận liên hệ');
    assert.equal(item.inactiveDays, 10);
  });

  test('B6 — Dashboard danh sách yêu cầu liên hệ: chỉ chưa lưu trữ, mới nhất theo lastZaloTime, đồng bộ khi xác nhận', async () => {
    const older = await createLinkedClient('B6Older', {
      hasUnreadZalo: true,
      lastZaloMessage: 'Cũ hơn',
      lastZaloTime: '2097-03-10T10:00:00.000Z',
      zaloRevision: 1,
    });
    const newer = await createLinkedClient('B6Newer', {
      hasUnreadZalo: true,
      lastZaloMessage: 'Mới hơn',
      lastZaloTime: '2097-03-10T15:00:00.000Z',
      zaloRevision: 2,
    });
    const archived = await createLinkedClient('B6Archived', {
      isArchived: true,
      hasUnreadZalo: true,
      lastZaloMessage: 'Archived',
      lastZaloTime: '2097-03-10T16:00:00.000Z',
    });
    const dashboard = new DashboardService(prisma);
    let summary = await dashboard.getSummary(DASH_NOW);
    const ourRequests = summary.contactRequests.filter((c) =>
      [older.client.id, newer.client.id, archived.client.id].includes(c.id)
    );
    assert.equal(ourRequests.length, 2);
    assert.equal(ourRequests[0].id, newer.client.id);
    assert.equal(ourRequests[0].lastZaloMessage, 'Mới hơn');
    assert.equal(ourRequests[0].zaloRevision, 2);
    assert.ok(!ourRequests.some((c) => c.id === archived.client.id));

    await new ClientsService(prisma).markZaloContacted(
      newer.client.id,
      { zaloRevision: 2 },
      DASH_NOW
    );
    summary = await dashboard.getSummary(DASH_NOW);
    assert.ok(!summary.contactRequests.some((c) => c.id === newer.client.id));
    assert.ok(summary.contactRequests.some((c) => c.id === older.client.id));
  });

  test('B7 — Dashboard chỉ thống kê InBody của học viên chưa lưu trữ', async () => {
    const active = await createLinkedClient('B7Active');
    const archived = await createLinkedClient('B7Archived', {
      isArchived: true,
    });
    const todayYmd = dateUtils.getVietnamTodayYmd(DASH_NOW);
    await prisma.inBodyRecord.create({
      data: {
        clientId: active.client.id,
        measuredAt: dateUtils.toPrismaDate(todayYmd),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    await prisma.inBodyRecord.create({
      data: {
        clientId: archived.client.id,
        measuredAt: dateUtils.toPrismaDate(todayYmd),
        weight: 80,
        bodyFat: 25,
        muscleMass: 30,
        bmi: 24,
      },
    });
    const summary = await new DashboardService(prisma).getSummary(DASH_NOW);
    assert.ok(
      summary.totalInBodyRecords >= 1,
      'phải có ít nhất bản ghi InBody của học viên chưa lưu trữ'
    );
    // Bản ghi của học viên chưa lưu trữ có tồn tại; bản ghi archived vẫn giữ trong DB
    assert.equal(
      await prisma.inBodyRecord.count({
        where: { clientId: active.client.id },
      }),
      1
    );
    assert.equal(
      await prisma.inBodyRecord.count({
        where: { clientId: archived.client.id },
      }),
      1
    );
  });

  // ==========================================================
  // Nhóm C — UC-09 InBody
  // ==========================================================
  test('C1 — Thêm bản ghi InBody hợp lệ, không đổi gói/lastWorkoutDate', async () => {
    const linked = await createLinkedClient('C1', {
      packageTotal: 10,
      packageUsed: 3,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-04-02'),
    });
    const todayYmd = dateUtils.getVietnamTodayYmd(NOW);
    const measuredYmd = dateUtils.addDaysYmd(todayYmd, -1);
    const record = await new InbodyService(prisma).create(
      {
        clientId: linked.client.id,
        measuredAt: `${measuredYmd}T12:00:00.000Z`,
        weight: 70.5,
        bodyFat: 22.5,
        muscleMass: 31.2,
        bmi: 23.4,
        note: '  Ghi chú đo  ',
      },
      NOW
    );
    assert.equal(record.weight, 70.5);
    assert.equal(record.bodyFat, 22.5);
    assert.equal(record.muscleMass, 31.2);
    assert.equal(record.bmi, 23.4);
    assert.equal(record.note, 'Ghi chú đo');
    assert.equal(dateUtils.fromPrismaDate(record.measuredAt), measuredYmd);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.packageTotal, 10);
    assert.equal(dbClient.packageUsed, 3);
    assert.equal(
      dateUtils.fromPrismaDate(dbClient.lastWorkoutDate),
      '2099-04-02'
    );
  });

  test('C2 — Ngày đo tương lai bị chặn', async () => {
    const linked = await createLinkedClient('C2');
    const todayYmd = dateUtils.getVietnamTodayYmd(NOW);
    const futureYmd = dateUtils.addDaysYmd(todayYmd, 1);
    await assert.rejects(
      () =>
        new InbodyService(prisma).create(
          {
            clientId: linked.client.id,
            measuredAt: `${futureYmd}T12:00:00.000Z`,
            weight: 70,
            bodyFat: 20,
            muscleMass: 30,
            bmi: 22,
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    assert.equal(
      await prisma.inBodyRecord.count({ where: { clientId: linked.client.id } }),
      0
    );
  });

  test('C3 — Dữ liệu số không hữu hạn / phần trăm ngoài 0–100 bị chặn', async () => {
    const linked = await createLinkedClient('C3');
    const service = new InbodyService(prisma);
    const base = {
      clientId: linked.client.id,
      weight: 70,
      bodyFat: 20,
      muscleMass: 30,
      bmi: 22,
    };
    const invalidPayloads = [
      { ...base, weight: NaN },
      { ...base, weight: Infinity },
      { ...base, weight: 0 },
      { ...base, weight: -5 },
      { ...base, muscleMass: NaN },
      { ...base, muscleMass: 0 },
      { ...base, bmi: Infinity },
      { ...base, bmi: 0 },
      { ...base, bodyFat: -1 },
      { ...base, bodyFat: 101 },
      { ...base, bodyFat: NaN },
    ];
    for (const payload of invalidPayloads) {
      await assert.rejects(
        () => service.create(payload, NOW),
        (error) => statusOf(error) === 400
      );
    }
    assert.equal(
      await prisma.inBodyRecord.count({ where: { clientId: linked.client.id } }),
      0
    );
  });

  test('C4 — Không thêm/sửa/xóa InBody của hồ sơ đã lưu trữ; PT vẫn xem được lịch sử', async () => {
    const linked = await createLinkedClient('C4', { isArchived: true });
    const record = await prisma.inBodyRecord.create({
      data: {
        clientId: linked.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-04-01'),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    const service = new InbodyService(prisma);
    await assert.rejects(
      () =>
        service.create(
          {
            clientId: linked.client.id,
            weight: 72,
            bodyFat: 21,
            muscleMass: 30,
            bmi: 23,
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () => service.update(record.id, { weight: 72 }, NOW),
      (error) => statusOf(error) === 400
    );
    await assert.rejects(
      () => service.remove(record.id),
      (error) => statusOf(error) === 400
    );
    const history = await service.findAll(linked.client.id);
    assert.equal(history.length, 1);
    assert.equal(history[0].id, record.id);
    const detail = await new ClientsService(prisma).findOne(linked.client.id);
    assert.equal(detail.inBodyRecords.length, 1);
  });

  test('C5 — CLIENT chỉ xem InBody của mình, sắp xếp đúng ngày đo; Tạm nghỉ/Hết hạn vẫn xem được', async () => {
    const linked = await createLinkedClient('C5', { status: 'Tạm nghỉ' });
    const other = await createLinkedClient('C5Other');
    const oldRecord = await prisma.inBodyRecord.create({
      data: {
        clientId: linked.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-04-01'),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    const newRecord = await prisma.inBodyRecord.create({
      data: {
        clientId: linked.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-05-01'),
        weight: 69,
        bodyFat: 19,
        muscleMass: 31,
        bmi: 21.5,
      },
    });
    await prisma.inBodyRecord.create({
      data: {
        clientId: other.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-06-01'),
        weight: 80,
        bodyFat: 25,
        muscleMass: 32,
        bmi: 25,
      },
    });
    const records = await new ClientPortalService(prisma).getInbody(
      jwtFor(linked.client, linked.user)
    );
    assert.equal(records.length, 2);
    assert.deepEqual(
      records.map((item) => item.id),
      [newRecord.id, oldRecord.id]
    );
    assert.ok(records.every((item) => item.clientId === linked.client.id));
    assert.ok(!JSON.stringify(records).includes(other.client.name));
  });

  // ==========================================================
  // Nhóm D — UC-10 Ghi chú nội bộ & lịch sử
  // ==========================================================
  test('D1 — PT thêm ghi chú nội bộ hợp lệ, ghi đúng kind/eventType/thời điểm, không đổi ngày tương tác/ngày tập/gói/Zalo', async () => {
    const linked = await createLinkedClient('D1', {
      packageTotal: 12,
      packageUsed: 4,
      hasUnreadZalo: true,
      zaloRevision: 5,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-04-05'),
    });
    const before = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const log = await new InteractionsService(prisma).create(
      {
        clientId: linked.client.id,
        content: '  Nội dung nội bộ  ',
        nextAction: '  Việc tiếp theo  ',
      },
      NOW
    );
    assert.equal(log.kind, 'INTERNAL_NOTE');
    assert.equal(log.eventType, 'NOTE_CREATED');
    assert.equal(log.content, 'Nội dung nội bộ');
    assert.equal(log.nextAction, 'Việc tiếp theo');
    assert.equal(log.createdAt.getTime(), NOW.getTime());

    const after = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(
      after.lastInteractionAt.getTime(),
      before.lastInteractionAt.getTime()
    );
    assert.equal(
      dateUtils.fromPrismaDate(after.lastWorkoutDate),
      '2099-04-05'
    );
    assert.equal(after.packageTotal, 12);
    assert.equal(after.packageUsed, 4);
    assert.equal(after.hasUnreadZalo, true);
    assert.equal(after.zaloRevision, 5);
  });

  test('D2 — Ghi chú rỗng / toàn khoảng trắng bị chặn', async () => {
    const linked = await createLinkedClient('D2');
    for (const content of ['', '   ']) {
      await assert.rejects(
        () =>
          new InteractionsService(prisma).create(
            { clientId: linked.client.id, content },
            NOW
          ),
        (error) => statusOf(error) === 400
      );
    }
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('D3 — Hồ sơ đã lưu trữ không được thêm ghi chú', async () => {
    const linked = await createLinkedClient('D3', { isArchived: true });
    await assert.rejects(
      () =>
        new InteractionsService(prisma).create(
          { clientId: linked.client.id, content: 'Không được thêm' },
          NOW
        ),
      (error) => statusOf(error) === 400
    );
    assert.equal(
      await prisma.interactionLog.count({
        where: { clientId: linked.client.id },
      }),
      0
    );
  });

  test('D4 — CLIENT không đọc được ghi chú nội bộ / ghi chú chung của PT', async () => {
    const linked = await createLinkedClient('D4', {
      note: 'GHI_CHU_NOI_BO_CLIENT_SECRET',
    });
    await new InteractionsService(prisma).create(
      {
        clientId: linked.client.id,
        content: 'NOI_DUNG_GHI_CHU_NOI_BO_SECRET',
      },
      NOW
    );
    const portal = new ClientPortalService(prisma);
    const jwt = jwtFor(linked.client, linked.user);
    const profile = await portal.getProfile(jwt);
    const sessions = await portal.getSessions(jwt, NOW);
    const serialized = JSON.stringify({ profile, sessions });
    assert.ok(!serialized.includes('GHI_CHU_NOI_BO_CLIENT_SECRET'));
    assert.ok(!serialized.includes('NOI_DUNG_GHI_CHU_NOI_BO_SECRET'));
    assert.equal("note" in profile, false);
    assert.equal("interactionLogs" in profile, false);
  });

  test('D5 — Log legacy kind/eventType = null được giữ nguyên, không tự phân loại', async () => {
    const linked = await createLinkedClient('D5');
    const legacy = await prisma.interactionLog.create({
      data: {
        clientId: linked.client.id,
        content: 'Log legacy',
        nextAction: '',
        kind: null,
        eventType: null,
      },
    });
    await new InteractionsService(prisma).create(
      { clientId: linked.client.id, content: 'Log mới' },
      NOW
    );
    const logs = await new InteractionsService(prisma).findAll(
      linked.client.id
    );
    const foundLegacy = logs.find((item) => item.id === legacy.id);
    assert.ok(foundLegacy);
    assert.equal(foundLegacy.kind, null);
    assert.equal(foundLegacy.eventType, null);
    assert.equal(foundLegacy.content, 'Log legacy');
  });

  // ==========================================================
  // Nhóm E — UC-12 Client Portal
  // ==========================================================
  test('E1 — Hồ sơ Cổng học viên tính đúng remaining/scheduled/availableToBook', async () => {
    const linked = await createLinkedClient('E1', {
      packageTotal: 10,
      packageUsed: 3,
      status: 'Hết hạn',
    });
    const future = await createSession(
      linked.client.id,
      '2099-12-20',
      STANDARD_TIME_SLOTS[0]
    );
    await createSession(
      linked.client.id,
      '2099-12-21',
      STANDARD_TIME_SLOTS[1]
    );
    await createSession(linked.client.id, '2099-12-22', STANDARD_TIME_SLOTS[2], {
      status: 'Đã hủy',
    });
    await createSession(
      linked.client.id,
      '2099-05-01',
      STANDARD_TIME_SLOTS[3],
      { status: 'Sắp tới' }
    );
    assert.ok(future);

    const profile = await new ClientPortalService(prisma).getProfile(
      jwtFor(linked.client, linked.user)
    );
    assert.equal(profile.packageTotal, 10);
    assert.equal(profile.packageUsed, 3);
    assert.equal(profile.status, 'Hết hạn');
    assert.equal(profile.remainingSessions, 7);
    assert.equal(profile.scheduledSessions, 3);
    assert.equal(profile.availableToBook, 4);
  });

  test('E2 — Học viên Tạm nghỉ / Hết hạn vẫn tra cứu được; đã lưu trữ bị chặn', async () => {
    for (const status of ['Tạm nghỉ', 'Hết hạn']) {
      const linked = await createLinkedClient(`E2_${status}`, { status });
      const portal = new ClientPortalService(prisma);
      const jwt = jwtFor(linked.client, linked.user);
      const profile = await portal.getProfile(jwt);
      const sessions = await portal.getSessions(jwt, NOW);
      const inbody = await portal.getInbody(jwt);
      assert.equal(profile.id, linked.client.id);
      assert.ok(Array.isArray(sessions.sessions));
      assert.ok(Array.isArray(inbody));
    }

    const archived = await createLinkedClient('E2Archived', {
      isArchived: true,
    });
    const portal = new ClientPortalService(prisma);
    const jwt = jwtFor(archived.client, archived.user);
    await assert.rejects(
      () => portal.getProfile(jwt),
      (error) => statusOf(error) === 403
    );
    await assert.rejects(
      () => portal.getSessions(jwt, NOW),
      (error) => statusOf(error) === 403
    );
  });

  test('E3 — Lịch tập Portal: đúng chủ sở hữu, bốn trạng thái, yêu cầu đổi lịch nhất quán, không lộ dữ liệu', async () => {
    const a = await createLinkedClient('E3A');
    const b = await createLinkedClient('E3B');
    const s1 = await createSession(
      a.client.id,
      '2099-12-30',
      STANDARD_TIME_SLOTS[0],
      { status: 'Sắp tới' }
    );
    const s2 = await createSession(
      a.client.id,
      '2099-12-30',
      STANDARD_TIME_SLOTS[1],
      { status: 'Đã hoàn thành' }
    );
    const s3 = await createSession(
      a.client.id,
      '2099-12-30',
      STANDARD_TIME_SLOTS[2],
      { status: 'Đã hủy' }
    );
    const s4 = await createSession(
      a.client.id,
      '2099-12-30',
      STANDARD_TIME_SLOTS[3],
      { status: 'Vắng mặt' }
    );
    const sessionB = await createSession(
      b.client.id,
      '2099-12-30',
      STANDARD_TIME_SLOTS[4]
    );
    const request = await createPendingRequest(
      a.client.id,
      s1,
      '2099-12-31',
      STANDARD_TIME_SLOTS[5]
    );
    const result = await new ClientPortalService(prisma).getSessions(
      jwtFor(a.client, a.user),
      NOW
    );
    assert.equal(result.sessions.length, 4);
    assert.ok(result.sessions.every((s) => s.clientId === a.client.id));
    assert.ok(!result.sessions.some((s) => s.id === sessionB.id));
    assert.deepEqual(
      new Set(result.sessions.map((s) => s.status)),
      new Set(['Sắp tới', 'Đã hoàn thành', 'Đã hủy', 'Vắng mặt'])
    );
    assert.equal(result.rescheduleRequests.length, 1);
    assert.equal(result.rescheduleRequests[0].id, request.id);
    assert.equal(result.rescheduleRequests[0].status, 'PENDING');
  });

  test('E4 — Response học viên không lộ passwordHash, mật khẩu khởi tạo hoặc ghi chú nội bộ', async () => {
    const linked = await createLinkedClient('E4', {
      note: 'CLIENT_INTERNAL_NOTE_SHOULD_NOT_LEAK',
    });
    const portal = new ClientPortalService(prisma);
    const jwt = jwtFor(linked.client, linked.user);
    const payloads = [
      await portal.getProfile(jwt),
      await portal.getSessions(jwt, NOW),
      await portal.getInbody(jwt),
    ];
    const serialized = JSON.stringify(payloads);
    assert.ok(!serialized.includes('passwordHash'));
    assert.ok(!serialized.includes('initialPassword'));
    assert.ok(!serialized.includes('CLIENT_INTERNAL_NOTE_SHOULD_NOT_LEAK'));
    assert.ok(!serialized.includes(linked.user.passwordHash));
  });
}
