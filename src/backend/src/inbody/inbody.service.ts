// ============================================================
// InbodyService - nghiệp vụ chỉ số InBody
// Phase 5: validate chặt dữ liệu, không ghi vào hồ sơ đã lưu trữ,
// khóa Client row để đồng bộ với luồng lưu trữ.
// ============================================================
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { lockClientRow } from '../common/transaction-locks';
import {
  getVietnamDateFromInstant,
  getVietnamTodayYmd,
} from '../sessions/date-utils';
import { CreateInBodyDto } from './dto/create-inbody.dto';
import { UpdateInBodyDto } from './dto/update-inbody.dto';

@Injectable()
export class InbodyService {
  constructor(private readonly prisma: PrismaService) {}

  private assertFiniteNumber(value: unknown, label: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new BadRequestException(`${label} phải là số hữu hạn`);
    }
    return value;
  }

  private validatePositiveMetric(value: unknown, label: string): number {
    const numberValue = this.assertFiniteNumber(value, label);
    if (numberValue <= 0) {
      throw new BadRequestException(`${label} phải lớn hơn 0`);
    }
    return numberValue;
  }

  private validatePercent(value: unknown, label: string): number {
    const numberValue = this.assertFiniteNumber(value, label);
    if (numberValue < 0 || numberValue > 100) {
      throw new BadRequestException(`${label} phải nằm trong khoảng 0-100%`);
    }
    return numberValue;
  }

  private parseMeasuredAt(
    input: string | undefined,
    now: Date,
    required: boolean,
  ): Date | undefined {
    if (input === undefined || input === null || String(input).trim() === '') {
      if (required) {
        throw new BadRequestException('Ngày đo không được để trống');
      }
      return undefined;
    }
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Ngày đo không hợp lệ');
    }
    const measuredYmd = getVietnamDateFromInstant(parsed);
    const todayYmd = getVietnamTodayYmd(now);
    if (!measuredYmd || measuredYmd > todayYmd) {
      throw new BadRequestException('Ngày đo không được nằm trong tương lai');
    }
    return parsed;
  }

  // Danh sách bản ghi InBody (có thể lọc theo clientId), mới nhất trước.
  // PT vẫn xem được lịch sử của hồ sơ đã lưu trữ.
  async findAll(clientId?: number) {
    if (
      clientId !== undefined &&
      (!Number.isInteger(clientId) || clientId < 1)
    ) {
      throw new BadRequestException('clientId không hợp lệ');
    }
    const records = await this.prisma.inBodyRecord.findMany({
      where: clientId !== undefined ? { clientId } : {},
      orderBy: [{ measuredAt: 'desc' }, { id: 'desc' }],
    });
    if (records.length === 0) return [];
    const clients = await this.prisma.client.findMany({
      where: { id: { in: [...new Set(records.map((item) => item.clientId))] } },
      select: { id: true, name: true, isArchived: true },
    });
    const clientById = new Map(clients.map((item) => [item.id, item]));
    return records
      .map((record) => {
        const client = clientById.get(record.clientId);
        if (!client) return null;
        return {
          ...record,
          client: { name: client.name, isArchived: client.isArchived },
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  // Thêm bản ghi InBody mới cho học viên chưa lưu trữ
  async create(dto: CreateInBodyDto, now: Date = new Date()) {
    const weight = this.validatePositiveMetric(dto.weight, 'Cân nặng');
    const bodyFat = this.validatePercent(dto.bodyFat, 'Tỷ lệ mỡ');
    const muscleMass = this.validatePositiveMetric(
      dto.muscleMass,
      'Khối lượng cơ',
    );
    const bmi = this.validatePositiveMetric(dto.bmi, 'BMI');
    const measuredAt = this.parseMeasuredAt(dto.measuredAt, now, false) ?? now;

    return this.prisma.$transaction(async (tx) => {
      const locked = await lockClientRow(tx, dto.clientId);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({
        where: { id: dto.clientId },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể thêm chỉ số InBody cho học viên đã lưu trữ',
        );
      }

      return tx.inBodyRecord.create({
        data: {
          clientId: dto.clientId,
          measuredAt,
          weight,
          bodyFat,
          muscleMass,
          bmi,
          note: (dto.note ?? '').trim(),
        },
      });
    });
  }

  // Sửa bản ghi InBody của học viên chưa lưu trữ
  async update(id: number, dto: UpdateInBodyDto, now: Date = new Date()) {
    const data: Record<string, unknown> = {};

    if (dto.measuredAt !== undefined) {
      data.measuredAt = this.parseMeasuredAt(dto.measuredAt, now, true);
    }
    if (dto.weight !== undefined) {
      data.weight = this.validatePositiveMetric(dto.weight, 'Cân nặng');
    }
    if (dto.bodyFat !== undefined) {
      data.bodyFat = this.validatePercent(dto.bodyFat, 'Tỷ lệ mỡ');
    }
    if (dto.muscleMass !== undefined) {
      data.muscleMass = this.validatePositiveMetric(
        dto.muscleMass,
        'Khối lượng cơ',
      );
    }
    if (dto.bmi !== undefined) {
      data.bmi = this.validatePositiveMetric(dto.bmi, 'BMI');
    }
    if (dto.note !== undefined) {
      data.note = String(dto.note).trim();
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'Cần cung cấp ít nhất một trường để cập nhật bản ghi InBody',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.inBodyRecord.findUnique({ where: { id } });
      if (!record) {
        throw new NotFoundException('Không tìm thấy bản ghi InBody');
      }
      const locked = await lockClientRow(tx, record.clientId);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({
        where: { id: record.clientId },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể sửa chỉ số InBody của học viên đã lưu trữ',
        );
      }

      return tx.inBodyRecord.update({
        where: { id },
        data,
      });
    });
  }

  // Xóa bản ghi InBody nhập nhầm (không cho xóa dữ liệu của hồ sơ đã lưu trữ)
  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const record = await tx.inBodyRecord.findUnique({ where: { id } });
      if (!record) {
        throw new NotFoundException('Không tìm thấy bản ghi InBody');
      }
      const locked = await lockClientRow(tx, record.clientId);
      if (!locked) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      const client = await tx.client.findUnique({
        where: { id: record.clientId },
      });
      if (!client) {
        throw new NotFoundException('Không tìm thấy học viên');
      }
      if (client.isArchived) {
        throw new BadRequestException(
          'Không thể xóa chỉ số InBody của học viên đã lưu trữ',
        );
      }
      await tx.inBodyRecord.delete({ where: { id } });
      return { message: 'Đã xóa bản ghi InBody' };
    });
  }
}
