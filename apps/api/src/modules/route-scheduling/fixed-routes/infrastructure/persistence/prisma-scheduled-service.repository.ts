import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { ScheduledService } from '../../domain/entities/scheduled-service.entity';
import {
  AdHocScheduledServiceToUpsert,
  ScheduledServiceRepositoryPort,
  ScheduledServiceToUpsert,
} from '../../domain/ports/scheduled-service.repository.port';

@Injectable()
export class PrismaScheduledServiceRepository implements ScheduledServiceRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  findByDate(organizationId: string, date: Date): Promise<ScheduledService[]> {
    return this.prisma.scheduledService.findMany({
      where: { organizationId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
    });
  }

  findByVehicleAndDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    return this.prisma.scheduledService.findMany({
      where: { organizationId, vehicleId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
    });
  }

  upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService> {
    return this.prisma.scheduledService.upsert({
      where: {
        fixedRouteStopId_serviceDate: {
          fixedRouteStopId: data.fixedRouteStopId,
          serviceDate: data.serviceDate,
        },
      },
      create: { ...data, sourceType: 'FIXED_ROUTE' },
      update: {},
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
    return this.prisma.scheduledService.upsert({
      where: { externalRequestId: data.externalRequestId },
      create: { ...data, sourceType: 'AD_HOC' },
      update: {
        vehicleId: data.vehicleId,
        clientId: data.clientId,
        serviceDate: data.serviceDate,
        pickupTime: data.pickupTime,
        durationMinutes: data.durationMinutes,
        driverName: data.driverName,
        label: data.label,
        estimatedLoad: data.estimatedLoad,
      },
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
}
