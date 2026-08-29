import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import { addMinutesToTime } from '../../domain/time-window';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';

export type ScheduleAdHocInput = {
  organizationId: string;
  externalRequestId: string;
  vehicleId: string;
  clientId: string | null;
  serviceDate: string;
  pickupTime: string;
  durationMinutes: number;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number;
  notificationEmail?: string | null;
};

@Injectable()
export class ScheduledServicesService {
  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly vehicleAvailabilityService: VehicleAvailabilityService,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
  ) {}

  async scheduleAdHoc(input: ScheduleAdHocInput): Promise<ScheduledService> {
    try {
      await this.vehiclesService.findOne(input.vehicleId, input.organizationId);
    } catch {
      throw new BadRequestException(
        'Vehículo no válido para esta organización.',
      );
    }

    const conflict = await this.vehicleAvailabilityService.findTimeConflict(
      input.organizationId,
      input.vehicleId,
      input.serviceDate,
      input.pickupTime,
      input.durationMinutes,
      input.externalRequestId,
    );
    if (conflict) {
      throw new ConflictException(
        `El vehículo ya tiene la recolección ${conflict.label} programada de ${conflict.pickupTime} a ${addMinutesToTime(conflict.pickupTime, conflict.durationMinutes)}. Elige otra hora o vehículo.`,
      );
    }

    return this.scheduledServiceRepository.upsertAdHoc({
      organizationId: input.organizationId,
      vehicleId: input.vehicleId,
      clientId: input.clientId,
      serviceDate: new Date(input.serviceDate),
      pickupTime: input.pickupTime,
      durationMinutes: input.durationMinutes,
      driverName: input.driverName,
      label: input.label,
      estimatedLoad: input.estimatedLoad,
      notificationEmail: input.notificationEmail ?? null,
      externalRequestId: input.externalRequestId,
    });
  }

  async cancelAdHoc(id: string, organizationId: string): Promise<void> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    if (service.sourceType !== 'AD_HOC') {
      throw new BadRequestException(
        'Solo se pueden cancelar servicios puntuales (AD_HOC).',
      );
    }
    await this.scheduledServiceRepository.deleteById(id);
  }

  findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null> {
    return this.scheduledServiceRepository.findByExternalRequestId(
      externalRequestId,
    );
  }

  async updateStatus(
    id: string,
    organizationId: string,
    status: 'PROGRAMADO' | 'EJECUTADO' | 'CANCELADO',
  ): Promise<ScheduledService> {
    const service = await this.scheduledServiceRepository.findById(id);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    return this.scheduledServiceRepository.updateStatus(id, status);
  }
}
