import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  parseSidebarLayout,
  type UpdateUserPreferencesInput,
  type UserPreferences,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

@Injectable()
export class UserPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string): Promise<UserPreferences> {
    const row = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { sidebarLayout: true },
    });
    return { sidebarLayout: parseSidebarLayout(row?.sidebarLayout) };
  }

  async update(
    userId: string,
    input: UpdateUserPreferencesInput,
  ): Promise<UserPreferences> {
    const sidebarLayout = input.sidebarLayout ?? undefined;
    const row = await this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId, sidebarLayout },
      update: { sidebarLayout: input.sidebarLayout ?? Prisma.DbNull },
      select: { sidebarLayout: true },
    });
    return { sidebarLayout: parseSidebarLayout(row.sidebarLayout) };
  }
}
