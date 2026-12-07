import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { BanUser } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async ban(targetUserId: string, actorUserId: string, dto: BanUser) {
    if (targetUserId === actorUserId) {
      throw new BadRequestException('You cannot ban yourself');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const banned = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        banned: true,
        banReason: dto.banReason ?? 'No reason',
        banExpires: dto.banExpiresIn
          ? new Date(Date.now() + dto.banExpiresIn * 1000)
          : null,
      },
    });

    await this.prisma.session.deleteMany({ where: { userId: targetUserId } });
    return banned;
  }

  async unban(targetUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { banned: false, banReason: null, banExpires: null },
    });
  }

  async listOrganizationsByUser(): Promise<
    Record<string, { id: string; name: string }[]>
  > {
    const members = await this.prisma.member.findMany({
      select: {
        userId: true,
        organization: { select: { id: true, name: true } },
      },
    });
    const byUser: Record<string, { id: string; name: string }[]> = {};
    for (const member of members) {
      (byUser[member.userId] ??= []).push(member.organization);
    }
    return byUser;
  }

  listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  revokeAllSessions(userId: string) {
    return this.prisma.session.deleteMany({ where: { userId } });
  }

  revokeSession(userId: string, token: string) {
    return this.prisma.session.deleteMany({ where: { userId, token } });
  }
}
