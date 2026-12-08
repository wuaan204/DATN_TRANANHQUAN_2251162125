// ============================================================
// AuthModule - module xác thực dùng chung toàn ứng dụng
// @Global để mọi module khác dùng lại được JwtAuthGuard / RolesGuard
// ============================================================
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

// Khóa dự phòng khi .env chưa có JWT_SECRET (chỉ dùng cho môi trường demo)
const DEFAULT_JWT_SECRET = 'pt-manager-thesis-secret-change-in-prod';

@Global()
@Module({
  imports: [
    // registerAsync để ConfigService kịp đọc .env trước khi cấu hình JWT
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Token sống 7 ngày, ký bằng JWT_SECRET thống nhất với guard
        secret: config.get<string>('JWT_SECRET') || DEFAULT_JWT_SECRET,
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  // Xuất guard + JwtModule để ClientsModule, SessionsModule... dùng @UseGuards
  exports: [JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
