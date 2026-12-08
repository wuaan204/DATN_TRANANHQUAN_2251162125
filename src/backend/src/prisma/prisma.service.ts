// ============================================================
// PrismaService - lớp duy nhất giao tiếp với database
// Được inject vào các Service (Controller -> Service -> Prisma)
// ============================================================
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  // Mở kết nối ngay khi app khởi động để phát hiện sớm DATABASE_URL sai.
  // Nếu Neon chưa sẵn sàng, chỉ cảnh báo để app vẫn chạy và /api/health báo lỗi rõ ràng.
  async onModuleInit() {
    try {
      await this.$connect();
      console.log('Đã kết nối PostgreSQL thành công');
    } catch (error) {
      console.warn('Chưa kết nối được PostgreSQL:', (error as Error).message);
    }
  }

  // Đóng kết nối khi tắt app, tránh treo tiến trình trong lúc dev
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
