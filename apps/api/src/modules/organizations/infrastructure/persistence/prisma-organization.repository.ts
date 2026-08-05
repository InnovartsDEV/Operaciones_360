import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { OrganizationRepositoryPort } from '../../domain/ports/organization.repository.port';

@Injectable()
export class PrismaOrganizationRepository implements OrganizationRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.organization.findMany({ orderBy: { name: 'asc' } });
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
    // Re-asserts 'admin' even if the member row already existed (e.g. a
    // previous support session was demoted) — support access should always
    // grant full control, not whatever role happened to be left over.
    await this.prisma.member.upsert({
      where: { organizationId_userId: { organizationId, userId } },
      update: { role: 'admin' },
      create: { organizationId, userId, role: 'admin' },
    });
  }
}
