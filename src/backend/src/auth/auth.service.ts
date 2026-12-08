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

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // Đăng nhập bằng SĐT + mật khẩu, trả về JWT sống 7 ngày
  async login(dto: LoginDto) {
    // Lấy kèm hồ sơ học viên để kiểm tra tài khoản có bị tạm khóa không
    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
      include: { client: true },
    });

    // Không báo rõ "sai SĐT" hay "sai mật khẩu" để tránh dò tài khoản
    if (!user) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không đúng');
    }

    // Học viên bị PT lưu trữ (isArchived) thì không cho đăng nhập
    if (user.role === 'CLIENT' && user.client?.isArchived === true) {
      throw new ForbiddenException('Tài khoản học viên đã bị tạm khóa');
    }

    const isPasswordValid = await compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không đúng');
    }

    // Payload gọn nhẹ: đủ để phân quyền và xác định chủ sở hữu dữ liệu
    const payload = {
      sub: user.id,
      phone: user.phone,
      role: user.role as UserRole,
      clientId: user.clientId,
      name: user.name,
    };

    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        clientId: user.clientId,
      },
    };
  }

  // Trả hồ sơ của chính người đang đăng nhập (req.user do JwtAuthGuard gắn)
  async getMe(currentUser: JwtUser) {
    // CLIENT: đọc thêm tiến độ gói tập mới nhất từ database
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

      return { ...currentUser, client };
    }

    // PT: không gắn hồ sơ học viên
    return { ...currentUser, client: null };
  }
}
