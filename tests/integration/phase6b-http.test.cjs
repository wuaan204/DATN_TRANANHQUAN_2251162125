// ============================================================
// Phase 6B — Real HTTP/PostgreSQL regression smoke tests
// AUD-04 interaction HTTP policy, AUD-05 privacy, AUD-06 demo routes,
// AUD-07 HTTP lifecycle/work-schedule/reschedule, AUD-11 validation.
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
const { startHttpTestApp, httpJson } = require('../helpers/http-test-app.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 6B HTTP integration tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS } = loadBackend(
    'sessions/sessions.constants.js'
  );

  const NOTE_PREFIX = 'PHASE6BHTTP_TEST';
  const BLOCK_PREFIX = 'PHASE6BHTTP_BLOCK';
  const PT_PASSWORD = 'PtPassword123!';
  const CLIENT_PASSWORD = 'ClientPass123!';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  let prisma;
  let app;
  let baseUrl;
  let hash;
  let ptUser;
  let ptToken;
  const extraUserPhones = [];

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function api(method, endpoint, options = {}) {
    return httpJson(baseUrl, method, endpoint, options);
  }

  async function login(phone, password) {
    return api('POST', '/auth/login', { body: { phone, password } });
  }

  async function ensureAllActiveSchedules() {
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
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = overrides.phone || makeUniquePhone();
    const password = overrides.password || CLIENT_PASSWORD;
    const client = await prisma.client.create({
      data: {
        name: `Phase 6B HTTP ${suffix}`,
        phone,
        goal: 'Kiểm thử HTTP Phase 6B',
        packageTotal: 5,
        packageUsed: 1,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prisma.user.create({
      data: {
        phone,
        passwordHash: await hash(password, 4),
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return { client, user, password };
  }

  async function clientToken(linked) {
    const res = await login(linked.client.phone, linked.password);
    assert.equal(res.ok, true);
    return res.data.accessToken;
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
        workoutType: 'Phase 6B HTTP direct',
        status: 'Sắp tới',
        reminderStatus: 'Chưa nhắc',
        ...overrides,
      },
    });
  }

  function cleanupClientWhere() {
    return {
      OR: [
        { note: { startsWith: NOTE_PREFIX } },
        { name: { startsWith: 'Phase 6B HTTP ' } },
      ],
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({ where: cleanupClientWhere() });
    await prisma.blockedSlot.deleteMany({
      where: { reason: { startsWith: BLOCK_PREFIX } },
    });

    const started = await startHttpTestApp(config);
    app = started.app;
    baseUrl = started.baseUrl;
    hash = started.libs.hash;

    await ensureAllActiveSchedules();

    const ptPhone = makeUniquePhone();
    extraUserPhones.push(ptPhone);
    ptUser = await prisma.user.create({
      data: {
        phone: ptPhone,
        passwordHash: await hash(PT_PASSWORD, 4),
        name: 'Phase 6B HTTP PT',
        role: 'PT',
        clientId: null,
      },
    });
    const loginRes = await login(ptPhone, PT_PASSWORD);
    assert.equal(loginRes.ok, true);
    ptToken = loginRes.data.accessToken;
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: cleanupClientWhere() })
        .catch(() => {});
      if (extraUserPhones.length > 0) {
        await prisma.user
          .deleteMany({
            where: { phone: { in: [...new Set(extraUserPhones)] } },
          })
          .catch(() => {});
      }
      await prisma.blockedSlot
        .deleteMany({ where: { reason: { startsWith: BLOCK_PREFIX } } })
        .catch(() => {});
      await ensureAllActiveSchedules().catch(() => {});
    }
    if (app) await app.close().catch(() => {});
    if (prisma) await prisma.$disconnect().catch(() => {});
  });

  test('HTTP-AUD05 — Work-schedule chỉ PT; CLIENT không nhận reason/ID nội bộ; availability an toàn', async () => {
    const a = await createLinkedClient('PRIVACY_A');
    const b = await createLinkedClient('PRIVACY_B', { name: 'Phase 6B HTTP Bí Mật' });
    const aToken = await clientToken(a);
    const ymd = '2099-12-15';
    const blockTime = STANDARD_TIME_SLOTS[0];
    const bookedTime = STANDARD_TIME_SLOTS[1];
    const reason = `${BLOCK_PREFIX}_LÝ DO NỘI BỘ`;

    const block = await prisma.blockedSlot.create({
      data: {
        normalizedDate: display(ymd),
        blockedDate: dateUtils.toPrismaDate(ymd),
        time: blockTime,
        reason,
      },
    });
    const sessionB = await createDirectSession(b.client.id, ymd, bookedTime);

    try {
      const ptWs = await api('GET', '/work-schedule', { token: ptToken });
      assert.equal(ptWs.status, 200);
      assert.equal(ptWs.data.schedules.length, 7);
      assert.ok(
        ptWs.data.blockedSlots.some(
          (slot) => slot.id === block.id && slot.reason === reason
        )
      );

      const clientWs = await api('GET', '/work-schedule', { token: aToken });
      assert.equal(clientWs.status, 403);
      assert.equal(JSON.stringify(clientWs.data || {}).includes(reason), false);

      const clientAvailability = await api(
        'GET',
        `/sessions/availability?dateLabel=${encodeURIComponent(display(ymd))}`,
        { token: aToken }
      );
      assert.equal(clientAvailability.status, 200);
      const blockedSlot = clientAvailability.data.find(
        (slot) => slot.time === blockTime
      );
      assert.equal(blockedSlot.isAvailable, false);
      assert.equal(blockedSlot.unavailableReason, 'PT đã chặn giờ');
      assert.equal(blockedSlot.blockedSlotId, null);
      assert.equal(blockedSlot.bookedBy, null);
      assert.equal(JSON.stringify(clientAvailability.data).includes(reason), false);

      const bookedSlot = clientAvailability.data.find(
        (slot) => slot.time === bookedTime
      );
      assert.equal(bookedSlot.isAvailable, false);
      assert.equal(bookedSlot.unavailableReason, 'Đã có lịch');
      assert.equal(bookedSlot.bookedBy, 'Đã có lịch');
      assert.equal(bookedSlot.sessionId, null);
      assert.equal(
        JSON.stringify(clientAvailability.data).includes(b.client.name),
        false
      );
      assert.equal(
        JSON.stringify(clientAvailability.data).includes(String(sessionB.id)),
        false
      );

      const ptAvailability = await api(
        'GET',
        `/sessions/availability?dateLabel=${encodeURIComponent(display(ymd))}`,
        { token: ptToken }
      );
      assert.equal(ptAvailability.status, 200);
      const ptBooked = ptAvailability.data.find(
        (slot) => slot.time === bookedTime
      );
      assert.equal(ptBooked.bookedBy, b.client.name);
      assert.equal(ptBooked.sessionId, sessionB.id);
      const ptBlocked = ptAvailability.data.find(
        (slot) => slot.time === blockTime
      );
      assert.equal(ptBlocked.blockedSlotId, block.id);
      assert.match(ptBlocked.unavailableReason, /LÝ DO NỘI BỘ/);
    } finally {
      await prisma.blockedSlot.delete({ where: { id: block.id } }).catch(() => {});
    }
  });

  test('HTTP-AUD07 — Work-schedule PUT/block/unblock, session create/remind/reschedule/cancel/complete', async () => {
    const linked = await createLinkedClient('LIFECYCLE', {
      packageTotal: 5,
      packageUsed: 1,
    });

    // PUT /work-schedule thành công
    const putRes = await api('PUT', '/work-schedule', {
      token: ptToken,
      body: {
        schedules: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        })),
      },
    });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.data.length, 7);

    // Block / unblock qua HTTP
    const blockYmd = '2099-12-16';
    const blockTime = STANDARD_TIME_SLOTS[3];
    const blockRes = await api('POST', '/work-schedule/blocked-slots', {
      token: ptToken,
      body: {
        dateLabel: display(blockYmd),
        time: blockTime,
        reason: `${BLOCK_PREFIX}_HTTP`,
      },
    });
    assert.equal(blockRes.status, 201);
    const blockId = blockRes.data.id;
    const duplicateBlock = await api('POST', '/work-schedule/blocked-slots', {
      token: ptToken,
      body: {
        dateLabel: display(blockYmd),
        time: blockTime,
        reason: `${BLOCK_PREFIX}_HTTP_DUP`,
      },
    });
    assert.equal(duplicateBlock.status, 409);
    const deleteBlock = await api(
      'DELETE',
      `/work-schedule/blocked-slots/${blockId}`,
      { token: ptToken }
    );
    assert.equal(deleteBlock.status, 200);

    // Create session qua HTTP
    const createYmd = '2099-12-17';
    const createTime = STANDARD_TIME_SLOTS[0];
    const createRes = await api('POST', '/sessions', {
      token: ptToken,
      body: {
        clientId: linked.client.id,
        dateLabel: display(createYmd),
        time: createTime,
        workoutType: 'HTTP Lifecycle',
        note: 'Tạo qua HTTP',
      },
    });
    assert.equal(createRes.status, 201);
    const sessionId = createRes.data.id;
    assert.equal(createRes.data.status, 'Sắp tới');
    assert.equal(createRes.data.reminderStatus, 'Chưa nhắc');
    assert.equal(createRes.data.progressText, 'Buổi 1/5');
    assert.equal(
      dateUtils.fromPrismaDate(createRes.data.sessionDateCanonical),
      createYmd
    );

    // Direct reschedule qua HTTP
    const rescheduleYmd = '2099-12-18';
    const rescheduleTime = STANDARD_TIME_SLOTS[1];
    const rescheduleRes = await api(
      `PATCH`,
      `/sessions/${sessionId}/reschedule`,
      {
        token: ptToken,
        body: { dateLabel: display(rescheduleYmd), time: rescheduleTime },
      }
    );
    assert.equal(rescheduleRes.status, 200);
    assert.ok(rescheduleRes.data.confirmationMessage.includes(linked.client.name));
    const dbRescheduled = await prisma.session.findUnique({
      where: { id: sessionId },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbRescheduled.sessionDateCanonical),
      rescheduleYmd
    );
    assert.equal(dbRescheduled.time, rescheduleTime);
    assert.equal(dbRescheduled.reminderStatus, 'Chưa nhắc');

    // Remind qua HTTP (idempotent)
    const remindRes = await api('PATCH', `/sessions/${sessionId}/remind`, {
      token: ptToken,
    });
    assert.equal(remindRes.status, 200);
    assert.equal(remindRes.data.reminderStatus, 'Đã nhắc');
    const remindAgain = await api('PATCH', `/sessions/${sessionId}/remind`, {
      token: ptToken,
    });
    assert.equal(remindAgain.status, 200);
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          eventType: 'REMINDER_CONFIRMED',
        },
      }),
      1
    );

    // Cancel qua HTTP
    const cancelRes = await api('PATCH', `/sessions/${sessionId}/cancel`, {
      token: ptToken,
      body: { status: 'Đã hủy' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.status, 'Đã hủy');

    // Complete qua HTTP với buổi quá khứ
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const pastYmd = dateUtils.addDaysYmd(todayYmd, -3);
    const pastSession = await createDirectSession(
      linked.client.id,
      pastYmd,
      STANDARD_TIME_SLOTS[0],
      { workoutType: 'Past complete' }
    );
    const completeRes = await api(
      'PATCH',
      `/sessions/${pastSession.id}/complete`,
      { token: ptToken }
    );
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.data.session.status, 'Đã hoàn thành');
    assert.equal(completeRes.data.client.packageUsed, 2);
    const completeDbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(completeDbClient.packageUsed, 2);

    // Absent qua HTTP với buổi quá khứ khác
    const pastAbsentSession = await createDirectSession(
      linked.client.id,
      dateUtils.addDaysYmd(todayYmd, -4),
      STANDARD_TIME_SLOTS[1],
      { workoutType: 'Past absent' }
    );
    const absentRes = await api(
      'PATCH',
      `/sessions/${pastAbsentSession.id}/cancel`,
      { token: ptToken, body: { status: 'Vắng mặt' } }
    );
    assert.equal(absentRes.status, 200);
    assert.equal(absentRes.data.status, 'Vắng mặt');
  });

  test('HTTP-AUD07 — Reschedule request create/approve/reject qua HTTP (reason tùy chọn, reject bắt buộc)', async () => {
    const linked = await createLinkedClient('RESCHEDULE', {
      hasUnreadZalo: true,
      lastZaloMessage: 'Tin chờ xử lý',
      lastZaloTime: '2099-12-01T00:00:00.000Z',
      zaloRevision: 2,
    });
    const token = await clientToken(linked);
    const original = await createDirectSession(
      linked.client.id,
      '2099-12-20',
      STANDARD_TIME_SLOTS[0]
    );

    const createRequest = await api('POST', '/reschedule-requests', {
      token,
      body: {
        sessionId: original.id,
        requestedDateLabel: display('2099-12-21'),
        requestedTime: STANDARD_TIME_SLOTS[2],
        reason: '   ',
      },
    });
    assert.equal(createRequest.status, 201);
    assert.equal(createRequest.data.status, 'PENDING');
    const requestId = createRequest.data.id;

    const approveRes = await api(
      'PATCH',
      `/reschedule-requests/${requestId}/approve`,
      { token: ptToken, body: { ptNote: 'Duyệt qua HTTP' } }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.request.status, 'APPROVED');
    assert.equal(
      dateUtils.fromPrismaDate(approveRes.data.session.sessionDateCanonical),
      '2099-12-21'
    );
    assert.equal(approveRes.data.session.time, STANDARD_TIME_SLOTS[2]);
    assert.equal(approveRes.data.session.reminderStatus, 'Chưa nhắc');
    const afterApprove = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    // Đúng đặc tả: duyệt đổi lịch không xóa cờ chờ liên hệ
    assert.equal(afterApprove.hasUnreadZalo, true);
    assert.equal(afterApprove.zaloRevision, 2);

    const secondSession = await createDirectSession(
      linked.client.id,
      '2099-12-22',
      STANDARD_TIME_SLOTS[4]
    );
    const secondRequest = await api('POST', '/reschedule-requests', {
      token,
      body: {
        sessionId: secondSession.id,
        requestedDateLabel: display('2099-12-23'),
        requestedTime: STANDARD_TIME_SLOTS[5],
        reason: 'Bận việc',
      },
    });
    assert.equal(secondRequest.status, 201);
    const emptyReject = await api(
      'PATCH',
      `/reschedule-requests/${secondRequest.data.id}/reject`,
      { token: ptToken, body: { ptNote: '   ' } }
    );
    assert.equal(emptyReject.status, 400);
    const rejectRes = await api(
      'PATCH',
      `/reschedule-requests/${secondRequest.data.id}/reject`,
      { token: ptToken, body: { ptNote: 'Không còn khung phù hợp' } }
    );
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.data.status, 'REJECTED');
    assert.equal(rejectRes.data.ptNote, 'Không còn khung phù hợp');
    const dbSession = await prisma.session.findUnique({
      where: { id: secondSession.id },
    });
    assert.equal(
      dateUtils.fromPrismaDate(dbSession.sessionDateCanonical),
      '2099-12-22'
    );
    assert.equal(dbSession.time, STANDARD_TIME_SLOTS[4]);
  });

  test('HTTP-AUD06/04/11 — Demo routes bị vô hiệu hóa; interaction HTTP policy; validate clientId/PATCH rỗng', async () => {
    const linked = await createLinkedClient('MISC');
    const archived = await createLinkedClient('MISC_ARCHIVED', {
      isArchived: true,
    });

    // Demo routes đã bị loại bỏ khỏi controller -> 404
    for (const endpoint of ['/clients/demo/bulk-seed', '/clients/demo/reset']) {
      const res = await api('POST', endpoint, { token: ptToken });
      assert.equal(res.status, 404, `${endpoint} phải bị vô hiệu hóa (404)`);
    }

    // Validation clientId=0 và PATCH InBody rỗng
    const inbodyZero = await api('GET', '/inbody?clientId=0', {
      token: ptToken,
    });
    assert.equal(inbodyZero.status, 400);
    const interactionZero = await api('GET', '/interactions?clientId=0', {
      token: ptToken,
    });
    assert.equal(interactionZero.status, 400);

    const record = await prisma.inBodyRecord.create({
      data: {
        clientId: linked.client.id,
        measuredAt: dateUtils.toPrismaDate('2099-06-10'),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    const emptyPatch = await api('PATCH', `/inbody/${record.id}`, {
      token: ptToken,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);

    // InBody đo với 12:00 giờ VN (05:00 UTC) được lưu đúng ngày VN
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const validMeasuredAt = `${todayYmd}T05:00:00.000Z`;
    const inbodyCreate = await api('POST', '/inbody', {
      token: ptToken,
      body: {
        clientId: linked.client.id,
        measuredAt: validMeasuredAt,
        weight: 69,
        bodyFat: 19,
        muscleMass: 30.5,
        bmi: 22.1,
        note: '  Đo VN noon  ',
      },
    });
    assert.equal(inbodyCreate.status, 201);
    assert.equal(inbodyCreate.data.note, 'Đo VN noon');

    // Interaction HTTP policy
    const createNote = await api('POST', '/interactions', {
      token: ptToken,
      body: {
        clientId: linked.client.id,
        content: '  Ghi chú HTTP 6B  ',
        nextAction: 'Việc HTTP',
      },
    });
    assert.equal(createNote.status, 201);
    const noteId = createNote.data.id;

    const toggleNote = await api(`PATCH`, `/interactions/${noteId}/toggle`, {
      token: ptToken,
    });
    assert.equal(toggleNote.status, 200);
    assert.equal(toggleNote.data.isActionDone, true);

    const deleteNote = await api('DELETE', `/interactions/${noteId}`, {
      token: ptToken,
    });
    assert.equal(deleteNote.status, 200);

    for (const data of [
      {
        content: 'Event',
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
      {
        content: 'Legacy',
        kind: null,
        eventType: null,
      },
    ]) {
      const log = await prisma.interactionLog.create({
        data: { clientId: linked.client.id, ...data },
      });
      const toggle = await api(`PATCH`, `/interactions/${log.id}/toggle`, {
        token: ptToken,
      });
      assert.equal(toggle.status, 400);
      const remove = await api('DELETE', `/interactions/${log.id}`, {
        token: ptToken,
      });
      assert.equal(remove.status, 400);
      assert.ok(
        await prisma.interactionLog.findUnique({ where: { id: log.id } })
      );
    }

    const archivedNote = await prisma.interactionLog.create({
      data: {
        clientId: archived.client.id,
        content: 'Archived note',
        kind: 'INTERNAL_NOTE',
        eventType: 'NOTE_CREATED',
      },
    });
    const archivedToggle = await api(
      `PATCH`,
      `/interactions/${archivedNote.id}/toggle`,
      { token: ptToken }
    );
    assert.equal(archivedToggle.status, 400);
    const archivedDelete = await api(
      'DELETE',
      `/interactions/${archivedNote.id}`,
      { token: ptToken }
    );
    assert.equal(archivedDelete.status, 400);

    // CLIENT vẫn bị 403 ở API PT-only
    const clientTokenValue = await clientToken(linked);
    for (const [method, endpoint, body] of [
      ['GET', '/interactions'],
      ['POST', '/interactions', { clientId: linked.client.id, content: 'x' }],
      ['PATCH', `/interactions/${archivedNote.id}/toggle`, {}],
      ['DELETE', `/interactions/${archivedNote.id}`, {}],
    ]) {
      const res = await api(method, endpoint, {
        token: clientTokenValue,
        body,
      });
      assert.equal(res.status, 403);
    }
  });

  test('HTTP-UC04 — Hoàn thành trước thời điểm kết thúc bị từ chối qua HTTP, không đổi dữ liệu', async () => {
    const linked = await createLinkedClient('UC04_FUTURE', {
      packageTotal: 5,
      packageUsed: 0,
    });
    const futureYmd = dateUtils.addDaysYmd(dateUtils.getVietnamTodayYmd(), 3);
    const futureSession = await createDirectSession(
      linked.client.id,
      futureYmd,
      STANDARD_TIME_SLOTS[3]
    );

    const completeRes = await api(
      'PATCH',
      `/sessions/${futureSession.id}/complete`,
      { token: ptToken }
    );
    assert.equal(completeRes.status, 400);
    assert.match(
      completeRes.data.message || '',
      /Chưa thể hoàn thành buổi tập trước thời điểm kết thúc/
    );

    const dbSession = await prisma.session.findUnique({
      where: { id: futureSession.id },
    });
    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const completionLogs = await prisma.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'SESSION_EVENT',
        eventType: 'SESSION_COMPLETED',
      },
    });
    assert.equal(dbSession.status, 'Sắp tới');
    assert.equal(dbClient.packageUsed, 0);
    assert.equal(completionLogs, 0);
  });
}
