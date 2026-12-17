import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { resolveGrantedPermissions } from '@repo/shared';
import { ac } from '../../../../lib/access-control';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  type BuiltInRoleName,
  getEffectiveRoles,
  isBuiltInRoleName,
  toStoredOverride,
} from '../../../../lib/role-permissions';
import type { Role } from '../domain/entities/role.entity';
import {
  ROLE_REPOSITORY,
  type RoleRepositoryPort,
} from '../domain/ports/role.repository.port';
import {
  ROLE_OVERRIDE_REPOSITORY,
  type RoleOverrideRepositoryPort,
} from '../domain/ports/role-override.repository.port';

export type RoleActor = {
  readonly userId: string;
  readonly isSuperAdmin: boolean;
};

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
              customRoleRows.find((row) => row.role === role.name)?.id ?? null,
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

  async createCustomRole(
    organizationId: string,
    input: { role: string; permission: Record<string, string[]> },
    actor: RoleActor,
  ): Promise<Role> {
    const name = this.normalizeRoleName(input.role);
    const permission = this.normalizePermission(input.permission);
    await this.assertCanManageCustomRole(
      organizationId,
      actor,
      'create',
      permission,
    );
    if (isBuiltInRoleName(name)) {
      throw new ConflictException(
        `El nombre "${name}" está reservado para un rol del sistema.`,
      );
    }
    if (await this.roleRepository.findByName(organizationId, name)) {
      throw new ConflictException(`Ya existe un rol con el nombre "${name}".`);
    }
    return this.roleRepository.create(organizationId, { name, permission });
  }

  async updateCustomRole(
    id: string,
    organizationId: string,
    input: { roleName?: string; permission: Record<string, string[]> },
    actor: RoleActor,
  ): Promise<Role> {
    const existing = await this.findOne(id, organizationId);
    if (!existing.isCustom) {
      throw new BadRequestException(
        'Los roles del sistema se editan con el endpoint de roles integrados.',
      );
    }
    const permission = this.normalizePermission(input.permission);
    await this.assertCanManageCustomRole(
      organizationId,
      actor,
      'update',
      permission,
    );
    let name: string | undefined;
    if (input.roleName !== undefined) {
      name = this.normalizeRoleName(input.roleName);
      if (name !== existing.name) {
        if (isBuiltInRoleName(name)) {
          throw new ConflictException(
            `El nombre "${name}" está reservado para un rol del sistema.`,
          );
        }
        const duplicate = await this.roleRepository.findByName(
          organizationId,
          name,
        );
        if (duplicate && duplicate.id !== id) {
          throw new ConflictException(
            `Ya existe un rol con el nombre "${name}".`,
          );
        }
      }
    }
    return this.roleRepository.update(id, {
      ...(name ? { name } : {}),
      permission,
    });
  }

  private normalizeRoleName(raw: string): string {
    const name = raw.trim().toLowerCase();
    if (!name)
      throw new BadRequestException('El nombre del rol es obligatorio.');
    return name;
  }

  private normalizePermission(
    permission: Record<string, string[]>,
  ): Record<string, string[]> {
    const validResources = new Set(Object.keys(ac.statements));
    const result: Record<string, string[]> = {};
    for (const [resource, actions] of Object.entries(permission)) {
      if (!validResources.has(resource)) {
        throw new BadRequestException(
          `El permiso incluye un recurso inválido: ${resource}.`,
        );
      }
      const unique = [...new Set(actions)];
      if (unique.length > 0) result[resource] = unique;
    }
    return result;
  }

  private async assertCanManageCustomRole(
    organizationId: string,
    actor: RoleActor,
    action: 'create' | 'update',
    requested: Record<string, string[]>,
  ): Promise<void> {
    if (actor.isSuperAdmin) return;
    const member = await this.prisma.member.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: actor.userId,
        },
      },
    });
    if (!member) {
      throw new ForbiddenException('No perteneces a esta organización.');
    }
    const roles = await this.findAll(organizationId);
    const granted = resolveGrantedPermissions(roles, member.role);
    const acPermission = action === 'create' ? 'ac:create' : 'ac:update';
    if (!granted.has(acPermission)) {
      throw new ForbiddenException(
        action === 'create'
          ? 'No tienes permiso para crear roles.'
          : 'No tienes permiso para editar roles.',
      );
    }
    const missing = Object.entries(requested).flatMap(([resource, actions]) =>
      actions
        .map((permissionAction) => `${resource}:${permissionAction}`)
        .filter((key) => !granted.has(key)),
    );
    if (missing.length > 0) {
      throw new ForbiddenException(
        `No puedes asignar permisos que no tienes: ${missing.join(', ')}.`,
      );
    }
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
    if (role !== 'admin' && !requesterIsSuperAdmin) {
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

    const appPermission = toStoredOverride(permission);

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
