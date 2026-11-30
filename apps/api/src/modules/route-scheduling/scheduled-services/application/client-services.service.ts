import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ClientPortalServiceTab,
  CollectionEvidence,
  ScheduledServiceStatus,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { CollectionEvidenceService } from './collection-evidence.service';

const ACTIVE_STATUSES: ScheduledServiceStatus[] = [
  'PROGRAMADO',
  'CONFIRMADO',
  'EN_RUTA',
  'RECOLECTANDO',
  'PENDIENTE_INGRESO',
];
const DONE_STATUSES: ScheduledServiceStatus[] = ['EJECUTADO'];
const DONE_WINDOW_DAYS = 90;
const MAX_SERVICES = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ClientServiceAccount {
  organizationId: string;
  clientId: string;
}

export interface ClientServiceSummary {
  id: string;
  organizationId: string;
  clientId: string;
  serviceNumber: string | null;
  serviceDate: string;
  pickupTime: string | null;
  status: ScheduledServiceStatus;
  fixedRouteName: string | null;
  referenceWasteRequestId: string | null;
  declaredWastes: {
    wasteTypeName: string;
    quantity: number | null;
    measurementUnitId: string | null;
  }[];
  wasteTypeNames: string[];
  isClientDelivery: boolean;
  vehicleId: string;
  driverId: string | null;
}

export interface ClientServiceDetail extends ClientServiceSummary {
  confirmedAt: string | null;
  startedAt: string | null;
  arrivedAt: string | null;
  completedAt: string | null;
  collectionEvidence: CollectionEvidence | null;
}

const SERVICE_SELECT = {
  id: true,
  organizationId: true,
  clientId: true,
  serviceNumber: true,
  serviceDate: true,
  pickupTime: true,
  status: true,
  isClientDelivery: true,
  vehicleId: true,
  driverId: true,
  fixedRouteId: true,
  referenceWasteRequestId: true,
  confirmedAt: true,
  startedAt: true,
  arrivedAt: true,
  completedAt: true,
  wasteTypes: {
    select: {
      declaredQuantity: true,
      measurementUnitId: true,
      wasteType: { select: { name: true } },
    },
  },
  fixedRouteStop: {
    select: {
      wasteTypes: { select: { wasteType: { select: { name: true } } } },
    },
  },
} as const;

type ServiceRow = {
  id: string;
  organizationId: string;
  clientId: string | null;
  serviceNumber: string | null;
  serviceDate: Date;
  pickupTime: string | null;
  status: ScheduledServiceStatus;
  isClientDelivery: boolean;
  vehicleId: string;
  driverId: string | null;
  fixedRouteId: string | null;
  referenceWasteRequestId: string | null;
  confirmedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  wasteTypes: {
    declaredQuantity: { toString(): string } | null;
    measurementUnitId: string | null;
    wasteType: { name: string };
  }[];
  fixedRouteStop: { wasteTypes: { wasteType: { name: string } }[] } | null;
};

@Injectable()
export class ClientServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly collectionEvidence: CollectionEvidenceService,
  ) {}

  async listForClient(
    accounts: ClientServiceAccount[],
    tab: ClientPortalServiceTab,
  ): Promise<ClientServiceSummary[]> {
    if (accounts.length === 0) return [];
    const done = tab === 'realizados';
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        OR: accounts.map((account) => ({
          organizationId: account.organizationId,
          clientId: account.clientId,
        })),
        status: { in: done ? DONE_STATUSES : ACTIVE_STATUSES },
        ...(done
          ? {
              serviceDate: {
                gte: new Date(Date.now() - DONE_WINDOW_DAYS * DAY_MS),
              },
            }
          : {}),
      },
      orderBy: [
        { serviceDate: done ? 'desc' : 'asc' },
        { pickupTime: done ? 'desc' : 'asc' },
      ],
      take: MAX_SERVICES,
      select: SERVICE_SELECT,
    });
    return this.toSummaries(rows);
  }

  async findForClient(
    accounts: ClientServiceAccount[],
    serviceId: string,
  ): Promise<ClientServiceDetail> {
    const row = await this.findOwnedRow(accounts, serviceId);
    const [summary] = await this.toSummaries([row]);
    const [evidence] = await this.collectionEvidence.findForServices(
      row.organizationId,
      [row.id],
    );
    return {
      ...summary,
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      startedAt: row.startedAt?.toISOString() ?? null,
      arrivedAt: row.arrivedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
      collectionEvidence: evidence?.collection ?? null,
    };
  }

  async getClientPhoto(
    accounts: ClientServiceAccount[],
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const row = await this.findOwnedRow(accounts, serviceId);
    return this.collectionEvidence.getPhoto(
      row.organizationId,
      row.id,
      photoId,
    );
  }

  private async findOwnedRow(
    accounts: ClientServiceAccount[],
    serviceId: string,
  ): Promise<ServiceRow> {
    if (accounts.length === 0) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    const row = await this.prisma.scheduledService.findFirst({
      where: {
        id: serviceId,
        status: { not: 'CANCELADO' },
        OR: accounts.map((account) => ({
          organizationId: account.organizationId,
          clientId: account.clientId,
        })),
      },
      select: SERVICE_SELECT,
    });
    if (!row) throw new NotFoundException('Servicio no encontrado.');
    return row;
  }

  private async toSummaries(
    rows: ServiceRow[],
  ): Promise<ClientServiceSummary[]> {
    const routeIds = [
      ...new Set(
        rows
          .map((row) => row.fixedRouteId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const routes =
      routeIds.length > 0
        ? await this.prisma.routeTemplate.findMany({
            where: { id: { in: routeIds } },
            select: { id: true, name: true },
          })
        : [];
    const routeNames = new Map(routes.map((route) => [route.id, route.name]));
    return rows.map((row) => {
      const ownWasteTypes = row.wasteTypes.map((item) => item.wasteType.name);
      const stopWasteTypes =
        row.fixedRouteStop?.wasteTypes.map((item) => item.wasteType.name) ?? [];
      return {
        id: row.id,
        organizationId: row.organizationId,
        clientId: row.clientId ?? '',
        serviceNumber: row.serviceNumber,
        serviceDate: row.serviceDate.toISOString().slice(0, 10),
        pickupTime: row.pickupTime,
        status: row.status,
        isClientDelivery: row.isClientDelivery,
        vehicleId: row.vehicleId,
        driverId: row.driverId,
        fixedRouteName: row.fixedRouteId
          ? (routeNames.get(row.fixedRouteId) ?? 'Ruta fija')
          : null,
        referenceWasteRequestId: row.referenceWasteRequestId,
        declaredWastes: row.wasteTypes.map((item) => ({
          wasteTypeName: item.wasteType.name,
          quantity:
            item.declaredQuantity === null
              ? null
              : Number(item.declaredQuantity),
          measurementUnitId: item.measurementUnitId,
        })),
        wasteTypeNames: [
          ...new Set(ownWasteTypes.length > 0 ? ownWasteTypes : stopWasteTypes),
        ],
      };
    });
  }
}
