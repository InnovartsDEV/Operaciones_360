import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  GENERATOR_DOCUMENT_TAKEN_MESSAGE,
  GENERATOR_NOT_ALLOWED_MESSAGE,
  NIT_DOCUMENT_TYPE_CODE,
  WASTE_REQUEST_CATALOG_CODES,
  normalizeGeneratorDocument,
  type CreateGenerator,
  type Generator,
  type GeneratorRef,
  type UpdateGenerator,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { isUniqueViolation } from '../../../domain/unique-violation';

type GeneratorRow = {
  id: string;
  name: string;
  documentTypeId: string;
  documentNumber: string;
  active: boolean;
  documentType: { name: string } | null;
};

type DocumentType = { id: string; code: string; name: string };

type ClientIdentity = {
  name: string;
  documentTypeId: string;
  documentNumber: string;
} | null;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const generatorSelect = {
  id: true,
  name: true,
  documentTypeId: true,
  documentNumber: true,
  active: true,
  documentType: { select: { name: true } },
} satisfies Prisma.PartySelect;

function isOwn(row: GeneratorRow, identity: ClientIdentity): boolean {
  return (
    !!identity &&
    row.documentTypeId === identity.documentTypeId &&
    row.documentNumber === identity.documentNumber
  );
}

function toGenerator(row: GeneratorRow, identity: ClientIdentity): Generator {
  return {
    id: row.id,
    name: row.name,
    documentTypeId: row.documentTypeId,
    documentTypeName: row.documentType?.name ?? null,
    documentNumber: row.documentNumber,
    active: row.active,
    isClient: isOwn(row, identity),
  };
}

@Injectable()
export class ClientGeneratorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    organizationId: string,
    clientId: string,
    options: { includeInactive?: boolean } = {},
  ): Promise<Generator[]> {
    const identity = await this.clientIdentity(organizationId, clientId);
    await this.ensureLinked(organizationId, clientId, identity);
    const links = await this.prisma.clientParty.findMany({
      where: {
        clientId,
        generador: {
          organizationId,
          role: 'GENERATOR',
          ...(options.includeInactive ? {} : { active: true }),
        },
      },
      select: { generador: { select: generatorSelect } },
    });
    return links
      .map((link) => toGenerator(link.generador, identity))
      .sort(
        (a, b) =>
          Number(b.isClient) - Number(a.isClient) ||
          a.name.localeCompare(b.name, 'es'),
      );
  }

  async documentTypes(
    organizationId: string,
  ): Promise<{ id: string; code: string; name: string }[]> {
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.documentType },
      },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async ensureClientGenerator(
    organizationId: string,
    clientId: string,
  ): Promise<string | null> {
    const identity = await this.clientIdentity(organizationId, clientId);
    return this.ensureLinked(organizationId, clientId, identity);
  }

  async add(
    organizationId: string,
    clientId: string,
    dto: CreateGenerator,
  ): Promise<Generator> {
    const [identity, type] = await Promise.all([
      this.clientIdentity(organizationId, clientId),
      this.requireDocumentType(organizationId, dto.documentTypeId),
    ]);
    const documentNumber = normalizeGeneratorDocument(
      type.code,
      dto.documentNumber,
    );
    if (!documentNumber) {
      throw new BadRequestException(
        'Ingresa un número de identificación válido.',
      );
    }
    const generator = await this.findOrCreate(organizationId, {
      name: dto.name.trim(),
      documentTypeId: type.id,
      documentNumber,
    });
    await this.link(clientId, generator.id);
    return toGenerator(generator, identity);
  }

  async remove(
    organizationId: string,
    clientId: string,
    generatorId: string,
  ): Promise<void> {
    if (!UUID_PATTERN.test(generatorId)) {
      throw new NotFoundException('Generador no encontrado.');
    }
    const removed = await this.prisma.clientParty.deleteMany({
      where: {
        clientId,
        generadorId: generatorId,
        generador: { organizationId, role: 'GENERATOR' },
        client: { organizationId, deletedAt: null },
      },
    });
    if (removed.count === 0) {
      throw new NotFoundException('Generador no encontrado.');
    }
  }

  async update(
    organizationId: string,
    clientId: string,
    generatorId: string,
    dto: UpdateGenerator,
  ): Promise<Generator> {
    const [current, identity] = await Promise.all([
      this.requireLinked(organizationId, clientId, generatorId),
      this.clientIdentity(organizationId, clientId),
    ]);
    const data: Prisma.PartyUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.documentTypeId !== undefined || dto.documentNumber !== undefined) {
      const type = await this.requireDocumentType(
        organizationId,
        dto.documentTypeId ?? current.documentTypeId,
      );
      const documentNumber = normalizeGeneratorDocument(
        type.code,
        dto.documentNumber ?? current.documentNumber,
      );
      if (!documentNumber) {
        throw new BadRequestException(
          'Ingresa un número de identificación válido.',
        );
      }
      data.documentTypeId = type.id;
      data.documentNumber = documentNumber;
    }
    try {
      const row = await this.prisma.party.update({
        where: { id: generatorId },
        data,
        select: generatorSelect,
      });
      return toGenerator(row, identity);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(GENERATOR_DOCUMENT_TAKEN_MESSAGE);
      }
      throw error;
    }
  }

  async setActive(
    organizationId: string,
    clientId: string,
    generatorId: string,
    active: boolean,
  ): Promise<Generator> {
    const [, identity] = await Promise.all([
      this.requireLinked(organizationId, clientId, generatorId),
      this.clientIdentity(organizationId, clientId),
    ]);
    const row = await this.prisma.party.update({
      where: { id: generatorId },
      data: { active },
      select: generatorSelect,
    });
    return toGenerator(row, identity);
  }

  async assertAllowed(
    organizationId: string,
    clientId: string,
    generatorIds: readonly string[],
  ): Promise<Map<string, GeneratorRef>> {
    const ids = [...new Set(generatorIds)];
    if (ids.some((id) => !UUID_PATTERN.test(id))) {
      throw new BadRequestException(GENERATOR_NOT_ALLOWED_MESSAGE);
    }
    const links = await this.prisma.clientParty.findMany({
      where: {
        clientId,
        generadorId: { in: ids },
        generador: { organizationId, role: 'GENERATOR', active: true },
      },
      select: { generador: { select: generatorSelect } },
    });
    if (links.length !== ids.length) {
      throw new BadRequestException(GENERATOR_NOT_ALLOWED_MESSAGE);
    }
    return new Map(
      links.map(({ generador }) => [
        generador.id,
        {
          id: generador.id,
          name: generador.name,
          documentTypeId: generador.documentTypeId,
          documentTypeName: generador.documentType?.name ?? null,
          documentNumber: generador.documentNumber,
        },
      ]),
    );
  }

  async requestGeneratorIds(
    requestIds: readonly string[],
  ): Promise<Map<string, string[]>> {
    const ids = [...new Set(requestIds)].filter((id) => UUID_PATTERN.test(id));
    const result = new Map<string, string[]>();
    if (ids.length === 0) return result;
    const rows = await this.prisma.orderWasteGenerator.findMany({
      where: { wasteRequestId: { in: ids } },
      select: { wasteRequestId: true, generadorId: true },
    });
    for (const row of rows) {
      const current = result.get(row.wasteRequestId) ?? [];
      current.push(row.generadorId);
      result.set(row.wasteRequestId, current);
    }
    return result;
  }

  private async clientIdentity(
    organizationId: string,
    clientId: string,
  ): Promise<ClientIdentity> {
    if (!UUID_PATTERN.test(clientId)) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    const [client, nit] = await Promise.all([
      this.prisma.client.findFirst({
        where: { id: clientId, organizationId, deletedAt: null },
        select: { name: true, documentNumber: true, document: true },
      }),
      this.prisma.parameter.findFirst({
        where: {
          organizationId,
          code: NIT_DOCUMENT_TYPE_CODE,
          deletedAt: null,
          parameterType: { code: WASTE_REQUEST_CATALOG_CODES.documentType },
        },
        select: { id: true },
      }),
    ]);
    if (!client) throw new NotFoundException('Cliente no encontrado.');
    const raw = client.documentNumber ?? client.document;
    if (!nit || !raw?.trim()) return null;
    const documentNumber = normalizeGeneratorDocument(
      NIT_DOCUMENT_TYPE_CODE,
      raw,
    );
    if (!documentNumber) return null;
    return { name: client.name, documentTypeId: nit.id, documentNumber };
  }

  private async ensureLinked(
    organizationId: string,
    clientId: string,
    identity: ClientIdentity,
  ): Promise<string | null> {
    if (!identity) return null;
    const existing = await this.prisma.party.findUnique({
      where: {
        organizationId_role_documentTypeId_documentNumber: {
          organizationId,
          role: 'GENERATOR',
          documentTypeId: identity.documentTypeId,
          documentNumber: identity.documentNumber,
        },
      },
      select: {
        id: true,
        clientes: { where: { clientId }, select: { id: true } },
      },
    });
    if (existing && existing.clientes.length > 0) return existing.id;
    const generatorId =
      existing?.id ??
      (
        await this.findOrCreate(organizationId, {
          name: identity.name,
          documentTypeId: identity.documentTypeId,
          documentNumber: identity.documentNumber,
        })
      ).id;
    await this.link(clientId, generatorId);
    return generatorId;
  }

  private async findOrCreate(
    organizationId: string,
    data: { name: string; documentTypeId: string; documentNumber: string },
  ): Promise<GeneratorRow> {
    const where = {
      organizationId_role_documentTypeId_documentNumber: {
        organizationId,
        role: 'GENERATOR' as const,
        documentTypeId: data.documentTypeId,
        documentNumber: data.documentNumber,
      },
    };
    const existing = await this.prisma.party.findUnique({
      where,
      select: generatorSelect,
    });
    if (existing) return existing;
    try {
      return await this.prisma.party.create({
        data: { organizationId, ...data },
        select: generatorSelect,
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      return this.prisma.party.findUniqueOrThrow({
        where,
        select: generatorSelect,
      });
    }
  }

  private async link(clientId: string, generadorId: string) {
    await this.prisma.clientParty.upsert({
      where: { clientId_generadorId: { clientId, generadorId } },
      create: { clientId, generadorId },
      update: {},
    });
  }

  private async requireLinked(
    organizationId: string,
    clientId: string,
    generatorId: string,
  ): Promise<GeneratorRow> {
    if (!UUID_PATTERN.test(generatorId)) {
      throw new NotFoundException('Generador no encontrado.');
    }
    const link = await this.prisma.clientParty.findFirst({
      where: {
        clientId,
        generadorId: generatorId,
        generador: { organizationId, role: 'GENERATOR' },
        client: { organizationId, deletedAt: null },
      },
      select: { generador: { select: generatorSelect } },
    });
    if (!link) throw new NotFoundException('Generador no encontrado.');
    return link.generador;
  }

  private async requireDocumentType(
    organizationId: string,
    documentTypeId: string,
  ): Promise<DocumentType> {
    const type = UUID_PATTERN.test(documentTypeId)
      ? await this.prisma.parameter.findFirst({
          where: {
            id: documentTypeId,
            organizationId,
            deletedAt: null,
            parameterType: { code: WASTE_REQUEST_CATALOG_CODES.documentType },
          },
          select: { id: true, code: true, name: true },
        })
      : null;
    if (!type) {
      throw new BadRequestException('El tipo de documento no es válido.');
    }
    return type;
  }
}
