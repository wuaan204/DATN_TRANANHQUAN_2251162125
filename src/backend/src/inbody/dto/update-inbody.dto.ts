// ============================================================
// DTO: sửa bản ghi InBody (mọi trường tùy chọn, dùng khi nhập sai số liệu)
// ============================================================
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdateInBodyDto {
  @IsOptional()
  @IsDateString({}, { message: 'measuredAt phải là ngày ISO hợp lệ' })
  measuredAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Cân nặng phải là số' })
  @IsPositive({ message: 'Cân nặng phải lớn hơn 0' })
  weight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Tỷ lệ mỡ phải là số' })
  @Min(1, { message: 'Tỷ lệ mỡ phải từ 1% trở lên' })
  @Max(100, { message: 'Tỷ lệ mỡ không được vượt quá 100%' })
  bodyFat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Khối lượng cơ phải là số' })
  @IsPositive({ message: 'Khối lượng cơ phải lớn hơn 0' })
  muscleMass?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'BMI phải là số' })
  @IsPositive({ message: 'BMI phải lớn hơn 0' })
  bmi?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
