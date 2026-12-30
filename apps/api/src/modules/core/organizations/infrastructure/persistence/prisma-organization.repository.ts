import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Organization, OrganizationPage } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  OrganizationPageQuery,
  OrganizationRepositoryPort,
} from '../../domain/ports/organization.repository.port';

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private where(
    search?: string,
    userId?: string,
  ): Prisma.OrganizationWhereInput {
    const term = search?.trim();
    return {
      ...(userId ? { members: { some: { userId } } } : {}),
      ...(term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { slug: { contains: term, mode: 'insensitive' } },
              { nit: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async findAll(search?: string): Promise<Organization[]> {
    const organizations = await this.prisma.organization.findMany({
      where: this.where(search),
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return organizations as unknown as Organization[];
  }

  async findPage(query: OrganizationPageQuery): Promise<OrganizationPage> {
    const where = this.where(query.search, query.userId);
    const [items, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.organization.count({ where }),
    ]);
    return { items: items as unknown as Organization[], total };
  }

  findById(id: string) {
    return this.prisma.organization.findUnique({ where: { id } });
  }

  findBySlug(slug: string) {
    return this.prisma.organization.findUnique({ where: { slug } });
  }

  async ensureAdminMember(
    organizationId: string,
    userId: string,
  ): Promise<void> {
    await this.prisma.member.upsert({
      where: { organizationId_userId: { organizationId, userId } },
      update: { role: 'admin' },
      create: { organizationId, userId, role: 'admin' },
    });
  }
}
