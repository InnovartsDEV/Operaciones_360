import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateArea, UpdateArea } from '@repo/shared';
import {
  AREA_REPOSITORY,
  type AreaRepositoryPort,
} from '../domain/ports/area.repository.port';
import type { Area } from '../domain/entities/area.entity';

@Injectable()
export class AreasService {
  constructor(
    @Inject(AREA_REPOSITORY)
    private readonly areaRepository: AreaRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateArea) {
    await this.assertValidParent(organizationId, null, dto.parentId);
    return this.areaRepository.create(organizationId, dto);
  }

  findAll(organizationId: string) {
    return this.areaRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const area = await this.areaRepository.findById(id);

    if (!area || area.organizationId !== organizationId) {
      throw new NotFoundException('Area not found');
    }

    return area;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateArea) {
    await this.findOwned(id, organizationId);
    await this.assertValidParent(organizationId, id, dto.parentId);
    return this.areaRepository.update(id, dto);
  }

  // The parent must exist, belong to the same org, and not create a cycle
  // (an area can't be its own ancestor).
  private async assertValidParent(
    organizationId: string,
    areaId: string | null,
    parentId: string | null | undefined,
  ) {
    if (!parentId) return;

    if (parentId === areaId) {
      throw new BadRequestException('An area cannot be its own parent');
    }

    const parent = await this.areaRepository.findById(parentId);
    if (!parent || parent.organizationId !== organizationId) {
      throw new BadRequestException('Parent area not found');
    }

    const areas = await this.areaRepository.findAll(organizationId);
    const byId = new Map(areas.map((area) => [area.id, area]));

    let current: Area | undefined = parent;
    while (current) {
      if (current.id === areaId) {
        throw new BadRequestException('Cyclic area hierarchy not allowed');
      }
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.areaRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.areaRepository.update(id, { active });
  }
}
