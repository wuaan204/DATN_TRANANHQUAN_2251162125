// ============================================================
// AuthService - nghiệp vụ đăng nhập / lấy hồ sơ người dùng
// Tầng Service gọi PrismaService trực tiếp (không có Repository layer)
// ============================================================
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { JwtUser, UserRole } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { normalizePhone } from '../common/phone';

const INVALID_CREDENTIALS_MESSAGE =
  'Số điện thoại hoặc mật khẩu không đúng';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // Đăng nhập bằng SĐT + mật khẩu, trả về JWT sống 7 ngày
  async login(dto: LoginDto) {
    if (
      !dto ||
      typeof dto.phone !== 'string' ||
      typeof dto.password !== 'string' ||
      !dto.password
    ) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    let normalizedPhone: string;
    try {
      normalizedPhone = normalizePhone(dto.phone);
    } catch {
      // Không tiết lộ tài khoản có tồn tại hay không
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const user = await this.prisma.user.findUnique({
      where: { phone: normalizedPhone },
      include: { client: true },
    });

    // Không báo rõ "sai SĐT" hay "sai mật khẩu" để tránh dò tài khoản
    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const isPasswordValid = await compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    if (user.role !== 'PT' && user.role !== 'CLIENT') {
      throw new ForbiddenException('Vai trò tài khoản không hợp lệ');
    }

    if (user.role === 'CLIENT') {
      if (!user.clientId || !user.client || user.client.id !== user.clientId) {
        throw new ForbiddenException(
          'Tài khoản học viên chưa liên kết hồ sơ hợp lệ',
        );
      }
      if (user.client.isArchived) {
        throw new ForbiddenException('Tài khoản học viên đã bị tạm khóa');
      }
      // Không chặn học viên Tạm nghỉ / Hết hạn đăng nhập.
    } else if (user.clientId != null) {
      throw new ForbiddenException('Tài khoản PT không được liên kết hồ sơ học viên');
    }

    // Payload gọn nhẹ: đủ để định danh; guard vẫn kiểm tra lại DB mỗi request
    const payload = {
      sub: user.id,
      phone: user.phone,
      role: user.role as UserRole,
      clientId: user.role === 'CLIENT' ? user.clientId : null,
      name: user.name,
    };

    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        clientId: user.role === 'CLIENT' ? user.clientId : null,
      },
    };
  }

  // Trả hồ sơ của chính người đang đăng nhập (req.user do JwtAuthGuard gắn)
  async getMe(currentUser: JwtUser) {
    if (currentUser.role === 'CLIENT') {
      if (!currentUser.clientId) {
        throw new ForbiddenException('Tài khoản chưa liên kết hồ sơ học viên');
      }

      const client = await this.prisma.client.findUnique({
        where: { id: currentUser.clientId },
        select: {
          id: true,
          name: true,
          phone: true,
          goal: true,
          status: true,
          packageUsed: true,
          packageTotal: true,
          lastWorkoutDate: true,
          isArchived: true,
        },
      });

      if (!client) {
        throw new NotFoundException('Không tìm thấy hồ sơ học viên');
      }
      if (client.isArchived) {
        throw new UnauthorizedException('Phiên đăng nhập không còn hợp lệ');
      }

      return { ...currentUser, client };
    }

    return { ...currentUser, client: null };
  }
}
