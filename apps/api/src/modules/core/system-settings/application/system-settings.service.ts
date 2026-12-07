import { Injectable } from '@nestjs/common';
import type { UpdateSystemSettings } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

const SINGLETON_ID = 'singleton';

@Injectable()
export class SystemSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get() {
    const existing = await this.prisma.systemSettings.findUnique({
      where: { id: SINGLETON_ID },
    });
    if (existing) return existing;
    return this.prisma.systemSettings.create({ data: {} });
  }

  async update(dto: UpdateSystemSettings) {
    await this.get();
    return this.prisma.systemSettings.update({
      where: { id: SINGLETON_ID },
      data: dto,
    });
  }
}
