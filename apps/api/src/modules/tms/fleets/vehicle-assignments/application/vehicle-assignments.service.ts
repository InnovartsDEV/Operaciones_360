import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AssignmentNotificationSummary,
  CreateVehicleAssignment,
  UpdateVehicleAssignment,
} from '@repo/shared';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../../drivers/domain/ports/driver.repository.port';
import type { Driver } from '../../drivers/domain/entities/driver.entity';
import {
  assertDriverFleetAllowed,
  assertVehicleFleetAllowed,
} from '../../../domain/fleet-owner';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../../../vehicles/domain/ports/vehicle.repository.port';
import type { Vehicle } from '../../../vehicles/domain/entities/vehicle.entity';
import {
  VEHICLE_ASSIGNMENT_REPOSITORY,
  type VehicleAssignmentRepositoryPort,
} from '../domain/ports/vehicle-assignment.repository.port';
import { AssignmentNotificationsService } from '../../../notifications/application/assignment-notifications.service';
import {
  crewRecipients,
  driverRecipient,
} from '../../../notifications/domain/recipients';

@Injectable()
export class VehicleAssignmentsService {
  constructor(
    @Inject(VEHICLE_ASSIGNMENT_REPOSITORY)
    private readonly assignmentRepository: VehicleAssignmentRepositoryPort,
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
    private readonly assignmentNotifications: AssignmentNotificationsService,
  ) {}

  private async assertDriverOwned(
    driverId: string,
    organizationId: string,
  ): Promise<Driver> {
    const driver = await this.driverRepository.findById(driverId);
    if (!driver || driver.organizationId !== organizationId) {
      throw new NotFoundException('Driver not found');
    }
    assertDriverFleetAllowed(driver, []);
    return driver;
  }

  private async assertVehicleOwned(
    vehicleId: string,
    organizationId: string,
  ): Promise<Vehicle> {
    const vehicle = await this.vehicleRepository.findById(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new NotFoundException('Vehicle not found');
    }
    assertVehicleFleetAllowed(vehicle, []);
    return vehicle;
  }

  private async notifyDriver(
    driver: Driver,
    vehicle: Vehicle,
    change: 'ASIGNACION' | 'DESASIGNACION',
  ): Promise<AssignmentNotificationSummary> {
    const { recipients: crewRecips, skipped } = crewRecipients(
      driver.crewMembers,
    );
    return this.assignmentNotifications.notify(
      [...driverRecipient(driver), ...crewRecips],
      skipped,
      {
        kind: 'VEHICULO',
        change,
        reference: null,
        vehiclePlate: vehicle.plate,
        previousVehiclePlate: null,
        driverName: driver.name,
        serviceDate: null,
        pickupTime: null,
        clientName: null,
        weekdays: null,
        crew: driver.crewMembers.map((c) => ({ name: c.name, role: c.role })),
        reason: null,
      },
    );
  }

  private async assertPairAvailable(
    driverId: string,
    vehicleId: string,
    excludeId?: string,
  ) {
    const existing = await this.assignmentRepository.findByDriverAndVehicle(
      driverId,
      vehicleId,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        'Ese conductor ya tiene asignado ese vehículo.',
      );
    }
  }

  async create(organizationId: string, dto: CreateVehicleAssignment) {
    const driver = await this.assertDriverOwned(dto.driverId, organizationId);
    const vehicle = await this.assertVehicleOwned(
      dto.vehicleId,
      organizationId,
    );
    await this.assertPairAvailable(dto.driverId, dto.vehicleId);
    const assignment = await this.assignmentRepository.create(
      organizationId,
      dto,
    );
    const notification = await this.notifyDriver(driver, vehicle, 'ASIGNACION');
    return { assignment, notification };
  }

  findAll(organizationId: string) {
    return this.assignmentRepository.findAll(organizationId);
  }

  findActiveByVehicleId(organizationId: string, vehicleId: string) {
    return this.assignmentRepository.findActiveByVehicleId(
      organizationId,
      vehicleId,
    );
  }

  private async findOwned(id: string, organizationId: string) {
    const assignment = await this.assignmentRepository.findById(id);

    if (!assignment || assignment.organizationId !== organizationId) {
      throw new NotFoundException('Vehicle assignment not found');
    }

    return assignment;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateVehicleAssignment,
  ) {
    const current = await this.findOwned(id, organizationId);
    if (dto.driverId) {
      await this.assertDriverOwned(dto.driverId, organizationId);
    }
    if (dto.vehicleId) {
      await this.assertVehicleOwned(dto.vehicleId, organizationId);
    }
    if (dto.driverId || dto.vehicleId) {
      await this.assertPairAvailable(
        dto.driverId ?? current.driverId,
        dto.vehicleId ?? current.vehicleId,
        id,
      );
    }
    return this.assignmentRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    const assignment = await this.findOwned(id, organizationId);
    const [driver, vehicle] = await Promise.all([
      this.driverRepository.findById(assignment.driverId),
      this.vehicleRepository.findById(assignment.vehicleId),
    ]);
    const removed = await this.assignmentRepository.remove(id);
    const notification =
      driver && vehicle
        ? await this.notifyDriver(driver, vehicle, 'DESASIGNACION')
        : { notified: 0, failed: 0, skipped: [], recipients: [] };
    return { assignment: removed, notification };
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    const assignment = await this.findOwned(id, organizationId);
    const [driver, vehicle] = await Promise.all([
      this.driverRepository.findById(assignment.driverId),
      this.vehicleRepository.findById(assignment.vehicleId),
    ]);
    const updated = await this.assignmentRepository.setActive(id, isActive);
    const notification =
      driver && vehicle
        ? await this.notifyDriver(
            driver,
            vehicle,
            isActive ? 'ASIGNACION' : 'DESASIGNACION',
          )
        : { notified: 0, failed: 0, skipped: [], recipients: [] };
    return { assignment: updated, notification };
  }
}
