// ============================================================
// Điểm khởi động (entrypoint) của backend NestJS
// Cấu hình: cổng 4000, prefix /api, CORS cho Zalo Mini App, ValidationPipe
// ============================================================
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Đọc cổng từ .env, mặc định 4000 khi chạy local
  const port = process.env.PORT || 4000;

  // Mọi route đều có tiền tố /api (ví dụ: GET /api/health)
  app.setGlobalPrefix('api');

  // Danh sách origin được phép gọi API:
  // - h5.zdn.vn: Zalo Mini App trên thiết bị thật
  // - zbrowser://h5.zdn.vn: WebView nội bộ của Zalo
  // - localhost:3000 / localhost:2999: frontend dev và Zalo Simulator
  // - FRONTEND_URL: địa chỉ deploy thật (nếu có)
  const allowedOrigins = [
    'https://h5.zdn.vn',
    'zbrowser://h5.zdn.vn',
    'http://localhost:3000',
    'http://localhost:2999',
    process.env.FRONTEND_URL,
  ].filter((origin): origin is string => Boolean(origin));

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // Tự động lọc field lạ (whitelist) và chuyển kiểu dữ liệu cho DTO
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  await app.listen(port);
  console.log(`Backend đang chạy tại http://localhost:${port}/api`);
}

bootstrap();
