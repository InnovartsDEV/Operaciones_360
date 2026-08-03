import { Injectable } from '@nestjs/common';
import {
  adminPermissions,
  customStatement,
  memberPermissions,
} from '@repo/shared';
import { adminRole, memberRole } from '../../../../lib/access-control';
import type { AiTool, AiToolContext } from '../../domain/models/chat.types';
import { MembersService } from '../../../members/application/members.service';
import { AreasService } from '../../../areas/application/areas.service';
import { RolesService } from '../../../roles/application/roles.service';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import { AuditLogService } from '../../../audit/application/audit-log.service';
import { PermissionGate } from './permission-gate';

// Tool registry for the AI assistant. Every handler is hard-scoped to
// ctx.organizationId (the session's active org) and only surfaces data the
// requesting member is allowed to read — gated reads reuse the same
// AuthService.checkMemberPermission path as the REST decorators.
//
// Tool names/descriptions are in Spanish and are part of the LLM prompt, so
// keep them descriptive about what each tool returns.
@Injectable()
export class CompanyTools {
  constructor(
    private readonly membersService: MembersService,
    private readonly areasService: AreasService,
    private readonly rolesService: RolesService,
    private readonly parametersService: ParametersService,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly auditLogService: AuditLogService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_miembros',
      description:
        'Lista los miembros de la organización activa. Devuelve nombre, email, rol y área de cada uno. Parámetro opcional: limite (número máximo de resultados).',
      parameters: {
        type: 'object',
        properties: {
          limite: {
            type: 'number',
            description: 'Máximo de miembros a devolver (default 50)',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { limite?: number }, ctx) => {
        const members = await this.membersService.findAll(ctx.organizationId);
        return members.slice(0, Math.max(1, args.limite ?? 50)).map((m) => ({
          id: m.id,
          nombre: m.user.name,
          email: m.user.email,
          rol: m.role,
          areaId: m.areaId,
        }));
      },
    },
    {
      name: 'detalle_miembro',
      description:
        'Busca un miembro específico de la organización por email o por id. Devuelve nombre, email, rol y área. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          email: { type: 'string', description: 'Email del miembro' },
          id: { type: 'string', description: 'Id del miembro' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { email?: string; id?: string },
        ctx,
      ): Promise<unknown> => {
        const members = await this.membersService.findAll(ctx.organizationId);
        const match = members.find((m) =>
          args.email
            ? m.user.email.toLowerCase() === args.email.toLowerCase()
            : args.id
              ? m.id === args.id
              : false,
        );
        if (!match) return null;
        return {
          id: match.id,
          nombre: match.user.name,
          email: match.user.email,
          rol: match.role,
          areaId: match.areaId,
        };
      },
    },
    {
      name: 'listar_areas',
      description:
        'Lista las áreas de la organización activa con su código, nombre, descripción, si están activas, su área padre y el número de subáreas. Parámetro opcional: activasSolo (boolean) para filtrar solo áreas activas.',
      parameters: {
        type: 'object',
        properties: {
          activasSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo áreas activas',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { activasSolo?: boolean }, ctx) => {
        const areas = await this.areasService.findAll(ctx.organizationId);
        const byId = new Map(areas.map((a) => [a.id, a]));
        return areas
          .filter((a) => !args.activasSolo || a.active)
          .map((a) => ({
            id: a.id,
            codigo: a.code,
            nombre: a.name,
            descripcion: a.description,
            activa: a.active,
            areaPadre: a.parentId ? (byId.get(a.parentId)?.name ?? null) : null,
            numeroSubareas: areas.filter((x) => x.parentId === a.id).length,
          }));
      },
    },
    {
      name: 'detalle_area',
      description:
        'Busca un área específica por id o por nombre. Devuelve sus datos y el número de miembros asignados. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del área' },
          nombre: { type: 'string', description: 'Nombre del área' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { id?: string; nombre?: string },
        ctx,
      ): Promise<unknown> => {
        const areas = await this.areasService.findAll(ctx.organizationId);
        const area = areas.find((a) =>
          args.id
            ? a.id === args.id
            : args.nombre
              ? a.name.toLowerCase() === args.nombre.toLowerCase()
              : false,
        );
        if (!area) return null;
        const members = await this.membersService.findAll(ctx.organizationId);
        return {
          id: area.id,
          codigo: area.code,
          nombre: area.name,
          descripcion: area.description,
          activa: area.active,
          areaPadre: area.parentId,
          numeroMiembros: members.filter((m) => m.areaId === area.id).length,
        };
      },
    },
    {
      name: 'listar_roles',
      description:
        'Lista los roles de la organización: los integrados (admin y member) y los roles personalizados, con sus permisos. Devuelve nombre, si es personalizado y el mapa de permisos.',
      parameters: null,
      execute: async (_args, ctx) => {
        const roles = await this.rolesService.findAll(ctx.organizationId);
        return roles.map((r) => ({
          nombre: r.name,
          esPersonalizado: r.isCustom,
          permisos: r.permission,
        }));
      },
    },
    {
      name: 'detalle_rol',
      description:
        'Busca un rol por nombre (admin, member o un rol personalizado) y devuelve sus permisos. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          nombre: { type: 'string', description: 'Nombre del rol' },
        },
        required: ['nombre'],
        additionalProperties: false,
      },
      execute: async (args: { nombre: string }, ctx): Promise<unknown> => {
        const roles = await this.rolesService.findAll(ctx.organizationId);
        const role = roles.find(
          (r) => r.name.toLowerCase() === args.nombre.toLowerCase(),
        );
        if (!role) return null;
        return {
          nombre: role.name,
          esPersonalizado: role.isCustom,
          permisos: role.permission,
        };
      },
    },
    {
      name: 'listar_permisos',
      description:
        'Devuelve el catálogo de permisos disponibles en la aplicación: por cada recurso (parameter, parameterType, area, auditLog) sus acciones, y qué acciones tienen los roles integrados admin y member.',
      parameters: null,
      execute: () =>
        Promise.resolve({
          catalogoPermisos: customStatement,
          permisosRolAdmin: adminPermissions,
          permisosRolMiembro: memberPermissions,
          permisosIntegrados: {
            admin: adminRole.statements,
            member: memberRole.statements,
          },
        }),
    },
    {
      name: 'listar_parametros',
      description:
        'Lista los parámetros de la organización activa con su código, nombre, descripción, si está activo, el id del tipo de parámetro y sus atributos. Parámetros opcionales: tipoId para filtrar por tipo, activosSolo para solo activos.',
      parameters: {
        type: 'object',
        properties: {
          tipoId: {
            type: 'string',
            description: 'Filtrar por tipo de parámetro',
          },
          activosSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo parámetros activos',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { tipoId?: string; activosSolo?: boolean },
        ctx,
      ) => {
        const parameters = await this.parametersService.findAll(
          ctx.organizationId,
          args.tipoId,
        );
        return parameters
          .filter((p) => !args.activosSolo || p.active)
          .map((p) => ({
            id: p.id,
            codigo: p.code,
            nombre: p.name,
            descripcion: p.description,
            activo: p.active,
            tipoId: p.parameterTypeId,
            atributos: p.attributes,
          }));
      },
    },
    {
      name: 'listar_tipos_parametro',
      description:
        'Lista los tipos de parámetro de la organización activa (incluidos los de sistema) con su código, nombre, descripción, si es de sistema y sus definiciones de atributos.',
      parameters: null,
      execute: async (_args, ctx) => {
        const types = await this.parameterTypesService.findAll(
          ctx.organizationId,
        );
        return types.map((t) => ({
          id: t.id,
          codigo: t.code,
          nombre: t.name,
          descripcion: t.description,
          esSistema: t.isSystem,
          atributos: t.attributeDefinitions.map((a) => ({
            nombre: a.name,
            etiqueta: a.label,
            tipo: a.type,
            requerido: a.required,
            opciones: a.options,
          })),
        }));
      },
    },
    {
      name: 'consultar_auditoria',
      description:
        'Consulta el registro de auditoría de la organización. Devuelve acciones, tipo de entidad, actor, metadatos y fecha. Requiere el permiso auditLog:read. Parámetros opcionales: entidad (tipo de entidad) y limite.',
      parameters: {
        type: 'object',
        properties: {
          entidad: {
            type: 'string',
            description: 'Filtrar por tipo de entidad (ej. Area, Member)',
          },
          limite: {
            type: 'number',
            description: 'Máximo de entradas a devolver (default 50)',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { entidad?: string; limite?: number }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          auditLog: ['read'],
        });
        const page = await this.auditLogService.findAll(
          ctx.organizationId,
          args.entidad,
          args.limite,
        );
        return {
          total: page.total,
          entradas: page.items.map((e) => ({
            accion: e.action,
            entidad: e.entityType,
            entidadId: e.entityId,
            actorUserId: e.actorUserId,
            fecha: e.createdAt,
            metadatos: e.metadata,
          })),
        };
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    ctx: AiToolContext,
  ): Promise<unknown> {
    const tool = this.tools.find((t) => t.name === name);
    if (!tool) {
      return { error: `Herramienta desconocida: ${name}` };
    }
    return tool.execute(args, ctx);
  }
}
