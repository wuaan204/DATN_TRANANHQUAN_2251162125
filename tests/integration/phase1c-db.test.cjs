// ============================================================
// Integration test Phase 1C trên PostgreSQL TEST thật.
// - Chỉ chạy khi có cấu hình database test (.env.test).
// - Fail-closed qua tests/helpers/test-db.cjs (không dùng production/audit).
// - Kiểm tra trạng thái cuối cùng trong DB, không chỉ HTTP/service response.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend } = require('../helpers/backend.cjs');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 1C PostgreSQL integration tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const { SessionsService } = loadBackend('sessions/sessions.service.js');
  const { RescheduleRequestsService } = loadBackend(
    'reschedule-requests/reschedule-requests.service.js'
  );
  const { WorkScheduleService } = loadBackend('work-schedule/work-schedule.service.js');
  const { DashboardService } = loadBackend('dashboard/dashboard.service.js');
  const { ClientPortalService } = loadBackend('client-portal/client-portal.service.js');
  const { InteractionsService } = loadBackend('interactions/interactions.service.js');
  const { buildSlotAvailability } = loadBackend('sessions/slot-availability.js');
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend('sessions/sessions.constants.js');

  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  let prisma;
  let client;
  let sessionId;
  let requestId;
  let todaySessionId;
  let now;
  let sessionYmd;
  let nextYmd;
  let requestedYmd;

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);

    // Dọn dữ liệu test cũ nếu lần chạy trước bị gián đoạn.
    await prisma.client.deleteMany({ where: { note: 'PHASE1C_TEST' } });
    await prisma.blockedSlot.deleteMany({
      where: { reason: { startsWith: 'PHASE1C_TEST' } },
    });

    now = new Date();
    const todayYmd = dateUtils.getVietnamTodayYmd(now);
    sessionYmd = dateUtils.addDaysYmd(todayYmd, 3);
    nextYmd = dateUtils.addDaysYmd(todayYmd, 4);
    requestedYmd = dateUtils.addDaysYmd(todayYmd, 5);

    const phone = makeUniquePhone();
    client = await prisma.client.create({
      data: {
        name: 'Phase 1C Test Client',
        phone,
        goal: 'Kiểm thử Phase 1C',
        packageTotal: 24,
        packageUsed: 0,
        status: 'Đang tập',
        note: 'PHASE1C_TEST',
      },
    });
    await prisma.user.create({
      data: {
        phone,
        passwordHash: 'test-only',
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });

    for (let day = 0; day <= 6; day += 1) {
      await prisma.workSchedule.upsert({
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
  });

  after(async () => {
    if (prisma) {
      if (client) {
        await prisma.client.deleteMany({ where: { id: client.id } }).catch(() => {});
      }
      await prisma.blockedSlot
        .deleteMany({ where: { reason: { startsWith: 'PHASE1C_TEST' } } })
        .catch(() => {});
      await prisma.$disconnect();
    }
  });

  test('Tạo buổi tập ghi đúng sessionDateCanonical và đồng bộ trường legacy', async () => {
    const sessionsService = new SessionsService(prisma);

    const created = await sessionsService.create(
      {
        clientId: client.id,
        dateLabel: dateUtils.ymdToDisplayDate(sessionYmd),
        time: STANDARD_TIME_SLOTS[0],
        workoutType: 'Phase 1C Test',
      },
      now
    );
    sessionId = created.id;

    const dbSession = await prisma.session.findUnique({ where: { id: sessionId } });
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDateCanonical), sessionYmd);
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDate), sessionYmd);
    assert.equal(dbSession.dateLabel, dateUtils.ymdToDisplayDate(sessionYmd));
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');
  });

  test('Nhắc lịch chỉ đổi reminderStatus; đổi lịch cập nhật ngày chuẩn và reset nhắc', async () => {
    const sessionsService = new SessionsService(prisma);

    await sessionsService.remind(sessionId, now);
    let dbSession = await prisma.session.findUnique({ where: { id: sessionId } });
    assert.equal(dbSession.status, 'Sắp tới', 'nhắc lịch không được đổi business status');
    assert.equal(dbSession.reminderStatus, 'Đã nhắc');

    await sessionsService.reschedule(
      sessionId,
      {
        dateLabel: dateUtils.ymdToDisplayDate(nextYmd),
        time: STANDARD_TIME_SLOTS[1],
      },
      now
    );

    dbSession = await prisma.session.findUnique({ where: { id: sessionId } });
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDateCanonical), nextYmd);
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDate), nextYmd);
    assert.equal(dbSession.dateLabel, dateUtils.ymdToDisplayDate(nextYmd));
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');
  });

  test('Gửi yêu cầu đổi lịch ghi requestedDate, snapshot buổi gốc và nhãn legacy đồng bộ', async () => {
    const service = new RescheduleRequestsService(prisma);
    const user = {
      userId: 1,
      phone: '0900000000',
      role: 'CLIENT',
      clientId: client.id,
      name: 'Test Client',
    };

    const created = await service.create(user, {
      sessionId,
      requestedDateLabel: dateUtils.ymdToDisplayDate(requestedYmd),
      requestedTime: STANDARD_TIME_SLOTS[2],
      reason: 'Kiểm thử Phase 1C',
    });
    requestId = created.id;

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: requestId },
    });
    assert.equal(dateUtils.fromPrismaDate(dbRequest.requestedDate), requestedYmd);
    assert.equal(dbRequest.requestedDateLabel, dateUtils.ymdToDisplayDate(requestedYmd));
    assert.equal(
      dateUtils.fromPrismaDate(dbRequest.originalSessionDate),
      nextYmd
    );
    assert.equal(dbRequest.originalTime, STANDARD_TIME_SLOTS[1]);
    assert.equal(dbRequest.status, 'PENDING');
  });

  test('Phê duyệt đổi lịch cập nhật ngày chuẩn, reset nhắc và ghi log SESSION_EVENT', async () => {
    const service = new RescheduleRequestsService(prisma);

    const result = await service.approve(requestId, { ptNote: 'OK' });
    assert.equal(result.request.status, 'APPROVED');

    const dbSession = await prisma.session.findUnique({ where: { id: sessionId } });
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDateCanonical), requestedYmd);
    assert.equal(dateUtils.fromPrismaDate(dbSession.sessionDate), requestedYmd);
    assert.equal(dbSession.dateLabel, dateUtils.ymdToDisplayDate(requestedYmd));
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[2]);
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');

    const log = await prisma.interactionLog.findFirst({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'RESCHEDULE_APPROVED',
      },
      orderBy: { id: 'desc' },
    });
    assert.ok(log, 'phải có InteractionLog SESSION_EVENT/RESCHEDULE_APPROVED');
  });

  test('Availability Engine và BlockedSlot dùng ngày chuẩn', async () => {
    const requestedSlots = await buildSlotAvailability(
      prisma,
      dateUtils.ymdToDisplayDate(requestedYmd),
      'PT',
      undefined,
      now
    );
    const bookedSlot = requestedSlots.find((slot) => slot.time === STANDARD_TIME_SLOTS[2]);
    assert.equal(bookedSlot.isAvailable, false);
    assert.equal(bookedSlot.unavailableReason, 'Đã có lịch');

    const workScheduleService = new WorkScheduleService(prisma);
    const blockYmd = dateUtils.addDaysYmd(requestedYmd, 1);
    const blocked = await workScheduleService.createBlockedSlot(
      {
        dateLabel: dateUtils.ymdToDisplayDate(blockYmd),
        time: STANDARD_TIME_SLOTS[3],
        reason: 'PHASE1C_TEST block',
      },
      now
    );
    assert.equal(dateUtils.fromPrismaDate(blocked.blockedDate), blockYmd);
    assert.equal(blocked.normalizedDate, dateUtils.ymdToDisplayDate(blockYmd));

    const blockSlots = await buildSlotAvailability(
      prisma,
      dateUtils.ymdToDisplayDate(blockYmd),
      'PT',
      undefined,
      now
    );
    const blockedSlot = blockSlots.find((slot) => slot.time === STANDARD_TIME_SLOTS[3]);
    assert.equal(blockedSlot.isAvailable, false);
    assert.equal(blockedSlot.unavailableReason, 'PHASE1C_TEST block');
  });

  test('Dashboard đếm sessionsThisWeek/todaySessions theo ngày tập, không theo createdAt', async () => {
    const todayYmd = dateUtils.getVietnamTodayYmd(now);
    const todayDate = dateUtils.toPrismaDate(todayYmd);
    const todaySession = await prisma.session.create({
      data: {
        clientId: client.id,
        dateLabel: dateUtils.ymdToDisplayDate(todayYmd),
        sessionDate: todayDate,
        sessionDateCanonical: todayDate,
        time: STANDARD_TIME_SLOTS[4],
        workoutType: 'Phase 1C today test',
        status: 'Sắp tới',
        createdAt: new Date(Date.now() - 30 * 86_400_000),
      },
    });
    todaySessionId = todaySession.id;

    const dashboard = await new DashboardService(prisma).getSummary();
    assert.ok(
      dashboard.todaySessions.some((session) => session.id === todaySessionId),
      'buổi hôm nay phải xuất hiện dù createdAt cũ'
    );

    const range = dateUtils.getVietnamWeekRangeYmd();
    const expectedWeekCount = await prisma.session.count({
      where: {
        sessionDateCanonical: {
          gte: dateUtils.toPrismaDate(range.startYmd),
          lt: dateUtils.toPrismaDate(range.endYmd),
        },
      },
    });
    assert.equal(dashboard.sessionsThisWeek, expectedWeekCount);
  });

  test('Client Portal trả trường ngày chuẩn và yêu cầu đổi lịch mới', async () => {
    const user = {
      userId: 1,
      phone: '0900000000',
      role: 'CLIENT',
      clientId: client.id,
      name: 'Test Client',
    };
    const portal = new ClientPortalService(prisma);
    const result = await portal.getSessions(user);
    const foundSession = result.sessions.find((item) => item.id === sessionId);
    assert.ok(foundSession);
    assert.equal(
      dateUtils.fromPrismaDate(foundSession.sessionDateCanonical),
      requestedYmd
    );
    const foundRequest = result.rescheduleRequests.find((item) => item.id === requestId);
    assert.ok(foundRequest);
    assert.equal(foundRequest.status, 'APPROVED');
    assert.ok(foundRequest.requestedDate);
  });

  test('CRM: ghi chú nội bộ không đổi lastInteractionAt; Zalo tăng zaloRevision và ghi kind/eventType', async () => {
    const beforeClient = await prisma.client.findUnique({ where: { id: client.id } });
    const interactions = new InteractionsService(prisma);
    const note = await interactions.create({
      clientId: client.id,
      content: 'Ghi chú nội bộ Phase 1C',
      nextAction: '',
    });
    assert.equal(note.kind, 'INTERNAL_NOTE');
    assert.equal(note.eventType, 'NOTE_CREATED');

    const afterNoteClient = await prisma.client.findUnique({ where: { id: client.id } });
    assert.equal(
      afterNoteClient.lastInteractionAt.getTime(),
      beforeClient.lastInteractionAt.getTime(),
      'ghi chú nội bộ không được cập nhật lastInteractionAt'
    );

    const portal = new ClientPortalService(prisma);
    await portal.sendZaloMessage(
      {
        userId: 1,
        phone: '0900000000',
        role: 'CLIENT',
        clientId: client.id,
        name: 'Test Client',
      },
      { messageText: 'Xin chào PT' }
    );

    const afterZaloClient = await prisma.client.findUnique({ where: { id: client.id } });
    assert.equal(afterZaloClient.zaloRevision, beforeClient.zaloRevision + 1);
    assert.equal(afterZaloClient.hasUnreadZalo, true);

    const zaloLog = await prisma.interactionLog.findFirst({
      where: {
        clientId: client.id,
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_SENT',
      },
      orderBy: { id: 'desc' },
    });
    assert.ok(zaloLog, 'phải có log CLIENT_CONTACT/CONTACT_SENT');
  });
}
