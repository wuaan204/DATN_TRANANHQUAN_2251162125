// ============================================================
// Sinh mật khẩu khởi tạo ngẫu nhiên an toàn cho tài khoản học viên.
// Dùng crypto.randomInt để không phụ thuộc Math.random() và không
// dùng chung một mật khẩu mặc định cho tất cả học viên.
// ============================================================
import { randomInt } from 'node:crypto';

const PASSWORD_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generateInitialPassword(length = 10): string {
  const safeLength = Math.max(8, Math.min(32, length));
  let result = '';
  for (let index = 0; index < safeLength; index += 1) {
    result += PASSWORD_ALPHABET[randomInt(0, PASSWORD_ALPHABET.length)];
  }
  return result;
}
