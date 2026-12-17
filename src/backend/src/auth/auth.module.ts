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

// Secret cũ từng hardcode fallback: không được dùng nữa.
const INVALID_LEGACY_JWT_SECRET = 'pt-manager-thesis-secret-change-in-prod';
const MIN_JWT_SECRET_LENGTH = 16;

function resolveJwtSecret(config: ConfigService): string {
  const secret = (config.get<string>('JWT_SECRET') ?? '').trim();
  if (
    !secret ||
    secret === INVALID_LEGACY_JWT_SECRET ||
    secret.length < MIN_JWT_SECRET_LENGTH
  ) {
    throw new Error(
      `JWT_SECRET chưa được cấu hình hợp lệ (tối thiểu ${MIN_JWT_SECRET_LENGTH} ký tự, không dùng secret mặc định).`,
    );
  }
  return secret;
}

@Global()
@Module({
  imports: [
    // registerAsync để ConfigService kịp đọc .env trước khi cấu hình JWT
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Token sống 7 ngày, ký bằng JWT_SECRET thống nhất với guard
        secret: resolveJwtSecret(config),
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
