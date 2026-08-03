import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { adminRole, memberRole } from '../../../lib/access-control';
import type { Role } from '../domain/entities/role.entity';
import {
  ROLE_REPOSITORY,
  type RoleRepositoryPort,
} from '../domain/ports/role.repository.port';

const STATIC_ROLES: Role[] = [
  {
    id: null,
    organizationId: null,
    name: 'admin',
    isCustom: false,
    active: true,
    permission: adminRole.statements as unknown as Record<string, string[]>,
  },
  {
    id: null,
    organizationId: null,
    name: 'member',
    isCustom: false,
    active: true,
    permission: memberRole.statements as unknown as Record<string, string[]>,
  },
];

@Injectable()
export class RolesService {
  constructor(
    @Inject(ROLE_REPOSITORY)
    private readonly roleRepository: RoleRepositoryPort,
  ) {}

  async findAll(organizationId: string): Promise<Role[]> {
    const customRoles = await this.roleRepository.findAll(organizationId);
    return [...STATIC_ROLES, ...customRoles];
  }

  async findOne(id: string, organizationId: string): Promise<Role> {
    const role = await this.roleRepository.findById(id);

    if (!role || role.organizationId !== organizationId) {
      throw new NotFoundException('Role not found');
    }

    return role;
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    const role = await this.findOne(id, organizationId);
    if (!role.isCustom) {
      throw new BadRequestException('Built-in roles cannot be deactivated');
    }
    return this.roleRepository.setActive(id, active);
  }
}
