import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateClient,
  CreditStudyDecision,
  UpdateClient,
} from '@repo/shared';
import {
  MEMBER_REPOSITORY,
  type MemberRepositoryPort,
} from '../../../members/domain/ports/member.repository.port';
import {
  CLIENT_PORTAL_PROVISIONING_PORT,
  type ClientPortalProvisioningPort,
} from '../../waste-requests/domain/ports/client-portal-provisioning.port';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../domain/ports/client.repository.port';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

@Injectable()
export class ClientsService {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    @Inject(MEMBER_REPOSITORY)
    private readonly memberRepository: MemberRepositoryPort,
    @Inject(CLIENT_PORTAL_PROVISIONING_PORT)
    private readonly clientPortalProvisioning: ClientPortalProvisioningPort,
  ) {}

  async create(organizationId: string, dto: CreateClient) {
    await this.assertUniqueCode(organizationId, dto.code);
    await this.assertUniqueDocument(organizationId, dto.document);
    if (dto.idAssignedMember) {
      await this.assertValidMember(organizationId, dto.idAssignedMember);
    }
    return this.clientRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.clientRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un cliente con el código "${code}".`,
      );
    }
  }

  private async assertUniqueDocument(
    organizationId: string,
    document: string,
    excludeId?: string,
  ) {
    const existing = await this.clientRepository.findByDocument(
      organizationId,
      document,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un cliente con el documento "${document}".`,
      );
    }
  }

  private async assertValidMember(organizationId: string, memberId: string) {
    const member = await this.memberRepository.findById(memberId);
    if (!member || member.organizationId !== organizationId) {
      throw new BadRequestException('Member not found');
    }
  }

  findAll(
    organizationId: string,
    search?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.clientRepository.findAll(organizationId, {
      search,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  private async findOwned(id: string, organizationId: string) {
    const client = await this.clientRepository.findById(id);

    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Client not found');
    }

    return client;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateClient) {
    await this.findOwned(id, organizationId);
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    if (dto.document) {
      await this.assertUniqueDocument(organizationId, dto.document, id);
    }
    if (dto.idAssignedMember) {
      await this.assertValidMember(organizationId, dto.idAssignedMember);
    }
    return this.clientRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.update(id, { isActive });
  }

  async recordCreditStudy(
    id: string,
    organizationId: string,
    dto: CreditStudyDecision,
    actorUserId: string | null,
  ) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.recordCreditStudy(id, {
      creditStudyStatus: dto.status,
      creditLimit: dto.status === 'APROBADO' ? (dto.creditLimit ?? null) : null,
      creditStudyReason:
        dto.status === 'RECHAZADO' ? (dto.reason?.trim() ?? null) : null,
      creditStudyAt: new Date(),
      creditStudyBy: actorUserId,
    });
  }

  async invitePortalAccess(id: string, organizationId: string) {
    const client = await this.findOwned(id, organizationId);
    if (!client.email) {
      throw new BadRequestException('El cliente no tiene correo registrado.');
    }
    await this.clientPortalProvisioning.ensureAccountAndInvite(
      organizationId,
      client.id,
      client.email,
      client.name,
      'PORTAL_ACCESS',
    );
  }
}
