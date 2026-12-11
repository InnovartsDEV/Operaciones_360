import { Injectable } from '@nestjs/common';
import type { AssignMemberArea } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { MemberRepositoryPort } from '../../domain/ports/member.repository.port';

const userSelect = {
  id: true,
  name: true,
  email: true,
  image: true,
  username: true,
} as const;

@Injectable()
export class PrismaMemberRepository implements MemberRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, role?: string) {
    const members = await this.prisma.member.findMany({
      where: {
        organizationId,
        user: {
          is: {
            OR: [
              { role: null },
              { NOT: { role: { contains: 'superadmin' } } },
            ],
          },
        },
        ...(role ? { role: { contains: role } } : {}),
      },
      include: { user: { select: userSelect } },
      orderBy: { createdAt: 'asc' },
    });
    if (!role) return members;
    return members.filter((member) => member.role.split(',').includes(role));
  }

  findById(id: string) {
    return this.prisma.member.findUnique({
      where: { id },
      include: { user: { select: userSelect } },
    });
  }

  updateArea(id: string, dto: AssignMemberArea) {
    return this.prisma.member.update({
      where: { id },
      data: { areaId: dto.areaId ?? null },
      include: { user: { select: userSelect } },
    });
  }
}
