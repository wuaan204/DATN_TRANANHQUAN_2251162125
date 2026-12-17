// ============================================================
// Phase 5 — HTTP integration tests thật (NestJS + PostgreSQL TEST)
// Phân quyền, contact revision, InBody validation, interactions,
// dashboard, Client Portal fields/leak protection.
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
    'Phase 5 HTTP integration tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const dateUtils = loadBackend('sessions/date-utils.js');

  const NOTE_PREFIX = 'PHASE5HTTP_TEST';
  const PT_PASSWORD = 'PtPassword123!';
  const CLIENT_PASSWORD = 'ClientPass123!';

  let prisma;
  let app;
  let baseUrl;
  let hash;
  let ptUser;
  let ptToken;
  const extraUserPhones = [];

  async function api(method, endpoint, options = {}) {
    return httpJson(baseUrl, method, endpoint, options);
  }

  async function login(phone, password) {
    return api('POST', '/auth/login', { body: { phone, password } });
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = overrides.phone || makeUniquePhone();
    const password = overrides.password || CLIENT_PASSWORD;
    const client = await prisma.client.create({
      data: {
        name: `Phase 5 HTTP ${suffix}`,
        phone,
        goal: 'Kiểm thử HTTP Phase 5',
        packageTotal: 10,
        packageUsed: 2,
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

  function cleanupClientWhere() {
    return {
      OR: [
        { note: { startsWith: NOTE_PREFIX } },
        { name: { startsWith: 'Phase 5 HTTP ' } },
      ],
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({ where: cleanupClientWhere() });

    const started = await startHttpTestApp(config);
    app = started.app;
    baseUrl = started.baseUrl;
    hash = started.libs.hash;

    const ptPhone = makeUniquePhone();
    extraUserPhones.push(ptPhone);
    ptUser = await prisma.user.create({
      data: {
        phone: ptPhone,
        passwordHash: await hash(PT_PASSWORD, 4),
        name: 'Phase 5 HTTP PT',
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
          .deleteMany({ where: { phone: { in: [...new Set(extraUserPhones)] } } })
          .catch(() => {});
      }
    }
    if (app) await app.close().catch(() => {});
    if (prisma) await prisma.$disconnect().catch(() => {});
  });

  test('HTTP-1 — CLIENT gửi yêu cầu liên hệ: trim, tăng revision; nội dung rỗng bị 400', async () => {
    const linked = await createLinkedClient('CONTACT_SEND');
    const token = await clientToken(linked);

    const emptyRes = await api('POST', '/client-portal/zalo-message', {
      token,
      body: { messageText: '   ' },
    });
    assert.equal(emptyRes.status, 400);

    const sendRes = await api('POST', '/client-portal/zalo-message', {
      token,
      body: { messageText: '  PT ơi em cần đổi lịch  ', clientId: 999999 },
    });
    assert.equal(sendRes.status, 201);
    assert.equal(sendRes.data.zaloRevision, 1);
    assert.equal(sendRes.data.hasUnreadZalo, true);

    const db = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(db.zaloRevision, 1);
    assert.equal(db.lastZaloMessage, 'PT ơi em cần đổi lịch');
    assert.equal(db.hasUnreadZalo, true);
    const logs = await prisma.interactionLog.count({
      where: {
        clientId: linked.client.id,
        kind: 'CLIENT_CONTACT',
        eventType: 'CONTACT_SENT',
      },
    });
    assert.equal(logs, 1);
  });

  test('HTTP-2 — PT xác nhận liên hệ theo revision: đúng thành công, cũ 409 có currentZaloRevision, giữ yêu cầu mới', async () => {
    const linked = await createLinkedClient('CONTACT_CONFIRM');
    const token = await clientToken(linked);
    await api('POST', '/client-portal/zalo-message', {
      token,
      body: { messageText: 'Yêu cầu 1' },
    });
    await api('POST', '/client-portal/zalo-message', {
      token,
      body: { messageText: 'Yêu cầu 2' },
    });

    const stale = await api('POST', `/clients/${linked.client.id}/zalo-contact`, {
      token: ptToken,
      body: { zaloRevision: 1 },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.currentZaloRevision, 2);
    const afterStale = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(afterStale.hasUnreadZalo, true);
    assert.equal(afterStale.lastZaloMessage, 'Yêu cầu 2');

    const okRes = await api('POST', `/clients/${linked.client.id}/zalo-contact`, {
      token: ptToken,
      body: { zaloRevision: 2 },
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.data.hasUnreadZalo, false);
    assert.equal(okRes.data.zaloRevision, 2);
    assert.equal(okRes.data.lastZaloMessage, 'Yêu cầu 2');

    const repeat = await api('POST', `/clients/${linked.client.id}/zalo-contact`, {
      token: ptToken,
      body: { zaloRevision: 2 },
    });
    assert.equal(repeat.status, 201);
    assert.equal(repeat.data.alreadyConfirmed, true);
    assert.equal(
      await prisma.interactionLog.count({
        where: {
          clientId: linked.client.id,
          kind: 'CLIENT_CONTACT',
          eventType: 'CONTACT_CONFIRMED',
        },
      }),
      1
    );

    // Thiếu/sai kiểu zaloRevision bị validate 400
    const invalid = await api('POST', `/clients/${linked.client.id}/zalo-contact`, {
      token: ptToken,
      body: { zaloRevision: '2' },
    });
    assert.equal(invalid.status, 400);
  });

  test('HTTP-3 — Phân quyền InBody: PT CRUD, CLIENT chỉ xem của mình và không ghi được', async () => {
    const linked = await createLinkedClient('INBODY');
    const other = await createLinkedClient('INBODY_OTHER');
    const token = await clientToken(linked);
    const yesterdayYmd = dateUtils.addDaysYmd(
      dateUtils.getVietnamTodayYmd(),
      -1
    );
    const measuredAt = dateUtils.toPrismaDate(yesterdayYmd).toISOString();

    const forbiddenCreate = await api('POST', '/inbody', {
      token,
      body: {
        clientId: linked.client.id,
        measuredAt,
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    assert.equal(forbiddenCreate.status, 403);
    const forbiddenList = await api('GET', '/inbody', { token });
    assert.equal(forbiddenList.status, 403);

    const createRes = await api('POST', '/inbody', {
      token: ptToken,
      body: {
        clientId: linked.client.id,
        measuredAt,
        weight: 70.5,
        bodyFat: 22.5,
        muscleMass: 30.2,
        bmi: 23.1,
        note: '  Đo lần 1  ',
      },
    });
    assert.equal(createRes.status, 201);
    const recordId = createRes.data.id;
    assert.equal(createRes.data.note, 'Đo lần 1');

    // CLIENT chỉ thấy dữ liệu của mình, không thấy học viên khác
    const portalInbody = await api('GET', '/client-portal/inbody', { token });
    assert.equal(portalInbody.status, 200);
    assert.equal(portalInbody.data.length, 1);
    assert.equal(portalInbody.data[0].id, recordId);
    assert.ok(
      portalInbody.data.every((item) => item.clientId === linked.client.id)
    );

    // PT sửa/xóa được
    const patchRes = await api('PATCH', `/inbody/${recordId}`, {
      token: ptToken,
      body: { weight: 69.8 },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.weight, 69.8);

    const deleteOther = await api('DELETE', `/inbody/${recordId}`, {
      token,
    });
    assert.equal(deleteOther.status, 403);
    const deleteRes = await api('DELETE', `/inbody/${recordId}`, {
      token: ptToken,
    });
    assert.equal(deleteRes.status, 200);
    assert.ok(other.client.id);
  });

  test('HTTP-4 — InBody HTTP chặn ngày tương lai, số/percent không hợp lệ và hồ sơ đã lưu trữ', async () => {
    const linked = await createLinkedClient('INBODY_VALIDATION');
    const archived = await createLinkedClient('INBODY_ARCHIVED', {
      isArchived: true,
    });
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const tomorrowYmd = dateUtils.addDaysYmd(todayYmd, 1);
    const validBody = {
      clientId: linked.client.id,
      measuredAt: `${todayYmd}T00:00:00.000Z`,
      weight: 70,
      bodyFat: 20,
      muscleMass: 30,
      bmi: 22,
    };

    const futureRes = await api('POST', '/inbody', {
      token: ptToken,
      body: {
        ...validBody,
        measuredAt: `${tomorrowYmd}T00:00:00.000Z`,
      },
    });
    assert.equal(futureRes.status, 400);

    for (const badPatch of [
      { weight: '70' },
      { weight: 'abc' },
      { bodyFat: 101 },
      { bodyFat: -1 },
      { muscleMass: 0 },
      { bmi: 'NaN' },
    ]) {
      const res = await api('POST', '/inbody', {
        token: ptToken,
        body: { ...validBody, ...badPatch },
      });
      assert.equal(res.status, 400, `phải chặn ${JSON.stringify(badPatch)}`);
    }

    const archivedCreate = await api('POST', '/inbody', {
      token: ptToken,
      body: { ...validBody, clientId: archived.client.id },
    });
    assert.equal(archivedCreate.status, 400);

    const okRecord = await prisma.inBodyRecord.create({
      data: {
        clientId: archived.client.id,
        measuredAt: dateUtils.toPrismaDate(todayYmd),
        weight: 70,
        bodyFat: 20,
        muscleMass: 30,
        bmi: 22,
      },
    });
    const archivedPatch = await api('PATCH', `/inbody/${okRecord.id}`, {
      token: ptToken,
      body: { weight: 71 },
    });
    assert.equal(archivedPatch.status, 400);
    const archivedDelete = await api('DELETE', `/inbody/${okRecord.id}`, {
      token: ptToken,
    });
    assert.equal(archivedDelete.status, 400);
    const archivedHistory = await api(
      'GET',
      `/inbody?clientId=${archived.client.id}`,
      { token: ptToken }
    );
    assert.equal(archivedHistory.status, 200);
    assert.ok(archivedHistory.data.some((item) => item.id === okRecord.id));
  });

  test('HTTP-5 — Ghi chú nội bộ PT: trim/validate, CLIENT không truy cập API và không thấy trong Portal', async () => {
    const linked = await createLinkedClient('INTERACTION', {
      note: 'CLIENT_INTERNAL_NOTE_SECRET',
    });
    const token = await clientToken(linked);

    const emptyRes = await api('POST', '/interactions', {
      token: ptToken,
      body: { clientId: linked.client.id, content: '   ' },
    });
    assert.equal(emptyRes.status, 400);

    const createRes = await api('POST', '/interactions', {
      token: ptToken,
      body: {
        clientId: linked.client.id,
        content: '  Ghi chú nội bộ HTTP  ',
        nextAction: '  Việc cần làm  ',
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.kind, 'INTERNAL_NOTE');
    assert.equal(createRes.data.eventType, 'NOTE_CREATED');
    assert.equal(createRes.data.content, 'Ghi chú nội bộ HTTP');
    assert.equal(createRes.data.nextAction, 'Việc cần làm');

    for (const [method, endpoint, body] of [
      ['GET', '/interactions'],
      ['POST', '/interactions', { clientId: linked.client.id, content: 'x' }],
      ['PATCH', `/interactions/${createRes.data.id}/toggle`, {}],
      ['DELETE', `/interactions/${createRes.data.id}`],
    ]) {
      const res = await api(method, endpoint, { token, body });
      assert.equal(res.status, 403, `${method} ${endpoint} phải 403 với CLIENT`);
    }

    const profile = await api('GET', '/client-portal/profile', { token });
    const sessions = await api('GET', '/client-portal/sessions', { token });
    const serialized = JSON.stringify({ profile: profile.data, sessions: sessions.data });
    assert.equal(profile.status, 200);
    assert.ok(!serialized.includes('Ghi chú nội bộ HTTP'));
    assert.ok(!serialized.includes('CLIENT_INTERNAL_NOTE_SECRET'));
    assert.ok(!serialized.includes('passwordHash'));
  });

  test('HTTP-6 — Dashboard chỉ PT truy cập, trả đúng cấu trúc UC-08', async () => {
    const linked = await createLinkedClient('DASHBOARD');
    const token = await clientToken(linked);
    const forbidden = await api('GET', '/dashboard', { token });
    assert.equal(forbidden.status, 403);

    const res = await api('GET', '/dashboard', { token: ptToken });
    assert.equal(res.status, 200);
    assert.equal(typeof res.data.totalClients, 'number');
    assert.equal(typeof res.data.activeClients, 'number');
    assert.equal(typeof res.data.sessionsThisWeek, 'number');
    assert.equal(typeof res.data.totalInBodyRecords, 'number');
    assert.equal(typeof res.data.unreadZaloCount, 'number');
    assert.equal(typeof res.data.pendingRescheduleCount, 'number');
    assert.ok(Array.isArray(res.data.inactiveClients));
    assert.ok(Array.isArray(res.data.todaySessions));
    assert.ok(Array.isArray(res.data.contactRequests));
  });

  test('HTTP-7 — Client Portal profile trả đủ remaining/scheduled/availableToBook; Tạm nghỉ vẫn xem được', async () => {
    const linked = await createLinkedClient('PORTAL', {
      packageTotal: 10,
      packageUsed: 3,
      status: 'Tạm nghỉ',
    });
    const token = await clientToken(linked);
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const futureYmd = dateUtils.addDaysYmd(todayYmd, 5);
    await prisma.session.create({
      data: {
        clientId: linked.client.id,
        dateLabel: dateUtils.ymdToDisplayDate(futureYmd),
        sessionDate: dateUtils.toPrismaDate(futureYmd),
        sessionDateCanonical: dateUtils.toPrismaDate(futureYmd),
        time: '06:30 - 07:30',
        workoutType: 'HTTP Portal',
        status: 'Sắp tới',
      },
    });

    const res = await api('GET', '/client-portal/profile', { token });
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'Tạm nghỉ');
    assert.equal(res.data.packageTotal, 10);
    assert.equal(res.data.packageUsed, 3);
    assert.equal(res.data.remainingSessions, 7);
    assert.equal(res.data.scheduledSessions, 1);
    assert.equal(res.data.availableToBook, 6);
    assert.equal('note' in res.data, false);
  });

  test('HTTP-8 — CLIENT không thể gọi API ghi InBody/Interaction/Contact confirm của PT', async () => {
    const linked = await createLinkedClient('FORBIDDEN');
    const token = await clientToken(linked);
    const requests = [
      ['GET', '/inbody'],
      ['POST', '/inbody', { clientId: linked.client.id, weight: 70, bodyFat: 20, muscleMass: 30, bmi: 22 }],
      ['PATCH', '/inbody/1', { weight: 70 }],
      ['DELETE', '/inbody/1'],
      ['GET', '/interactions'],
      ['POST', '/interactions', { clientId: linked.client.id, content: 'x' }],
      ['PATCH', '/interactions/1/toggle', {}],
      ['DELETE', '/interactions/1'],
      ['POST', `/clients/${linked.client.id}/zalo-contact`, { zaloRevision: 0 }],
      ['GET', '/dashboard'],
    ];
    for (const [method, endpoint, body] of requests) {
      const res = await api(method, endpoint, { token, body });
      assert.equal(res.status, 403, `${method} ${endpoint} phải trả 403`);
    }
  });
}
