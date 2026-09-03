import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { customStatement, resolveGrantedPermissions } from '@repo/shared';
import { PrismaService } from '../../prisma/prisma.service';
import {
  type BuiltInRoleName,
  getEffectiveRoles,
  isBuiltInRoleName,
} from '../../../lib/role-permissions';
import type { Role } from '../domain/entities/role.entity';
import {
  ROLE_REPOSITORY,
  type RoleRepositoryPort,
} from '../domain/ports/role.repository.port';
import {
  ROLE_OVERRIDE_REPOSITORY,
  type RoleOverrideRepositoryPort,
} from '../domain/ports/role-override.repository.port';

@Injectable()
export class RolesService {
  constructor(
    @Inject(ROLE_REPOSITORY)
    private readonly roleRepository: RoleRepositoryPort,
    @Inject(ROLE_OVERRIDE_REPOSITORY)
    private readonly roleOverrideRepository: RoleOverrideRepositoryPort,
    private readonly prisma: PrismaService,
  ) {}

  async findAll(organizationId: string): Promise<Role[]> {
    const customRoleRows = await this.prisma.organizationRole.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });
    const effectiveRoles = await getEffectiveRoles(
      this.prisma,
      organizationId,
      customRoleRows,
    );
    return effectiveRoles.map((role) =>
      isBuiltInRoleName(role.name)
        ? {
            id: null,
            organizationId: null,
            name: role.name,
            isCustom: false,
            active: true,
            permission: role.permission,
          }
        : {
            id:
              customRoleRows.find((row) => row.role === role.name)?.id ??
              null,
            organizationId,
            name: role.name,
            isCustom: true,
            active:
              customRoleRows.find((row) => row.role === role.name)?.active ??
              true,
            permission: role.permission,
          },
    );
  }

  async setBuiltInPermission(
    organizationId: string,
    role: BuiltInRoleName,
    permission: Record<string, string[]>,
    requesterUserId: string,
    requesterIsSuperAdmin: boolean,
  ): Promise<Role> {
    if (role === 'admin' && !requesterIsSuperAdmin) {
      throw new ForbiddenException(
        'Solo un superadministrador puede editar los permisos del rol Administrador.',
      );
    }
    if (role === 'member' && !requesterIsSuperAdmin) {
      const [roles, requesterMember] = await Promise.all([
        this.findAll(organizationId),
        this.prisma.member.findUnique({
          where: {
            organizationId_userId: { organizationId, userId: requesterUserId },
          },
        }),
      ]);
      const granted = resolveGrantedPermissions(roles, requesterMember?.role);
      if (!granted.has('ac:update')) {
        throw new ForbiddenException(
          'No tienes permiso para editar los permisos de este rol.',
        );
      }
    }

    const validResources = new Set(Object.keys(customStatement));
    const appPermission = Object.fromEntries(
      Object.entries(permission).filter(([resource]) =>
        validResources.has(resource),
      ),
    );

    await this.roleOverrideRepository.upsert(
      organizationId,
      role,
      appPermission,
    );

    return {
      id: null,
      organizationId: null,
      name: role,
      isCustom: false,
      active: true,
      permission,
    };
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
