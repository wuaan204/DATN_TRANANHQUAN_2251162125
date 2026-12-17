// ============================================================
// DTO: dữ liệu cập nhật hồ sơ học viên
// Chỉ whitelist các trường hồ sơ cơ bản. packageTotal/packageUsed/isArchived/
// role/passwordHash/clientId... không nằm trong DTO và bị từ chối khi gửi lên.
// ============================================================
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateClientDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Tên học viên không được để trống' })
  name?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại không được để trống' })
  phone?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Mục tiêu không được để trống' })
  goal?: string;

  @IsOptional()
  @IsIn(['Đang tập', 'Tạm nghỉ', 'Hết hạn'], {
    message: 'Trạng thái không hợp lệ',
  })
  status?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
