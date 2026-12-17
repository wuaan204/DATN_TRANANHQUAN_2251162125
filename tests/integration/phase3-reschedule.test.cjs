// ============================================================
// Phase 3 — Business integration tests trên PostgreSQL TEST thật
// UC-05 (gửi yêu cầu đổi lịch), UC-06 (duyệt / từ chối / hết hiệu lực)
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
    'Phase 3 PostgreSQL reschedule tests',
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
  const LATER = new Date('2099-09-09T03:00:00.000Z'); // 10:00 09/09/2099 giờ VN
  const NOTE_PREFIX = 'PHASE3_TEST';
  const BLOCK_PREFIX = 'PHASE3_TEST_BLOCK';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const PT_USER = {
    userId: 999,
    phone: '0900000000',
    role: 'PT',
    clientId: null,
    name: 'PT Test',
  };

  let prisma;
  let schedulesChanged = false;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function ensureAllActiveSchedules() {
    const rows = await prisma.workSchedule.findMany();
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
    schedulesChanged = true;
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = makeUniquePhone();
    const client = await prisma.client.create({
      data: {
        name: `Phase 3 ${suffix}`,
        phone,
        goal: 'Kiểm thử Phase 3',
        packageTotal: 24,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prisma.user.create({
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
    return prisma.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 3 test',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(
    clientId,
    session,
    requestedYmd,
    requestedTime,
    overrides = {}
  ) {
    const requested = dateUtils.toPrismaDate(requestedYmd);
    const original = dateUtils.fromPrismaDate(session.sessionDateCanonical);
    return prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: display(requestedYmd),
        requestedDate: requested,
        requestedTime,
        originalSessionDate: dateUtils.toPrismaDate(original),
        originalTime: session.time,
        reason: 'Phase 3 pending test',
        status: 'PENDING',
        ...overrides,
      },
    });
  }

  async function requestDto(session, requestedYmd, requestedTime, reason) {
    return {
      sessionId: session.id,
      requestedDateLabel: display(requestedYmd),
      requestedTime,
      ...(reason !== undefined ? { reason } : {}),
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({
      where: { note: { startsWith: NOTE_PREFIX } },
    });
    await prisma.blockedSlot.deleteMany({
      where: { reason: { startsWith: BLOCK_PREFIX } },
    });
    await ensureAllActiveSchedules();
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: { note: { startsWith: NOTE_PREFIX } } })
        .catch(() => {});
      await prisma.blockedSlot
        .deleteMany({ where: { reason: { startsWith: BLOCK_PREFIX } } })
        .catch(() => {});
      if (schedulesChanged) {
        for (let day = 0; day <= 6; day += 1) {
          await prisma.workSchedule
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
      await prisma.$disconnect();
    }
  });

  // ==========================================================
  // UC-05 — Gửi yêu cầu đổi lịch
  // ==========================================================
  test('UC-05.1 — Gửi yêu cầu hợp lệ: lưu snapshot, trim lý do, PENDING, không đổi buổi/gói', async () => {
    const { client, user } = await createLinkedClient('U1', {
      packageTotal: 12,
      packageUsed: 3,
    });
    const session = await createDirectSession(
      client.id,
      '2099-09-01',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-11', STANDARD_TIME_SLOTS[1], '  Bận họp  '),
      NOW
    );

    assert.equal(created.status, 'PENDING');
    assert.equal(created.clientId, client.id);
    assert.equal(created.sessionId, session.id);
    assert.equal(created.reason, 'Bận họp');
    assert.equal(
      dateUtils.fromPrismaDate(created.requestedDate),
      '2099-09-11'
    );
    assert.equal(created.requestedDateLabel, '11/09/2099');
    assert.equal(created.requestedTime, STANDARD_TIME_SLOTS[1]);
    assert.equal(
      dateUtils.fromPrismaDate(created.originalSessionDate),
      '2099-09-01'
    );
    assert.equal(created.originalTime, STANDARD_TIME_SLOTS[0]);

    const dbPending = await prisma.rescheduleRequest.count({
      where: { sessionId: session.id, status: 'PENDING' },
    });
    assert.equal(dbPending, 1);

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-01'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbSession.reminderStatus, 'Chưa nhắc');

    const dbClient = await prisma.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageTotal, 12);
    assert.equal(dbClient.packageUsed, 3);
  });

  test('UC-05.2 — Lý do là tùy chọn: bỏ trống hoặc toàn khoảng trắng vẫn PENDING', async () => {
    const { client, user } = await createLinkedClient('U2');
    const s1 = await createDirectSession(
      client.id,
      '2099-09-02',
      STANDARD_TIME_SLOTS[0]
    );
    const s2 = await createDirectSession(
      client.id,
      '2099-09-02',
      STANDARD_TIME_SLOTS[1]
    );
    const service = new RescheduleRequestsService(prisma);

    const created1 = await service.create(
      clientJwt(client, user),
      await requestDto(s1, '2099-09-12', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    const created2 = await service.create(
      clientJwt(client, user),
      await requestDto(s2, '2099-09-12', STANDARD_TIME_SLOTS[1], '    '),
      NOW
    );

    assert.equal(created1.status, 'PENDING');
    assert.equal(created1.reason, '');
    assert.equal(created2.status, 'PENDING');
    assert.equal(created2.reason, '');
  });

  test('UC-05.3 — CLIENT gửi cho buổi của người khác nhận 404 và không tạo yêu cầu', async () => {
    const a = await createLinkedClient('U3A');
    const b = await createLinkedClient('U3B');
    const sessionB = await createDirectSession(
      b.client.id,
      '2099-09-03',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);

    await assert.rejects(
      () =>
        service.create(
          clientJwt(a.client, a.user),
          {
            sessionId: sessionB.id,
            requestedDateLabel: '13/09/2099',
            requestedTime: STANDARD_TIME_SLOTS[1],
          },
          NOW
        ),
      (error) =>
        statusOf(error) === 404 && /Không tìm thấy buổi tập/.test(error.message)
    );
    const count = await prisma.rescheduleRequest.count({
      where: { sessionId: sessionB.id },
    });
    assert.equal(count, 0);
  });

  test('UC-05.4 — Chỉ CLIENT hợp lệ, đang tập và chưa lưu trữ được gửi yêu cầu', async () => {
    const active = await createLinkedClient('U4Active');
    const session = await createDirectSession(
      active.client.id,
      '2099-09-04',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const dto = {
      sessionId: session.id,
      requestedDateLabel: '14/09/2099',
      requestedTime: STANDARD_TIME_SLOTS[1],
    };

    // Không phải CLIENT
    await assert.rejects(
      () => service.create(PT_USER, dto, NOW),
      (error) => statusOf(error) === 403
    );

    // Trạng thái không phải Đang tập
    let inactiveSlotIndex = 1;
    for (const status of ['Tạm nghỉ', 'Hết hạn']) {
      const other = await createLinkedClient(`U4_${status}`, { status });
      const s = await createDirectSession(
        other.client.id,
        '2099-09-04',
        STANDARD_TIME_SLOTS[inactiveSlotIndex]
      );
      inactiveSlotIndex += 1;
      await assert.rejects(
        () =>
          service.create(
            clientJwt(other.client, other.user),
            { ...dto, sessionId: s.id },
            NOW
          ),
        (error) => statusOf(error) === 400
      );
    }

    // Đã lưu trữ
    const archived = await createLinkedClient('U4Archived', {
      isArchived: true,
    });
    const archivedSession = await createDirectSession(
      archived.client.id,
      '2099-09-04',
      STANDARD_TIME_SLOTS[3]
    );
    await assert.rejects(
      () =>
        service.create(
          clientJwt(archived.client, archived.user),
          { ...dto, sessionId: archivedSession.id },
          NOW
        ),
      (error) => statusOf(error) === 403
    );

    // Hồ sơ chưa có tài khoản liên kết hợp lệ
    const phone = makeUniquePhone();
    const unlinked = await prisma.client.create({
      data: {
        name: 'Phase 3 U4 unlinked',
        phone,
        goal: 'test',
        packageTotal: 10,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_U4_unlinked`,
      },
    });
    const unlinkedSession = await createDirectSession(
      unlinked.id,
      '2099-09-04',
      STANDARD_TIME_SLOTS[4]
    );
    await assert.rejects(
      () =>
        service.create(
          {
            userId: 12345,
            phone,
            role: 'CLIENT',
            clientId: unlinked.id,
            name: unlinked.name,
          },
          { ...dto, sessionId: unlinkedSession.id },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    const total = await prisma.rescheduleRequest.count({
      where: { clientId: active.client.id },
    });
    assert.equal(total, 0);
  });

  test('UC-05.5 — Không gửi yêu cầu cho buổi đã bắt đầu hoặc đã đóng', async () => {
    const { client, user } = await createLinkedClient('U5');
    const started = await createDirectSession(
      client.id,
      '2099-06-14',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);

    await assert.rejects(
      () =>
        service.create(
          clientJwt(client, user),
          {
            sessionId: started.id,
            requestedDateLabel: '16/09/2099',
            requestedTime: STANDARD_TIME_SLOTS[0],
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    let slotIndex = 1;
    for (const status of ['Đã hoàn thành', 'Đã hủy', 'Vắng mặt']) {
      const closed = await createDirectSession(
        client.id,
        '2099-05-10',
        STANDARD_TIME_SLOTS[slotIndex],
        { status }
      );
      await assert.rejects(
        () =>
          service.create(
            clientJwt(client, user),
            {
              sessionId: closed.id,
              requestedDateLabel: '16/09/2099',
              requestedTime: STANDARD_TIME_SLOTS[slotIndex],
            },
            NOW
          ),
        (error) => statusOf(error) === 400
      );
      slotIndex += 1;
    }

    const count = await prisma.rescheduleRequest.count({
      where: { clientId: client.id },
    });
    assert.equal(count, 0);
  });

  test('UC-05.6 — Ngày giờ mong muốn phải tương lai, khác lịch gốc và khả dụng; CLIENT không thấy dữ liệu người khác', async () => {
    const clientA = await createLinkedClient('U6A');
    const clientB = await createLinkedClient('U6B');
    const session = await createDirectSession(
      clientA.client.id,
      '2099-09-05',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const jwtA = clientJwt(clientA.client, clientA.user);

    // Quá khứ
    await assert.rejects(
      () =>
        service.create(
          jwtA,
          {
            sessionId: session.id,
            requestedDateLabel: '01/05/2099',
            requestedTime: STANDARD_TIME_SLOTS[1],
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    // Hôm nay nhưng khung đã qua (06:30 khi hiện tại 10:00)
    await assert.rejects(
      () =>
        service.create(
          jwtA,
          {
            sessionId: session.id,
            requestedDateLabel: 'Hôm nay',
            requestedTime: STANDARD_TIME_SLOTS[0],
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    // Trùng ngày giờ gốc
    await assert.rejects(
      () =>
        service.create(
          jwtA,
          {
            sessionId: session.id,
            requestedDateLabel: '05/09/2099',
            requestedTime: STANDARD_TIME_SLOTS[0],
          },
          NOW
        ),
      (error) => statusOf(error) === 400
    );

    // Bị chặn bởi BlockedSlot
    const scheduleService = new WorkScheduleService(prisma);
    const blocked = await scheduleService.createBlockedSlot(
      {
        dateLabel: '14/09/2099',
        time: STANDARD_TIME_SLOTS[2],
        reason: `${BLOCK_PREFIX}_U6`,
      },
      NOW
    );
    try {
      await assert.rejects(
        () =>
          service.create(
            jwtA,
            {
              sessionId: session.id,
              requestedDateLabel: '14/09/2099',
              requestedTime: STANDARD_TIME_SLOTS[2],
            },
            NOW
          ),
        (error) => statusOf(error) === 409
      );
    } finally {
      await prisma.blockedSlot.delete({ where: { id: blocked.id } });
    }

    // Bị học viên khác chiếm
    const otherName = 'Học viên khác U6';
    const otherSession = await createDirectSession(
      clientB.client.id,
      '2099-09-15',
      STANDARD_TIME_SLOTS[3],
      { workoutType: otherName }
    );
    await assert.rejects(
      () =>
        service.create(
          jwtA,
          {
            sessionId: session.id,
            requestedDateLabel: '15/09/2099',
            requestedTime: STANDARD_TIME_SLOTS[3],
          },
          NOW
        ),
      (error) => statusOf(error) === 409
    );

    const slots = await new SessionsService(prisma).getSlotAvailability(
      '15/09/2099',
      'CLIENT',
      NOW
    );
    const occupied = slots.find(
      (slot) => slot.time === STANDARD_TIME_SLOTS[3]
    );
    assert.equal(occupied.isAvailable, false);
    assert.equal(occupied.bookedBy, 'Đã có lịch');
    assert.equal(occupied.sessionId, null);
    assert.ok(!JSON.stringify(slots).includes(otherName));
    assert.ok(!JSON.stringify(slots).includes(String(otherSession.id)));

    const count = await prisma.rescheduleRequest.count({
      where: { clientId: clientA.client.id },
    });
    assert.equal(count, 0);
  });

  test('UC-05.7 — Mỗi buổi tập chỉ có tối đa một yêu cầu PENDING', async () => {
    const { client, user } = await createLinkedClient('U7');
    const session = await createDirectSession(
      client.id,
      '2099-09-06',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const jwt = clientJwt(client, user);

    const first = await service.create(
      jwt,
      await requestDto(session, '2099-09-16', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    const secondDto = await requestDto(
      session,
      '2099-09-16',
      STANDARD_TIME_SLOTS[1]
    );
    await assert.rejects(
      () => service.create(jwt, secondDto, NOW),
      (error) => statusOf(error) === 409
    );

    const pending = await prisma.rescheduleRequest.findMany({
      where: { sessionId: session.id, status: 'PENDING' },
    });
    assert.equal(pending.length, 1);
    assert.equal(pending[0].id, first.id);
    assert.equal(pending[0].requestedTime, STANDARD_TIME_SLOTS[0]);
  });

  test('UC-05.8 — Danh sách yêu cầu: CLIENT chỉ thấy của mình, PT thấy tất cả', async () => {
    const a = await createLinkedClient('U8A');
    const b = await createLinkedClient('U8B');
    const sA = await createDirectSession(
      a.client.id,
      '2099-09-07',
      STANDARD_TIME_SLOTS[0]
    );
    const sB = await createDirectSession(
      b.client.id,
      '2099-09-07',
      STANDARD_TIME_SLOTS[1]
    );
    const service = new RescheduleRequestsService(prisma);
    const reqA = await service.create(
      clientJwt(a.client, a.user),
      await requestDto(sA, '2099-09-17', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    const reqB = await service.create(
      clientJwt(b.client, b.user),
      await requestDto(sB, '2099-09-17', STANDARD_TIME_SLOTS[1]),
      NOW
    );

    const listA = await service.findAll(clientJwt(a.client, a.user), NOW);
    assert.ok(listA.length >= 1);
    assert.ok(listA.every((item) => item.clientId === a.client.id));
    assert.ok(listA.some((item) => item.id === reqA.id));
    assert.ok(!listA.some((item) => item.id === reqB.id));

    const listPt = await service.findAll(PT_USER, NOW);
    assert.ok(listPt.some((item) => item.id === reqA.id));
    assert.ok(listPt.some((item) => item.id === reqB.id));
  });

  // ==========================================================
  // UC-06 — Phê duyệt yêu cầu đổi lịch
  // ==========================================================
  test('UC-06.1 — Duyệt hợp lệ: đổi buổi, reset nhắc, giữ gói/Zalo/lastWorkoutDate, ghi log', async () => {
    const { client, user } = await createLinkedClient('V1', {
      packageTotal: 10,
      packageUsed: 4,
      hasUnreadZalo: true,
      lastZaloMessage: 'Tin nhắn chưa xử lý',
      zaloRevision: 7,
      lastWorkoutDate: dateUtils.toPrismaDate('2099-05-01'),
    });
    const session = await createDirectSession(
      client.id,
      '2099-09-18',
      STANDARD_TIME_SLOTS[0],
      { reminderStatus: 'Đã nhắc' }
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-18', STANDARD_TIME_SLOTS[2]),
      NOW
    );

    const result = await service.approve(
      created.id,
      { ptNote: '  Đồng ý  ' },
      NOW
    );
    assert.equal(result.request.status, 'APPROVED');
    assert.equal(result.request.ptNote, 'Đồng ý');
    assert.equal(result.request.invalidatedAt, null);
    assert.equal(result.session.status, 'Sắp tới');
    assert.equal(result.session.reminderStatus, 'Chưa nhắc');
    assert.equal(result.session.time, STANDARD_TIME_SLOTS[2]);
    assert.equal(
      dateUtils.fromPrismaDate(result.session.sessionDateCanonical),
      '2099-09-18'
    );
    assert.equal(
      dateUtils.fromPrismaDate(result.session.sessionDate),
      '2099-09-18'
    );
    assert.equal(result.session.dateLabel, '18/09/2099');

    const dbClient = await prisma.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageTotal, 10);
    assert.equal(dbClient.packageUsed, 4);
    assert.equal(dbClient.hasUnreadZalo, true);
    assert.equal(dbClient.lastZaloMessage, 'Tin nhắn chưa xử lý');
    assert.equal(dbClient.zaloRevision, 7);
    assert.equal(
      dateUtils.fromPrismaDate(dbClient.lastWorkoutDate),
      '2099-05-01'
    );

    const logs = await prisma.interactionLog.findMany({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'RESCHEDULE_APPROVED',
      },
    });
    assert.equal(logs.length, 1);

    const slotsOld = await new SessionsService(prisma).getSlotAvailability(
      '18/09/2099',
      'PT',
      NOW
    );
    assert.equal(
      slotsOld.find((slot) => slot.time === STANDARD_TIME_SLOTS[0]).isAvailable,
      true
    );
    const slotsNew = await new SessionsService(prisma).getSlotAvailability(
      '18/09/2099',
      'PT',
      NOW
    );
    assert.equal(
      slotsNew.find((slot) => slot.time === STANDARD_TIME_SLOTS[2])
        .isAvailable,
      false
    );
  });

  test('UC-06.2 — Duyệt khi khung mới bị chiếm: 409, giữ PENDING, không đổi buổi/gói, không log', async () => {
    const a = await createLinkedClient('V2A');
    const b = await createLinkedClient('V2B');
    const session = await createDirectSession(
      a.client.id,
      '2099-09-19',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(a.client, a.user),
      await requestDto(session, '2099-09-19', STANDARD_TIME_SLOTS[3]),
      NOW
    );
    const otherSession = await createDirectSession(
      b.client.id,
      '2099-09-19',
      STANDARD_TIME_SLOTS[3]
    );

    await assert.rejects(
      () => service.approve(created.id, { ptNote: 'OK' }, NOW),
      (error) => statusOf(error) === 409
    );

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'PENDING');
    assert.equal(dbRequest.invalidatedAt, null);
    assert.equal(dbRequest.invalidatedReason, null);
    assert.equal(dbRequest.ptNote, '');

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-19'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);

    const dbOther = await prisma.session.findUnique({
      where: { id: otherSession.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbOther.sessionDateCanonical),
      '2099-09-19'
    );
    assert.equal(dbOther.time, STANDARD_TIME_SLOTS[3]);

    const dbClient = await prisma.client.findUnique({
      where: { id: a.client.id },
    });
    assert.equal(dbClient.packageTotal, 24);
    assert.equal(dbClient.packageUsed, 0);

    const logs = await prisma.interactionLog.count({
      where: { clientId: a.client.id },
    });
    assert.equal(logs, 0);
  });

  test('UC-06.3 — Duyệt khi khung mới bị PT chặn: 409, giữ PENDING', async () => {
    const { client, user } = await createLinkedClient('V3');
    const session = await createDirectSession(
      client.id,
      '2099-09-20',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-20', STANDARD_TIME_SLOTS[4]),
      NOW
    );
    const blocked = await new WorkScheduleService(prisma).createBlockedSlot(
      {
        dateLabel: '20/09/2099',
        time: STANDARD_TIME_SLOTS[4],
        reason: `${BLOCK_PREFIX}_V3`,
      },
      NOW
    );
    try {
      await assert.rejects(
        () => service.approve(created.id, {}, NOW),
        (error) => statusOf(error) === 409
      );
    } finally {
      await prisma.blockedSlot.delete({ where: { id: blocked.id } });
    }

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'PENDING');
    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-20'
    );
  });

  test('UC-06.4 — Snapshot buổi gốc không còn khớp: lưu INVALIDATED bền vững rồi trả 409', async () => {
    const { client, user } = await createLinkedClient('V4', {
      packageTotal: 10,
      packageUsed: 2,
    });
    const session = await createDirectSession(
      client.id,
      '2099-09-21',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-21', STANDARD_TIME_SLOTS[4]),
      NOW
    );

    // Mô phỏng dữ liệu buổi gốc bị thay đổi ngoài workflow đổi lịch
    await prisma.session.update({
      where: { id: session.id },
      data: { time: STANDARD_TIME_SLOTS[1] },
    });

    let caught;
    try {
      await service.approve(created.id, {}, NOW);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught);
    assert.equal(statusOf(caught), 409);
    const response = caught.getResponse();
    assert.equal(response.status, 'INVALIDATED');

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'INVALIDATED');
    assert.ok(dbRequest.invalidatedAt);
    assert.match(dbRequest.invalidatedReason, /thay đổi/);

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-21'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);

    const dbClient = await prisma.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 2);
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 0);
  });

  test('UC-06.5 — Yêu cầu hết hiệu lực do buổi gốc hoặc ngày mong muốn đã qua: lưu INVALIDATED rồi trả 409', async () => {
    const service = new RescheduleRequestsService(prisma);

    // Buổi gốc đã bắt đầu (06:30 hôm nay, hiện tại 10:00)
    const a = await createLinkedClient('V5A');
    const started = await createDirectSession(
      a.client.id,
      '2099-06-14',
      STANDARD_TIME_SLOTS[1]
    );
    const reqStarted = await createPendingRequest(
      a.client.id,
      started,
      '2099-09-22',
      STANDARD_TIME_SLOTS[0]
    );
    await assert.rejects(
      () => service.approve(reqStarted.id, {}, NOW),
      (error) => statusOf(error) === 409
    );
    const dbStarted = await prisma.rescheduleRequest.findUnique({
      where: { id: reqStarted.id },
    });
    assert.equal(dbStarted.status, 'INVALIDATED');
    assert.ok(dbStarted.invalidatedAt);
    assert.match(dbStarted.invalidatedReason, /đã bắt đầu/);

    // Ngày giờ mong muốn đã qua
    const b = await createLinkedClient('V5B');
    const future = await createDirectSession(
      b.client.id,
      '2099-09-08',
      STANDARD_TIME_SLOTS[0]
    );
    const reqPast = await prisma.rescheduleRequest.create({
      data: {
        sessionId: future.id,
        clientId: b.client.id,
        requestedDateLabel: '15/06/2099',
        requestedDate: dateUtils.toPrismaDate('2099-06-15'),
        requestedTime: STANDARD_TIME_SLOTS[0],
        originalSessionDate: dateUtils.toPrismaDate('2099-09-08'),
        originalTime: STANDARD_TIME_SLOTS[0],
        reason: 'Phase 3 expired target',
        status: 'PENDING',
      },
    });
    await assert.rejects(
      () => service.approve(reqPast.id, {}, NOW),
      (error) => statusOf(error) === 409
    );
    const dbPast = await prisma.rescheduleRequest.findUnique({
      where: { id: reqPast.id },
    });
    assert.equal(dbPast.status, 'INVALIDATED');
    assert.ok(dbPast.invalidatedAt);
    assert.match(dbPast.invalidatedReason, /mong muốn đã qua/);

    const dbSession = await prisma.session.findUnique({
      where: { id: future.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-08'
    );
  });

  test('UC-06.6 — Đọc danh sách tự động lưu INVALIDATED cho yêu cầu hết hiệu lực', async () => {
    const service = new RescheduleRequestsService(prisma);

    // Học viên bị lưu trữ
    const a = await createLinkedClient('V6A');
    const sA = await createDirectSession(
      a.client.id,
      '2099-09-10',
      STANDARD_TIME_SLOTS[0]
    );
    const reqA = await service.create(
      clientJwt(a.client, a.user),
      await requestDto(sA, '2099-09-23', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    await prisma.client.update({
      where: { id: a.client.id },
      data: { isArchived: true },
    });
    const listA = await service.findAll(clientJwt(a.client, a.user), NOW);
    const itemA = listA.find((item) => item.id === reqA.id);
    assert.equal(itemA.status, 'INVALIDATED');
    assert.ok(itemA.invalidatedAt);
    assert.match(itemA.invalidatedReason, /lưu trữ/);
    const dbA = await prisma.rescheduleRequest.findUnique({
      where: { id: reqA.id },
    });
    assert.equal(dbA.status, 'INVALIDATED');
    assert.ok(dbA.invalidatedAt);

    // Buổi gốc đã bắt đầu tại thời điểm đọc (LATER)
    const b = await createLinkedClient('V6B');
    const sB = await createDirectSession(
      b.client.id,
      '2099-09-09',
      STANDARD_TIME_SLOTS[0]
    );
    const reqB = await service.create(
      clientJwt(b.client, b.user),
      await requestDto(sB, '2099-09-24', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    const listB = await service.findAll(clientJwt(b.client, b.user), LATER);
    const itemB = listB.find((item) => item.id === reqB.id);
    assert.equal(itemB.status, 'INVALIDATED');
    assert.ok(itemB.invalidatedAt);
    assert.match(itemB.invalidatedReason, /đã bắt đầu/);
    const dbB = await prisma.rescheduleRequest.findUnique({
      where: { id: reqB.id },
    });
    assert.equal(dbB.status, 'INVALIDATED');
    assert.ok(dbB.invalidatedAt);
  });

  test('UC-06.7 — PT đổi trực tiếp buổi gốc làm PENDING INVALIDATED; approve không hồi sinh', async () => {
    const { client, user } = await createLinkedClient('V7');
    const session = await createDirectSession(
      client.id,
      '2099-09-11',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-25', STANDARD_TIME_SLOTS[1]),
      NOW
    );

    await new SessionsService(prisma).reschedule(
      session.id,
      { dateLabel: '26/09/2099', time: STANDARD_TIME_SLOTS[1] },
      NOW
    );

    const afterReschedule = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(afterReschedule.status, 'INVALIDATED');
    assert.ok(afterReschedule.invalidatedAt);
    assert.match(afterReschedule.invalidatedReason, /đổi lịch trực tiếp/);

    await assert.rejects(
      () => service.approve(created.id, {}, NOW),
      (error) => [400, 409].includes(statusOf(error))
    );
    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-26'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[1]);
    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'INVALIDATED');
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 0);
  });

  test('UC-06.8 — Duyệt yêu cầu đã xử lý / hết hiệu lực bị chặn, không đổi dữ liệu', async () => {
    const { client, user } = await createLinkedClient('V8');
    const session = await createDirectSession(
      client.id,
      '2099-09-12',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-27', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    await service.approve(created.id, { ptNote: 'Lần 1' }, NOW);

    await assert.rejects(
      () => service.approve(created.id, { ptNote: 'Lần 2' }, NOW),
      (error) =>
        statusOf(error) === 400 &&
        /đã được xử lý trước đó/.test(error.message)
    );
    await assert.rejects(
      () => service.reject(created.id, { ptNote: 'Từ chối muộn' }, NOW),
      (error) => statusOf(error) === 400
    );

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'APPROVED');
    assert.equal(dbRequest.ptNote, 'Lần 1');
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 1);

    // Yêu cầu đã INVALIDATED
    const invalidated = await prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId: client.id,
        requestedDateLabel: '28/09/2099',
        requestedDate: dateUtils.toPrismaDate('2099-09-28'),
        requestedTime: STANDARD_TIME_SLOTS[1],
        originalSessionDate: dateUtils.toPrismaDate('2099-09-27'),
        originalTime: STANDARD_TIME_SLOTS[0],
        reason: 'invalidated test',
        status: 'INVALIDATED',
        invalidatedReason: 'Test đã hết hiệu lực',
        invalidatedAt: NOW,
      },
    });
    await assert.rejects(
      () => service.approve(invalidated.id, {}, NOW),
      (error) =>
        statusOf(error) === 400 && /hết hiệu lực/.test(error.message)
    );
    await assert.rejects(
      () => service.reject(invalidated.id, { ptNote: 'Từ chối' }, NOW),
      (error) =>
        statusOf(error) === 400 && /hết hiệu lực/.test(error.message)
    );
    const dbInvalidated = await prisma.rescheduleRequest.findUnique({
      where: { id: invalidated.id },
    });
    assert.equal(dbInvalidated.status, 'INVALIDATED');
    assert.equal(dbInvalidated.invalidatedReason, 'Test đã hết hiệu lực');
  });

  test('UC-06.9 — Rollback toàn bộ khi ghi log duyệt thất bại', async () => {
    const { client, user } = await createLinkedClient('V9');
    const session = await createDirectSession(
      client.id,
      '2099-09-13',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-09-29', STANDARD_TIME_SLOTS[1]),
      NOW
    );

    const fnName = `phase3_fail_log_${client.id}`;
    const triggerName = `phase3_fail_log_trg_${client.id}`;
    await prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION ${fnName}() RETURNS trigger AS $$
       BEGIN
         IF NEW."clientId" = ${client.id} THEN
           RAISE EXCEPTION 'forced failure for phase3 rollback test';
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql;`
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER ${triggerName} BEFORE INSERT ON "InteractionLog"
       FOR EACH ROW EXECUTE FUNCTION ${fnName}();`
    );
    try {
      await assert.rejects(
        () => service.approve(created.id, { ptNote: 'OK' }, NOW),
        () => true
      );
    } finally {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS ${triggerName} ON "InteractionLog";`
      );
      await prisma.$executeRawUnsafe(
        `DROP FUNCTION IF EXISTS ${fnName}();`
      );
    }

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'PENDING');
    assert.equal(dbRequest.ptNote, '');
    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-13'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);
    const dbClient = await prisma.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageUsed, 0);
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 0);
  });

  // ==========================================================
  // UC-06 — Từ chối yêu cầu đổi lịch
  // ==========================================================
  test('UC-06.10 — Từ chối hợp lệ: lưu lý do bắt buộc, không đổi buổi/gói/Zalo, ghi log', async () => {
    const { client, user } = await createLinkedClient('W1', {
      packageTotal: 10,
      packageUsed: 3,
      hasUnreadZalo: true,
      lastZaloMessage: 'Khách chờ trả lời',
      zaloRevision: 5,
    });
    const session = await createDirectSession(
      client.id,
      '2099-09-14',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-10-01', STANDARD_TIME_SLOTS[2]),
      NOW
    );

    const rejected = await service.reject(
      created.id,
      { ptNote: '  Không trống lịch  ' },
      NOW
    );
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(rejected.ptNote, 'Không trống lịch');
    assert.equal(rejected.invalidatedAt, null);

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-14'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[0]);

    const dbClient = await prisma.client.findUnique({
      where: { id: client.id },
    });
    assert.equal(dbClient.packageTotal, 10);
    assert.equal(dbClient.packageUsed, 3);
    assert.equal(dbClient.hasUnreadZalo, true);
    assert.equal(dbClient.lastZaloMessage, 'Khách chờ trả lời');
    assert.equal(dbClient.zaloRevision, 5);

    const logs = await prisma.interactionLog.findMany({
      where: {
        clientId: client.id,
        kind: 'SESSION_EVENT',
        eventType: 'RESCHEDULE_REJECTED',
      },
    });
    assert.equal(logs.length, 1);
  });

  test('UC-06.11 — Từ chối lý do rỗng / khoảng trắng bị chặn, giữ PENDING', async () => {
    const { client, user } = await createLinkedClient('W2');
    const session = await createDirectSession(
      client.id,
      '2099-09-15',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-10-02', STANDARD_TIME_SLOTS[0]),
      NOW
    );

    for (const payload of [{ ptNote: '   ' }, {}, { ptNote: '' }]) {
      await assert.rejects(
        () => service.reject(created.id, payload, NOW),
        (error) =>
          statusOf(error) === 400 && /lý do từ chối/.test(error.message)
      );
    }

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'PENDING');
    assert.equal(dbRequest.ptNote, '');
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 0);
  });

  test('UC-06.12 — Từ chối yêu cầu đã xử lý bị chặn, không ghi đè kết quả cũ', async () => {
    const { client, user } = await createLinkedClient('W3');
    const session = await createDirectSession(
      client.id,
      '2099-09-16',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(client, user),
      await requestDto(session, '2099-10-03', STANDARD_TIME_SLOTS[0]),
      NOW
    );
    await service.reject(created.id, { ptNote: 'Lần đầu' }, NOW);

    await assert.rejects(
      () => service.reject(created.id, { ptNote: 'Lần hai' }, NOW),
      (error) =>
        statusOf(error) === 400 &&
        /đã được xử lý trước đó/.test(error.message)
    );

    const dbRequest = await prisma.rescheduleRequest.findUnique({
      where: { id: created.id },
    });
    assert.equal(dbRequest.status, 'REJECTED');
    assert.equal(dbRequest.ptNote, 'Lần đầu');
    const logs = await prisma.interactionLog.count({
      where: { clientId: client.id },
    });
    assert.equal(logs, 1);
  });

  test('UC-06.13 — Từ chối không cần khung giờ mới còn trống', async () => {
    const a = await createLinkedClient('W4A');
    const b = await createLinkedClient('W4B');
    const session = await createDirectSession(
      a.client.id,
      '2099-09-17',
      STANDARD_TIME_SLOTS[0]
    );
    const service = new RescheduleRequestsService(prisma);
    const created = await service.create(
      clientJwt(a.client, a.user),
      await requestDto(session, '2099-10-04', STANDARD_TIME_SLOTS[3]),
      NOW
    );
    await createDirectSession(b.client.id, '2099-10-04', STANDARD_TIME_SLOTS[3]);

    const rejected = await service.reject(
      created.id,
      { ptNote: 'Khung giờ đã có người đặt' },
      NOW
    );
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(rejected.ptNote, 'Khung giờ đã có người đặt');

    const dbSession = await prisma.session.findUnique({
      where: { id: session.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-09-17'
    );
    assert.equal(dbSession.status, 'Sắp tới');
  });
}
