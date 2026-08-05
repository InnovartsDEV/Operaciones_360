import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateZone, UpdateZone } from '@repo/shared';
import {
  ZONE_REPOSITORY,
  type ZoneRepositoryPort,
} from '../domain/ports/zone.repository.port';
import type { Zone } from '../domain/entities/zone.entity';

@Injectable()
export class ZonesService {
  constructor(
    @Inject(ZONE_REPOSITORY)
    private readonly zoneRepository: ZoneRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateZone) {
    await this.assertUniqueCode(organizationId, dto.code);
    await this.assertValidParent(organizationId, null, dto.parentId);
    return this.zoneRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.zoneRepository.findByCode(organizationId, code);
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe una zona con el código "${code}".`,
      );
    }
  }

  findAll(organizationId: string) {
    return this.zoneRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const zone = await this.zoneRepository.findById(id);

    if (!zone || zone.organizationId !== organizationId) {
      throw new NotFoundException('Zone not found');
    }

    return zone;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateZone) {
    await this.findOwned(id, organizationId);
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    await this.assertValidParent(organizationId, id, dto.parentId);
    return this.zoneRepository.update(id, dto);
  }

  // The parent must exist, belong to the same org, and not create a cycle
  // (a zone can't be its own ancestor).
  private async assertValidParent(
    organizationId: string,
    zoneId: string | null,
    parentId: string | null | undefined,
  ) {
    if (!parentId) return;

    if (parentId === zoneId) {
      throw new BadRequestException('A zone cannot be its own parent');
    }

    const parent = await this.zoneRepository.findById(parentId);
    if (!parent || parent.organizationId !== organizationId) {
      throw new BadRequestException('Parent zone not found');
    }

    const zones = await this.zoneRepository.findAll(organizationId);
    const byId = new Map(zones.map((zone) => [zone.id, zone]));

    let current: Zone | undefined = parent;
    while (current) {
      if (current.id === zoneId) {
        throw new BadRequestException('Cyclic zone hierarchy not allowed');
      }
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.zoneRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.zoneRepository.update(id, { active });
  }
}
