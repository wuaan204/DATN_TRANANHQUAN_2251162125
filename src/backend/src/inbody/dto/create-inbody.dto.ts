// ============================================================
// DTO: tạo bản ghi InBody mới
// Validation: cân nặng/cơ/BMI > 0, tỷ lệ mỡ trong khoảng 1-100
// ============================================================
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateInBodyDto {
  @Type(() => Number)
  @IsInt({ message: 'clientId phải là số nguyên' })
  @Min(1, { message: 'clientId không hợp lệ' })
  clientId: number;

  @IsOptional()
  @IsDateString({}, { message: 'measuredAt phải là ngày ISO hợp lệ' })
  measuredAt?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Cân nặng phải là số' })
  @IsPositive({ message: 'Cân nặng phải lớn hơn 0' })
  weight: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Tỷ lệ mỡ phải là số' })
  @Min(1, { message: 'Tỷ lệ mỡ phải từ 1% trở lên' })
  @Max(100, { message: 'Tỷ lệ mỡ không được vượt quá 100%' })
  bodyFat: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Khối lượng cơ phải là số' })
  @IsPositive({ message: 'Khối lượng cơ phải lớn hơn 0' })
  muscleMass: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'BMI phải là số' })
  @IsPositive({ message: 'BMI phải lớn hơn 0' })
  bmi: number;

  @IsOptional()
  @IsString()
  note?: string;
}
