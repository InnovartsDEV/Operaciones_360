import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Prisma, Client as PrismaClient } from '@prisma/client';
import {
  normalizeDocumentNumber,
  type CreateClient,
  type UpdateClient,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { omitKeys } from '../../../../../common/extension/omit-keys';
import {
  CLIENT_EXTENSION,
  type ClientExtensionPort,
} from '../../domain/ports/client-extension.port';
import { NEUTRAL_CLIENT_EXTENSION } from '../../domain/neutral-client-extension';
import { initialSiesaVerified } from '../../../../integrations/siesa/application/siesa-sync-health.service';
import { Client } from '../../domain/entities/client.entity';
import {
  ClientBasicInfo,
  ClientListQuery,
  ClientPage,
  ClientPortalUser,
  ClientRepositoryPort,
  ClientUpdateOptions,
  RecordCreditStudyData,
  SetOverdueCarteraActionsData,
} from '../../domain/ports/client.repository.port';

type ClientInclude = Record<never, never>;

function toClient(row: PrismaClient, extension: ClientExtensionPort): Client {
  return {
    ...omitKeys(row, extension.keys),
    ...extension.fields(row),
    tolerance: row.tolerance === null ? null : row.tolerance.toNumber(),
    creditLimit: row.creditLimit === null ? null : row.creditLimit.toNumber(),
  };
}

function resolveDocumentNumber(
  document: string | undefined,
  documentNumber: string | null | undefined,
): string | null | undefined {
  if (documentNumber !== undefined) {
    return documentNumber
      ? normalizeDocumentNumber(documentNumber)
      : documentNumber;
  }
  if (document !== undefined) {
    return normalizeDocumentNumber(document) || null;
  }
  return undefined;
}

@Injectable()
export class PrismaClientRepository implements ClientRepositoryPort {
  private readonly extension: ClientExtensionPort;
  private readonly include: ClientInclude;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(CLIENT_EXTENSION)
    extension?: ClientExtensionPort,
  ) {
    this.extension = extension ?? NEUTRAL_CLIENT_EXTENSION;
    this.include = this.extension.include as ClientInclude;
  }

  async create(
    organizationId: string,
    dto: CreateClient,
    options: { siesaVerified?: boolean } = {},
  ): Promise<Client> {
    const documentNumber =
      resolveDocumentNumber(dto.document, dto.documentNumber) ?? null;
    const row = await this.prisma.client.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        document: dto.document,
        documentNumber,
        isActive: dto.isActive,
        isBusinessAgent: dto.isBusinessAgent,
        legalRepresentative: dto.legalRepresentative,
        legalRepresentativeDocument: dto.legalRepresentativeDocument,
        legalRepresentativeDocumentPlace: dto.legalRepresentativeDocumentPlace,
        daysDelinquent: dto.daysDelinquent,
        address: dto.address,
        phone: dto.phone,
        contact: dto.contact,
        email: dto.email,
        billingEmail: dto.billingEmail,
        economicActivity: dto.economicActivity,
        admissionDate: dto.admissionDate,
        city: dto.city,
        deparment: dto.deparment,
        country: dto.country,
        idAssignedMember: dto.idAssignedMember,
        isCheckEnabled: dto.isCheckEnabled,
        tolerance: dto.tolerance,
        requiresExitWeighing: dto.requiresExitWeighing,
        creditStatus: dto.creditStatus,
        siesaVerified:
          options.siesaVerified ??
          (await initialSiesaVerified(this.prisma, organizationId)),
        ...this.extension.create(dto),
      },
      include: this.include,
    });
    return toClient(row, this.extension);
  }

  async findAll(
    organizationId: string,
    query: ClientListQuery,
  ): Promise<ClientPage> {
    const conditions: Prisma.ClientWhereInput[] = [];
    if (query.status?.length === 1) {
      conditions.push({ isActive: query.status[0] === 'active' });
    }
    if (query.siesaVerified !== undefined) {
      conditions.push({ siesaVerified: query.siesaVerified });
    }
    if (query.ids?.length) {
      conditions.push({ id: { in: query.ids } });
    }

    const where: Prisma.ClientWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { document: { contains: query.search, mode: 'insensitive' } },
              {
                documentNumber: { contains: query.search, mode: 'insensitive' },
              },
            ],
          }
        : {}),
      ...(conditions.length > 0 ? { AND: conditions } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        include: this.include,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.client.count({ where }),
    ]);

    return { items: rows.map((row) => toClient(row, this.extension)), total };
  }

  async findBasicInfo(organizationId: string): Promise<ClientBasicInfo[]> {
    return this.prisma.client.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, code: true, isActive: true, siesaVerified: true },
    });
  }

  async findById(id: string): Promise<Client | null> {
    const row = await this.prisma.client.findUnique({
      where: { id, deletedAt: null },
      include: this.include,
    });
    return row ? toClient(row, this.extension) : null;
  }

  async findNamesByIds(ids: string[]): Promise<Record<string, string>> {
    if (ids.length === 0) return {};
    const rows = await this.prisma.client.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
  }

  async findByCode(
    organizationId: string,
    code: string,
  ): Promise<Client | null> {
    const row = await this.prisma.client.findFirst({
      where: { organizationId, code, deletedAt: null },
      include: this.include,
    });
    return row ? toClient(row, this.extension) : null;
  }

  async findByDocument(
    organizationId: string,
    document: string,
  ): Promise<Client | null> {
    const row = await this.prisma.client.findFirst({
      where: { organizationId, document, deletedAt: null },
      include: this.include,
    });
    return row ? toClient(row, this.extension) : null;
  }

  async findByDocumentNumber(
    organizationId: string,
    documentNumber: string,
  ): Promise<Client | null> {
    if (!documentNumber) return null;
    const row = await this.prisma.client.findFirst({
      where: { organizationId, documentNumber, deletedAt: null },
      include: this.include,
    });
    return row ? toClient(row, this.extension) : null;
  }

  async findByEmail(
    organizationId: string,
    email: string,
  ): Promise<Client | null> {
    const row = await this.prisma.client.findFirst({
      where: {
        organizationId,
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
      },
      include: this.include,
    });
    return row ? toClient(row, this.extension) : null;
  }

  async findPortalUserByEmail(
    clientId: string,
    email: string,
  ): Promise<ClientPortalUser | null> {
    const account = await this.prisma.clientPortalAccount.findFirst({
      where: {
        clientId,
        user: { email: { equals: email, mode: 'insensitive' } },
      },
      select: { user: { select: { id: true, email: true } } },
    });
    return account?.user ?? null;
  }

  async isUserEmailTaken(
    email: string,
    excludeUserId?: string,
  ): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
      select: { id: true },
    });
    return user !== null;
  }

  async update(
    id: string,
    dto: UpdateClient,
    options: ClientUpdateOptions = {},
  ): Promise<Client> {
    const { portalUserId } = options;
    const email = portalUserId ? dto.email : undefined;
    const exitWeighing = dto.requiresExitWeighing;
    if (!email && exitWeighing === undefined) {
      return this.updateClient(this.prisma, id, dto, options);
    }
    return this.prisma.$transaction(async (tx) => {
      const previous =
        exitWeighing === undefined
          ? null
          : await tx.client.findUnique({
              where: { id },
              select: { requiresExitWeighing: true },
            });
      const client = await this.updateClient(tx, id, dto, options);
      if (email && portalUserId) {
        await tx.user.update({
          where: { id: portalUserId },
          data: { email },
        });
      }
      if (
        exitWeighing !== undefined &&
        previous?.requiresExitWeighing !== exitWeighing
      ) {
        await tx.vehicle.updateMany({
          where: { clientId: id },
          data: { requiresExitWeighing: exitWeighing },
        });
      }
      return client;
    });
  }

  private async updateClient(
    db: Prisma.TransactionClient,
    id: string,
    dto: UpdateClient,
    options: ClientUpdateOptions,
  ): Promise<Client> {
    const documentNumber = resolveDocumentNumber(
      dto.document,
      dto.documentNumber,
    );
    const extensionData = await this.extension.update(db, id, dto);
    const row = await db.client.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        document: dto.document,
        ...(documentNumber !== undefined ? { documentNumber } : {}),
        isActive: dto.isActive,
        isBusinessAgent: dto.isBusinessAgent,
        legalRepresentative: dto.legalRepresentative,
        legalRepresentativeDocument: dto.legalRepresentativeDocument,
        legalRepresentativeDocumentPlace: dto.legalRepresentativeDocumentPlace,
        daysDelinquent: dto.daysDelinquent,
        address: dto.address,
        phone: dto.phone,
        contact: dto.contact,
        email: dto.email,
        billingEmail: dto.billingEmail,
        economicActivity: dto.economicActivity,
        admissionDate: dto.admissionDate,
        city: dto.city,
        deparment: dto.deparment,
        country: dto.country,
        idAssignedMember: dto.idAssignedMember,
        isCheckEnabled: dto.isCheckEnabled,
        tolerance: dto.tolerance,
        requiresExitWeighing: dto.requiresExitWeighing,
        creditStatus: dto.creditStatus,
        siesaVerified: options.siesaVerified,
        ...extensionData,
      },
      include: this.include,
    });
    return toClient(row, this.extension);
  }

  async recordCreditStudy(
    id: string,
    data: RecordCreditStudyData,
  ): Promise<Client> {
    const row = await this.prisma.client.update({
      where: { id },
      data: {
        creditStudyStatus: data.creditStudyStatus,
        creditLimit: data.creditLimit,
        creditStudyReason: data.creditStudyReason,
        creditStudyAt: data.creditStudyAt,
        creditStudyBy: data.creditStudyBy,
      },
      include: this.include,
    });
    return toClient(row, this.extension);
  }

  async setOverdueCarteraActions(
    id: string,
    data: SetOverdueCarteraActionsData,
  ): Promise<Client> {
    const row = await this.prisma.client.update({
      where: { id },
      data,
      include: this.include,
    });
    return toClient(row, this.extension);
  }

  async remove(id: string): Promise<Client> {
    const row = await this.prisma.client.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: this.include,
    });
    return toClient(row, this.extension);
  }
}
