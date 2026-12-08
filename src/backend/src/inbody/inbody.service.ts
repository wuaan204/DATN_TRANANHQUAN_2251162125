// ============================================================
// InbodyService - nghiệp vụ chỉ số InBody
// ============================================================
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInBodyDto } from './dto/create-inbody.dto';
import { UpdateInBodyDto } from './dto/update-inbody.dto';

@Injectable()
export class InbodyService {
  constructor(private readonly prisma: PrismaService) {}

  // ----- Helper: tìm bản ghi InBody, ném 404 nếu không có -----
  private async findRecordOrFail(id: number) {
    const record = await this.prisma.inBodyRecord.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException('Không tìm thấy bản ghi InBody');
    }
    return record;
  }

  // Danh sách bản ghi InBody (có thể lọc theo clientId), mới nhất trước
  async findAll(clientId?: number) {
    return this.prisma.inBodyRecord.findMany({
      where: clientId ? { clientId } : {},
      include: { client: { select: { name: true } } },
      orderBy: { measuredAt: 'desc' },
    });
  }

  // Thêm bản ghi InBody mới cho học viên
  async create(dto: CreateInBodyDto) {
    const client = await this.prisma.client.findFirst({
      where: { id: dto.clientId, isArchived: false },
    });
    if (!client) {
      throw new NotFoundException('Không tìm thấy học viên');
    }

    return this.prisma.inBodyRecord.create({
      data: {
        clientId: dto.clientId,
        measuredAt: dto.measuredAt ? new Date(dto.measuredAt) : new Date(),
        weight: dto.weight,
        bodyFat: dto.bodyFat,
        muscleMass: dto.muscleMass,
        bmi: dto.bmi,
        note: dto.note ?? '',
      },
    });
  }

  // Sửa bản ghi InBody (nhập sai cân nặng, tỷ lệ mỡ...)
  async update(id: number, dto: UpdateInBodyDto) {
    await this.findRecordOrFail(id);

    const { measuredAt, ...rest } = dto;

    return this.prisma.inBodyRecord.update({
      where: { id },
      data: {
        ...rest,
        ...(measuredAt ? { measuredAt: new Date(measuredAt) } : {}),
      },
    });
  }

  // Xóa bản ghi InBody nhập nhầm
  async remove(id: number) {
    await this.findRecordOrFail(id);
    await this.prisma.inBodyRecord.delete({ where: { id } });
    return { message: 'Đã xóa bản ghi InBody' };
  }
}
