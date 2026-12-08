// ============================================================
// AppService - tầng Service, gọi PrismaService trực tiếp (không qua Repository)
// ============================================================
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  // Chạy một câu query rất nhẹ để xác nhận kết nối database
  async checkHealth() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      };
    } catch {
      // Database chưa sẵn sàng (Neon ngủ đông / sai DATABASE_URL)
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  }
}
