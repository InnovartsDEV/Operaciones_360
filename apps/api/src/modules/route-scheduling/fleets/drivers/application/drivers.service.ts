import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateDriver, UpdateDriver } from '@repo/shared';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../domain/ports/driver.repository.port';

@Injectable()
export class DriversService {
  constructor(
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
  ) {}

  create(organizationId: string, dto: CreateDriver) {
    return this.driverRepository.create(organizationId, dto);
  }

  findAll(organizationId: string) {
    return this.driverRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const driver = await this.driverRepository.findById(id);

    if (!driver || driver.organizationId !== organizationId) {
      throw new NotFoundException('Driver not found');
    }

    return driver;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateDriver) {
    await this.findOwned(id, organizationId);
    return this.driverRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.driverRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.driverRepository.setActive(id, isActive);
  }
}
