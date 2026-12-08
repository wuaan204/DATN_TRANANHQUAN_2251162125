// ============================================================
// AppModule - module gốc, nơi lắp ghép toàn bộ ứng dụng
// Kiến trúc 2 tầng: Controller -> Service -> PrismaService
// ============================================================
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { ClientPortalModule } from './client-portal/client-portal.module';
import { ClientsModule } from './clients/clients.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { InbodyModule } from './inbody/inbody.module';
import { InteractionsModule } from './interactions/interactions.module';
import { PrismaModule } from './prisma/prisma.module';
import { RescheduleRequestsModule } from './reschedule-requests/reschedule-requests.module';
import { SessionsModule } from './sessions/sessions.module';
import { WorkScheduleModule } from './work-schedule/work-schedule.module';

@Module({
  imports: [
    // Đọc file .env và cho phép inject ConfigService ở mọi nơi
    ConfigModule.forRoot({ isGlobal: true }),
    // Module toàn cục cung cấp PrismaService
    PrismaModule,
    // Module xác thực (@Global): JWT + guard dùng chung cho mọi module
    AuthModule,
    // Các module nghiệp vụ của PT
    ClientsModule,
    SessionsModule,
    InbodyModule,
    InteractionsModule,
    DashboardModule,
    // Khu vực self-service của học viên + luồng xin đổi lịch
    ClientPortalModule,
    RescheduleRequestsModule,
    // Giờ làm việc T2..CN + các ngày/khung giờ PT chủ động chặn
    WorkScheduleModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
