import { Injectable, NotFoundException } from '@nestjs/common';
import {
  STANDARD_CATALOGS,
  WASTE_REQUEST_CATALOG_CODES,
  parseBranding,
  type OrganizationReadiness,
  type OrganizationReadinessItem,
  type StandardCatalogsResult,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { getOrganizationSettings } from '../../../../lib/organization-settings';
import { ensureStandardCatalogs } from '../../../../lib/standard-catalogs';

const filled = (value: string | null | undefined) => !!value?.trim();

@Injectable()
export class OrganizationReadinessService {
  constructor(private readonly prisma: PrismaService) {}

  async find(organizationId: string): Promise<OrganizationReadiness> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, logo: true, metadata: true },
    });
    if (!organization) {
      throw new NotFoundException('Organización no encontrada.');
    }
    const modules = await getEnabledModules(this.prisma, organizationId);
    const ordersOn = modules.has('ORDERS');
    const [
      catalogCounts,
      clients,
      items,
      vehicles,
      drivers,
      tariffs,
      scales,
      integrations,
    ] = await Promise.all([
      this.catalogCounts(organizationId),
      this.prisma.client.count({
        where: { organizationId, isActive: true, deletedAt: null },
      }),
      this.prisma.itemType.count({
        where: { organizationId, active: true, deletedAt: null },
      }),
      this.prisma.vehicle.count({
        where: { organizationId, isActive: true, deletedAt: null },
      }),
      this.prisma.driver.count({
        where: { organizationId, isActive: true, deletedAt: null },
      }),
      this.prisma.tariff.count({
        where: { organizationId, status: 'ACTIVA', deletedAt: null },
      }),
      this.prisma.scale.count({
        where: { organizationId, active: true, deletedAt: null },
      }),
      this.prisma.organizationIntegration.findMany({
        where: { organizationId, enabled: true },
        select: { provider: true },
      }),
    ]);
    const providers = new Set(integrations.map((row) => row.provider));
    const catalog = (code: string) => catalogCounts.get(code) ?? 0;
    const counted = (
      item: Omit<OrganizationReadinessItem, 'ready'>,
    ): OrganizationReadinessItem => ({ ...item, ready: (item.count ?? 0) > 0 });
    const ticketHeader = modules.has('WEIGHING')
      ? (await getOrganizationSettings(this.prisma, organizationId, 'TICKET'))
          .header
      : null;

    const entries: OrganizationReadinessItem[] = [
      counted({
        key: 'catalog.documentType',
        group: 'CATALOGS',
        label: 'Tipos de documento',
        description: 'Los piden el registro de clientes y las solicitudes.',
        required: true,
        count: catalog(WASTE_REQUEST_CATALOG_CODES.documentType),
      }),
      counted({
        key: 'catalog.vehicleType',
        group: 'CATALOGS',
        label: 'Tipos de vehículo',
        description: 'Clasifican la flota y las tarifas de transporte.',
        required: true,
        count: catalog(WASTE_REQUEST_CATALOG_CODES.vehicleType),
      }),
      counted({
        key: 'catalog.measurementUnit',
        group: 'CATALOGS',
        label: 'Unidades de medida',
        description:
          'Cantidades de productos, tarifas y registros del conductor.',
        required: true,
        count: catalog(WASTE_REQUEST_CATALOG_CODES.measurementUnit),
      }),
      ...(ordersOn
        ? [
            counted({
              key: 'catalog.pickupFrequency',
              group: 'CATALOGS',
              label: 'Frecuencias',
              description: 'Opcional: frecuencia del servicio en la solicitud.',
              required: false,
              count: catalog(WASTE_REQUEST_CATALOG_CODES.pickupFrequency),
            }),
          ]
        : []),
      counted({
        key: 'operation.clients',
        group: 'OPERATION',
        label: 'Clientes',
        description: 'Al menos un cliente activo.',
        required: true,
        count: clients,
      }),
      counted({
        key: 'operation.items',
        group: 'OPERATION',
        label: 'Productos',
        description: 'Lo que se transporta o se presta como servicio.',
        required: true,
        count: items,
      }),
      counted({
        key: 'operation.vehicles',
        group: 'OPERATION',
        label: 'Vehículos',
        description: 'Al menos un vehículo o equipo activo.',
        required: true,
        count: vehicles,
      }),
      counted({
        key: 'operation.drivers',
        group: 'OPERATION',
        label: 'Conductores',
        description: 'Al menos un conductor activo.',
        required: true,
        count: drivers,
      }),
      ...(ordersOn
        ? [
            counted({
              key: 'operation.tariffs',
              group: 'OPERATION',
              label: 'Tarifas',
              description: 'Las solicitudes se valoran con tarifas activas.',
              required: true,
              count: tariffs,
            }),
          ]
        : []),
      ...(modules.has('QUOTES')
        ? [
            {
              key: 'module.templateEngine',
              group: 'MODULES' as const,
              label: 'Motor de plantillas',
              description:
                'Cotización y contrato necesitan la integración configurada.',
              required: true,
              ready: providers.has('TEMPLATE_ENGINE'),
            },
          ]
        : []),
      ...(modules.has('CREDIT_CHECK')
        ? [
            {
              key: 'module.siesa',
              group: 'MODULES' as const,
              label: 'Siesa',
              description: 'Cartera consulta el estado de cuenta en Siesa.',
              required: true,
              ready: providers.has('SIESA'),
            },
          ]
        : []),
      ...(modules.has('WEIGHING')
        ? [
            counted({
              key: 'module.scales',
              group: 'MODULES',
              label: 'Básculas',
              description: 'Al menos una báscula activa.',
              required: true,
              count: scales,
            }),
            {
              key: 'module.ticketHeader',
              group: 'MODULES' as const,
              label: 'Encabezado del tiquete',
              description:
                'Razón social y NIT que imprime el tiquete de báscula.',
              required: true,
              ready:
                filled(ticketHeader?.legalName) && filled(ticketHeader?.taxId),
            },
          ]
        : []),
      {
        key: 'branding.logo',
        group: 'BRANDING',
        label: 'Logo',
        description: 'Recomendado: sale en correos y portales.',
        required: false,
        ready: filled(
          organization.logo ?? parseBranding(organization.metadata).logoUrl,
        ),
      },
    ];

    return {
      organizationId,
      ready: entries.every((item) => item.ready || !item.required),
      missingStandardCatalogs: STANDARD_CATALOGS.some(
        (standard) => catalog(standard.typeCode) === 0,
      ),
      items: entries,
    };
  }

  async loadStandardCatalogs(
    organizationId: string,
  ): Promise<StandardCatalogsResult> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!organization) {
      throw new NotFoundException('Organización no encontrada.');
    }
    return ensureStandardCatalogs(this.prisma, organizationId);
  }

  private async catalogCounts(
    organizationId: string,
  ): Promise<Map<string, number>> {
    const rows = await this.prisma.parameter.groupBy({
      by: ['parameterTypeId'],
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: {
          code: { in: STANDARD_CATALOGS.map((catalog) => catalog.typeCode) },
          organizationId: null,
        },
      },
      _count: { _all: true },
    });
    const types = await this.prisma.parameterType.findMany({
      where: { id: { in: rows.map((row) => row.parameterTypeId) } },
      select: { id: true, code: true },
    });
    const codeOf = new Map(types.map((type) => [type.id, type.code]));
    return new Map(
      rows.map((row) => [
        codeOf.get(row.parameterTypeId) ?? '',
        row._count._all,
      ]),
    );
  }
}
