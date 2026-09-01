import { Injectable } from '@nestjs/common';
import type {
  ScheduledService as PrismaScheduledService,
  ScheduledServiceResult as PrismaScheduledServiceResult,
  ScheduledServiceDischarge as PrismaScheduledServiceDischarge,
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

const RESULT_INCLUDE = { result: { include: { discharges: true } } } as const;

type PrismaScheduledServiceWithResult = PrismaScheduledService & {
  result:
    | (PrismaScheduledServiceResult & {
        discharges: PrismaScheduledServiceDischarge[];
      })
    | null;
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
      include: RESULT_INCLUDE,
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
      include: RESULT_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: {
          fixedRouteStopId_serviceDate: {
            fixedRouteStopId: data.fixedRouteStopId,
            serviceDate: data.serviceDate,
          },
        },
      });
      if (existing) return existing;

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: { ...data, sourceType: 'FIXED_ROUTE', serviceNumber },
      });
    });
  }

  async deleteByStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<void> {
    await this.prisma.scheduledService.deleteMany({
      where: { fixedRouteStopId, serviceDate: date },
    });
  }

  upsertAdHoc(data: AdHocScheduledServiceToUpsert): Promise<ScheduledService> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: { externalRequestId: data.externalRequestId },
      });
      if (existing) {
        return tx.scheduledService.update({
          where: { externalRequestId: data.externalRequestId },
          data: {
            vehicleId: data.vehicleId,
            clientId: data.clientId,
            serviceDate: data.serviceDate,
            pickupTime: data.pickupTime,
            durationMinutes: data.durationMinutes,
            driverName: data.driverName,
            label: data.label,
            estimatedLoad: data.estimatedLoad,
            notificationEmail: data.notificationEmail,
            priority: data.priority,
          },
        });
      }

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: { ...data, sourceType: 'AD_HOC', serviceNumber },
      });
    });
  }

  async deleteByExternalRequestId(externalRequestId: string): Promise<void> {
    await this.prisma.scheduledService.deleteMany({
      where: { externalRequestId },
    });
  }

  findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null> {
    return this.prisma.scheduledService.findUnique({
      where: { externalRequestId },
    });
  }

  findById(id: string): Promise<ScheduledService | null> {
    return this.prisma.scheduledService.findUnique({ where: { id } });
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.scheduledService.delete({ where: { id } });
  }

  findAllByDateWithNotificationPending(
    date: Date,
  ): Promise<ScheduledService[]> {
    return this.prisma.scheduledService.findMany({
      where: {
        serviceDate: date,
        notificationEmail: { not: null },
        notificationSentAt: null,
      },
    });
  }

  async markNotificationSent(id: string): Promise<void> {
    await this.prisma.scheduledService.update({
      where: { id },
      data: { notificationSentAt: new Date() },
    });
  }

  updateStatus(
    id: string,
    status: ScheduledServiceStatus,
  ): Promise<ScheduledService> {
    return this.prisma.scheduledService.update({
      where: { id },
      data: { status },
    });
  }

  updatePriority(
    id: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService> {
    return this.prisma.scheduledService.update({
      where: { id },
      data: { priority },
    });
  }
}
