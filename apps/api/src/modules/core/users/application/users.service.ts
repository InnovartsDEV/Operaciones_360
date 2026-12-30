import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { BanUser, ListUsers } from '@repo/shared';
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

  async list(query: ListUsers) {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const search = query.search?.trim();
    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          image: true,
          username: true,
          displayUsername: true,
          role: true,
          banned: true,
          banReason: true,
          banExpires: true,
          twoFactorEnabled: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    const members = await this.prisma.member.findMany({
      where: { userId: { in: users.map((user) => user.id) } },
      select: {
        userId: true,
        organization: { select: { id: true, name: true } },
      },
    });
    const organizationsByUser = new Map<
      string,
      { id: string; name: string }[]
    >();
    for (const member of members) {
      const list = organizationsByUser.get(member.userId) ?? [];
      list.push(member.organization);
      organizationsByUser.set(member.userId, list);
    }
    return {
      items: users.map((user) => ({
        ...user,
        organizations: organizationsByUser.get(user.id) ?? [],
      })),
      total,
      limit,
      offset,
    };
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
