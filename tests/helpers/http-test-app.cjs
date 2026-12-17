// ============================================================
// Khởi động backend NestJS thật trên cổng ngẫu nhiên cho HTTP integration test.
// Bắt buộc dùng database TEST đã qua fail-closed test-db.cjs.
// ============================================================
const path = require('node:path');
const { createRequire } = require('node:module');
const { ROOT, loadBackend } = require('./backend.cjs');

const backendRequire = createRequire(
  path.join(ROOT, 'src', 'backend', 'package.json')
);

function getBackendLibs() {
  return {
    NestFactory: backendRequire('@nestjs/core').NestFactory,
    ValidationPipe: backendRequire('@nestjs/common').ValidationPipe,
    JwtService: backendRequire('@nestjs/jwt').JwtService,
    hash: backendRequire('bcryptjs').hash,
    compare: backendRequire('bcryptjs').compare,
  };
}

async function startHttpTestApp(config, options = {}) {
  if (!config || !config.url) {
    throw new Error('Thiếu cấu hình database test cho HTTP integration test.');
  }
  const jwtSecret =
    options.jwtSecret ||
    'phase4-http-integration-test-secret-key-2026-very-long';

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = config.url;
  process.env.JWT_SECRET = jwtSecret;

  const { NestFactory, ValidationPipe } = getBackendLibs();
  const { AppModule } = loadBackend('app.module.js');

  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');

  const url = await app.getUrl();
  const baseUrl = `${url.replace(/\/$/, '')}/api`;
  return { app, baseUrl, jwtSecret, libs: getBackendLibs() };
}

async function httpJson(baseUrl, method, endpoint, options = {}) {
  const { token, body } = options;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, ok: response.ok, data };
}

module.exports = { startHttpTestApp, httpJson, getBackendLibs };
