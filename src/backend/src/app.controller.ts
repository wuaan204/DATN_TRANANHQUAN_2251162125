// ============================================================
// AppController - tầng Controller (chỉ nhận request và trả response)
// ============================================================
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // GET /api/health
  // Kiểm tra backend + database còn sống không.
  // Cũng dùng để "warm up" Neon PostgreSQL trước khi demo trực tiếp.
  @Get('health')
  checkHealth() {
    return this.appService.checkHealth();
  }
}
