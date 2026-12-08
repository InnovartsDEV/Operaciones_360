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
  OverdueCarteraActions,
  UpdateClient,
} from '@repo/shared';
import {
  MEMBER_REPOSITORY,
  type MemberRepositoryPort,
} from '../../../core/members/domain/ports/member.repository.port';
import {
  CLIENT_PORTAL_PROVISIONING_PORT,
  type ClientPortalProvisioningPort,
} from '../../../bioger-360/waste-requests/domain/ports/client-portal-provisioning.port';
import {
  CLIENT_CARTERA_PORT,
  type ClientCarteraPort,
} from '../domain/ports/client-cartera.port';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../domain/ports/client.repository.port';
import type {
  ClientCarteraValue,
  ClientFilterFacets,
  ClientListFilters,
  ClientListItem,
  ClientStatusFilter,
} from '../domain/entities/client-list-filter.entity';
import type { Client } from '../domain/entities/client.entity';

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 20;

function clientEmailConflictMessage(email: string) {
  return `Ya existe un cliente con el correo de inicio de sesión "${email}".`;
}

function userEmailConflictMessage(email: string) {
  return `Ya existe un usuario con el correo "${email}".`;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  );
}

@Injectable()
export class ClientsService {
  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    @Inject(MEMBER_REPOSITORY)
    private readonly memberRepository: MemberRepositoryPort,
    @Inject(CLIENT_PORTAL_PROVISIONING_PORT)
    private readonly clientPortalProvisioning: ClientPortalProvisioningPort,
    @Inject(CLIENT_CARTERA_PORT)
    private readonly clientCartera: ClientCarteraPort,
  ) {}

  async create(organizationId: string, dto: CreateClient) {
    await this.assertUniqueCode(organizationId, dto.code);
    await this.assertUniqueDocument(organizationId, dto.document);
    if (dto.email) {
      await this.assertUniqueEmail(organizationId, dto.email);
    }
    if (dto.idAssignedMember) {
      await this.assertValidMember(organizationId, dto.idAssignedMember);
    }
    return this.withEmailConflict(organizationId, dto.email, () =>
      this.clientRepository.create(organizationId, dto),
    );
  }

  private async assertUniqueEmail(
    organizationId: string,
    email: string,
    excludeId?: string,
  ) {
    const existing = await this.clientRepository.findByEmail(
      organizationId,
      email,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(clientEmailConflictMessage(email));
    }
  }

  private async resolvePortalUserForEmailChange(
    client: Client,
    organizationId: string,
    email: string | null | undefined,
  ): Promise<string | undefined> {
    if (email === undefined || email === client.email) return undefined;
    if (email) {
      await this.assertUniqueEmail(organizationId, email, client.id);
    }
    if (!client.email) return undefined;
    const portalUser = await this.clientRepository.findPortalUserByEmail(
      client.id,
      client.email,
    );
    if (!portalUser) return undefined;
    if (!email) {
      throw new BadRequestException(
        'No se puede quitar el correo de inicio de sesión de un cliente con acceso al portal.',
      );
    }
    if (await this.clientRepository.isUserEmailTaken(email, portalUser.id)) {
      throw new ConflictException(userEmailConflictMessage(email));
    }
    return portalUser.id;
  }

  private async withEmailConflict<T>(
    organizationId: string,
    email: string | null | undefined,
    action: () => Promise<T>,
    excludeClientId?: string,
    excludeUserId?: string,
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (!email || !isUniqueViolation(error)) throw error;
      const client = await this.clientRepository.findByEmail(
        organizationId,
        email,
      );
      if (client && client.id !== excludeClientId) {
        throw new ConflictException(clientEmailConflictMessage(email));
      }
      if (
        excludeUserId &&
        (await this.clientRepository.isUserEmailTaken(email, excludeUserId))
      ) {
        throw new ConflictException(userEmailConflictMessage(email));
      }
      throw error;
    }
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

  async findAll(
    organizationId: string,
    search?: string,
    limit?: number,
    offset?: number,
    filters: ClientListFilters = {},
  ): Promise<{ items: ClientListItem[]; total: number }> {
    const cappedLimit = Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT);
    const status = filters.status?.length ? filters.status : undefined;
    const cartera = filters.cartera?.length ? filters.cartera : undefined;

    let ids: string[] | undefined;
    if (cartera) {
      const candidates =
        await this.clientRepository.findBasicInfo(organizationId);
      const snapshot = await this.clientCartera.getSnapshot(organizationId);
      ids = candidates
        .filter((candidate) =>
          cartera.includes(snapshot.statuses.get(candidate.id) ?? 'unverified'),
        )
        .map((candidate) => candidate.id);
      if (ids.length === 0) {
        return { items: [], total: 0 };
      }
    }

    const page = await this.clientRepository.findAll(organizationId, {
      search,
      limit: cappedLimit,
      offset: offset ?? 0,
      status,
      ids,
      siesaVerified: filters.siesaVerified,
    });

    const statuses = await this.clientCartera.resolveForClients(
      organizationId,
      page.items.map((item) => ({ id: item.id, code: item.code })),
    );

    return {
      items: page.items.map((item) => ({
        ...item,
        cartera: statuses.get(item.id) ?? ('unverified' as ClientCarteraValue),
      })),
      total: page.total,
    };
  }

  async getFilters(organizationId: string): Promise<ClientFilterFacets> {
    const clients = await this.clientRepository.findBasicInfo(organizationId);
    const snapshot = await this.clientCartera.getSnapshot(organizationId);

    const statusCounts = new Map<ClientStatusFilter, number>([
      ['active', 0],
      ['inactive', 0],
    ]);
    const carteraCounts = new Map<ClientCarteraValue, number>([
      ['overdue', 0],
      ['current', 0],
      ['unverified', 0],
    ]);
    const siesaCounts = new Map<'true' | 'false', number>([
      ['true', 0],
      ['false', 0],
    ]);

    for (const client of clients) {
      const status: ClientStatusFilter = client.isActive
        ? 'active'
        : 'inactive';
      statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
      const cartera = snapshot.statuses.get(client.id) ?? 'unverified';
      carteraCounts.set(cartera, (carteraCounts.get(cartera) ?? 0) + 1);
      const siesa = client.siesaVerified ? 'true' : 'false';
      siesaCounts.set(siesa, (siesaCounts.get(siesa) ?? 0) + 1);
    }

    return {
      status: [...statusCounts].map(([value, count]) => ({ value, count })),
      cartera: [...carteraCounts].map(([value, count]) => ({ value, count })),
      siesaVerified: [...siesaCounts].map(([value, count]) => ({
        value,
        count,
      })),
      stale: snapshot.stale,
      checkedAt: snapshot.checkedAt,
    };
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
    const client = await this.findOwned(id, organizationId);
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    if (dto.document) {
      await this.assertUniqueDocument(organizationId, dto.document, id);
    }
    if (dto.idAssignedMember) {
      await this.assertValidMember(organizationId, dto.idAssignedMember);
    }
    const portalUserId = await this.resolvePortalUserForEmailChange(
      client,
      organizationId,
      dto.email,
    );
    return this.withEmailConflict(
      organizationId,
      dto.email,
      () => this.clientRepository.update(id, dto, { portalUserId }),
      id,
      portalUserId,
    );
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

  async setOverdueCarteraActions(
    id: string,
    organizationId: string,
    dto: OverdueCarteraActions,
    actorUserId: string | null,
  ) {
    await this.findOwned(id, organizationId);
    return this.clientRepository.setOverdueCarteraActions(id, {
      allowOverdueCarteraActions: dto.allowed,
      overdueCarteraActionsReason: dto.reason.trim(),
      overdueCarteraActionsAt: new Date(),
      overdueCarteraActionsBy: actorUserId,
    });
  }

  async invitePortalAccess(id: string, organizationId: string) {
    const client = await this.findOwned(id, organizationId);
    if (!client.email) {
      throw new BadRequestException(
        'El cliente no tiene correo de inicio de sesión registrado.',
      );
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
