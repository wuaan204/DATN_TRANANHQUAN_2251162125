// ============================================================
// Shared helper chuẩn hóa số điện thoại Việt Nam (D14).
// - Chỉ chấp nhận số di động VN dạng 0 + 9 chữ số (đầu 03/05/07/08/09).
// - Cho phép khoảng trắng, dấu chấm, dấu gạch ngang làm ký tự phân cách.
// - Chuyển đầu +84 thành 0.
// - Không tự sửa/suy đoán số sai và không tự gộp tài khoản trùng.
// ============================================================
import { BadRequestException } from '@nestjs/common';

const INVALID_PHONE_MESSAGE = 'Số điện thoại không hợp lệ';

export function normalizePhone(input: unknown): string {
  if (typeof input !== 'string') {
    throw new BadRequestException(INVALID_PHONE_MESSAGE);
  }

  const trimmed = input.trim();
  if (!trimmed) {
    throw new BadRequestException(INVALID_PHONE_MESSAGE);
  }

  // Chỉ cho phép chữ số, tối đa một dấu + ở đầu và các ký tự phân cách hợp lệ.
  if (!/^\+?[0-9\s.-]+$/.test(trimmed)) {
    throw new BadRequestException(INVALID_PHONE_MESSAGE);
  }

  const compact = trimmed.replace(/[\s.-]/g, '');
  let normalized: string;

  if (compact.startsWith('+84')) {
    normalized = `0${compact.slice(3)}`;
  } else if (compact.startsWith('0')) {
    normalized = compact;
  } else {
    throw new BadRequestException(INVALID_PHONE_MESSAGE);
  }

  if (!/^0(3|5|7|8|9)\d{8}$/.test(normalized)) {
    throw new BadRequestException(INVALID_PHONE_MESSAGE);
  }

  return normalized;
}
