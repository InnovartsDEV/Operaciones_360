import { Injectable } from '@nestjs/common';
import type {
  ScheduledService as PrismaScheduledService,
  ScheduledServiceResult as PrismaScheduledServiceResult,
  ScheduledServiceDischarge as PrismaScheduledServiceDischarge,
  ScheduledServiceCrewMember as PrismaScheduledServiceCrewMember,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  ScheduledService,
  ScheduledServicePriority,
  ScheduledServiceStatus,
} from '../../domain/entities/scheduled-service.entity';
import {
  AdHocScheduledServiceToUpsert,
  ScheduledServiceRepositoryPort,
  ScheduledServiceToUpsert,
} from '../../domain/ports/scheduled-service.repository.port';
import { ScheduledServiceNumberService } from '../../application/scheduled-service-number.service';

const CREW_INCLUDE = { crew: { orderBy: { createdAt: 'asc' as const } } };
const FULL_INCLUDE = {
  result: { include: { discharges: true } },
  ...CREW_INCLUDE,
} as const;

type PrismaScheduledServiceWithResult = PrismaScheduledService & {
  result:
    | (PrismaScheduledServiceResult & {
        discharges: PrismaScheduledServiceDischarge[];
      })
    | null;
  crew: PrismaScheduledServiceCrewMember[];
};

function toScheduledService(
  row: PrismaScheduledServiceWithResult,
): ScheduledService {
  if (!row.result) return { ...row, result: null };
  return {
    ...row,
    result: {
      ...row.result,
      discharges: row.result.discharges.map((discharge) => ({
        id: discharge.id,
        wasteTypeId: discharge.wasteTypeId,
        quantity: discharge.quantity.toNumber(),
      })),
    },
  };
}

function toScheduledServiceOrNull(
  row: PrismaScheduledServiceWithResult | null,
): ScheduledService | null {
  return row ? toScheduledService(row) : null;
}

function toCrewCreate(member: {
  name: string;
  documentNumber: string;
  role?: string | null;
  email?: string | null;
}) {
  return {
    name: member.name,
    documentNumber: member.documentNumber,
    role: member.role ?? null,
    email: member.email ?? null,
  };
}

@Injectable()
export class PrismaScheduledServiceRepository implements ScheduledServiceRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduledServiceNumberService: ScheduledServiceNumberService,
  ) {}

  async findByDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async findByVehicleAndDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, vehicleId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService> {
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: {
          fixedRouteStopId_serviceDate: {
            fixedRouteStopId: data.fixedRouteStopId,
            serviceDate: data.serviceDate,
          },
        },
        include: FULL_INCLUDE,
      });
      if (existing) return existing;

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: { ...data, sourceType: 'FIXED_ROUTE', serviceNumber },
        include: FULL_INCLUDE,
      });
    });
    return toScheduledService(row);
  }

  async deleteByStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<void> {
    await this.prisma.scheduledService.deleteMany({
      where: { fixedRouteStopId, serviceDate: date },
    });
  }

  async upsertAdHoc(
    data: AdHocScheduledServiceToUpsert,
  ): Promise<ScheduledService> {
    const { crew, ...rest } = data;
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: { externalRequestId: data.externalRequestId },
      });
      if (existing) {
        await tx.scheduledServiceCrewMember.deleteMany({
          where: { scheduledServiceId: existing.id },
        });
        return tx.scheduledService.update({
          where: { externalRequestId: data.externalRequestId },
          data: {
            vehicleId: rest.vehicleId,
            clientId: rest.clientId,
            serviceDate: rest.serviceDate,
            pickupTime: rest.pickupTime,
            durationMinutes: rest.durationMinutes,
            driverId: rest.driverId,
            driverName: rest.driverName,
            label: rest.label,
            estimatedLoad: rest.estimatedLoad,
            notificationEmail: rest.notificationEmail,
            priority: rest.priority,
            crew: { create: crew.map(toCrewCreate) },
          },
          include: FULL_INCLUDE,
        });
      }

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: {
          ...rest,
          sourceType: 'AD_HOC',
          serviceNumber,
          crew: { create: crew.map(toCrewCreate) },
        },
        include: FULL_INCLUDE,
      });
    });
    return toScheduledService(row);
  }

  async deleteByExternalRequestId(externalRequestId: string): Promise<void> {
    await this.prisma.scheduledService.deleteMany({
      where: { externalRequestId },
    });
  }

  async findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null> {
    const row = await this.prisma.scheduledService.findUnique({
      where: { externalRequestId },
      include: FULL_INCLUDE,
    });
    return toScheduledServiceOrNull(row);
  }

  async findById(id: string): Promise<ScheduledService | null> {
    const row = await this.prisma.scheduledService.findUnique({
      where: { id },
      include: FULL_INCLUDE,
    });
    return toScheduledServiceOrNull(row);
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.scheduledService.delete({ where: { id } });
  }

  async findAllByDateWithNotificationPending(
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        serviceDate: date,
        notificationEmail: { not: null },
        notificationSentAt: null,
      },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async markNotificationSent(id: string): Promise<void> {
    await this.prisma.scheduledService.update({
      where: { id },
      data: { notificationSentAt: new Date() },
    });
  }

  async updateStatus(
    id: string,
    status: ScheduledServiceStatus,
  ): Promise<ScheduledService> {
    const row = await this.prisma.scheduledService.update({
      where: { id },
      data: { status },
      include: FULL_INCLUDE,
    });
    return toScheduledService(row);
  }

  async updatePriority(
    id: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService> {
    const row = await this.prisma.scheduledService.update({
      where: { id },
      data: { priority },
      include: FULL_INCLUDE,
    });
    return toScheduledService(row);
  }

  async reassignVehicle(
    organizationId: string,
    fromVehicleId: string,
    toVehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const affected = await this.prisma.scheduledService.findMany({
      where: { organizationId, vehicleId: fromVehicleId, serviceDate: date },
      select: { id: true },
    });
    if (affected.length === 0) return [];

    const ids = affected.map((row) => row.id);
    await this.prisma.scheduledService.updateMany({
      where: { id: { in: ids } },
      data: { vehicleId: toVehicleId },
    });
    const rows = await this.prisma.scheduledService.findMany({
      where: { id: { in: ids } },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }
}
