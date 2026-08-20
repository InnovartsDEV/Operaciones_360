import { Injectable } from '@nestjs/common';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { TreatmentsService } from '../../../bioger-360/treatments/application/treatments.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class TreatmentTools implements AiToolCollection {
  constructor(
    private readonly treatmentsService: TreatmentsService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_tratamientos',
      description:
        'Lista los tratamientos de residuos de la organización activa con su código, nombre, descripción, si están activos y los tipos de residuo que cubren. Requiere el permiso treatment:read. Parámetros opcionales: incluirInactivos (boolean) y busqueda.',
      parameters: {
        type: 'object',
        properties: {
          incluirInactivos: {
            type: 'boolean',
            description: 'Si true, incluye también los tratamientos inactivos',
          },
          busqueda: {
            type: 'string',
            description: 'Texto a buscar en el código o nombre',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { incluirInactivos?: boolean; busqueda?: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { treatment: ['read'] });
        const treatments = await this.treatmentsService.findAll(
          ctx.organizationId,
          args.incluirInactivos ?? false,
          args.busqueda,
        );
        return treatments.map((t) => ({
          id: t.id,
          codigo: t.code,
          nombre: t.name,
          descripcion: t.description,
          activo: t.active,
          tiposResiduoIds: t.wasteTypeIds,
        }));
      },
    },
    {
      name: 'detalle_tratamiento',
      description:
        'Devuelve el detalle de un tratamiento por su id. Requiere el permiso treatment:read.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del tratamiento' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { treatment: ['read'] });
        const t = await this.treatmentsService.findById(
          args.id,
          ctx.organizationId,
        );
        return {
          id: t.id,
          codigo: t.code,
          nombre: t.name,
          descripcion: t.description,
          activo: t.active,
        };
      },
    },
    {
      name: 'crear_tratamiento',
      description:
        'Crea un tratamiento nuevo. Requiere el permiso treatment:create. El código debe ser único.',
      parameters: {
        type: 'object',
        properties: {
          codigo: {
            type: 'string',
            description: 'Código único del tratamiento',
          },
          nombre: { type: 'string', description: 'Nombre del tratamiento' },
          descripcion: { type: 'string', description: 'Descripción opcional' },
          activo: {
            type: 'boolean',
            description: 'Si el tratamiento nace activo',
          },
        },
        required: ['codigo', 'nombre'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          codigo: string;
          nombre: string;
          descripcion?: string;
          activo?: boolean;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['create'],
        });
        return this.treatmentsService.create(ctx.organizationId, {
          code: args.codigo,
          name: args.nombre,
          description: args.descripcion ?? null,
          active: args.activo ?? true,
        });
      },
    },
    {
      name: 'actualizar_tratamiento',
      description:
        'Actualiza un tratamiento existente. Requiere el permiso treatment:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Id del tratamiento a actualizar',
          },
          codigo: { type: 'string', description: 'Nuevo código' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          descripcion: { type: 'string', description: 'Nueva descripción' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          codigo?: string;
          nombre?: string;
          descripcion?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['update'],
        });
        return this.treatmentsService.update(args.id, ctx.organizationId, {
          ...(args.codigo !== undefined && { code: args.codigo }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.descripcion !== undefined && {
            description: args.descripcion,
          }),
        });
      },
    },
    {
      name: 'eliminar_tratamiento',
      description:
        'Elimina un tratamiento. Requiere el permiso treatment:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del tratamiento a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['delete'],
        });
        return this.treatmentsService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_tratamiento',
      description:
        'Activa o desactiva un tratamiento. Requiere el permiso treatment:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del tratamiento' },
          activo: {
            type: 'boolean',
            description: 'true para activar, false para desactivar',
          },
        },
        required: ['id', 'activo'],
        additionalProperties: false,
      },
      execute: async (args: { id: string; activo: boolean }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['toggleActive'],
        });
        return this.treatmentsService.setActive(
          args.id,
          ctx.organizationId,
          args.activo,
        );
      },
    },
    {
      name: 'asignar_tipo_residuo_tratamiento',
      description:
        'Asocia un tipo de residuo a un tratamiento. Requiere el permiso treatment:assignWasteType. Usa listar_parametros para obtener los ids de tipos de residuo.',
      parameters: {
        type: 'object',
        properties: {
          tratamientoId: { type: 'string', description: 'Id del tratamiento' },
          tipoResiduoId: {
            type: 'string',
            description: 'Id del parámetro de tipo de residuo',
          },
        },
        required: ['tratamientoId', 'tipoResiduoId'],
        additionalProperties: false,
      },
      execute: async (
        args: { tratamientoId: string; tipoResiduoId: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['assignWasteType'],
        });
        await this.treatmentsService.assignWasteType(
          args.tratamientoId,
          ctx.organizationId,
          args.tipoResiduoId,
        );
        return { asignado: true };
      },
    },
    {
      name: 'desasignar_tipo_residuo_tratamiento',
      description:
        'Quita la asociación entre un tipo de residuo y un tratamiento. Requiere el permiso treatment:assignWasteType.',
      parameters: {
        type: 'object',
        properties: {
          tratamientoId: { type: 'string', description: 'Id del tratamiento' },
          tipoResiduoId: {
            type: 'string',
            description: 'Id del parámetro de tipo de residuo',
          },
        },
        required: ['tratamientoId', 'tipoResiduoId'],
        additionalProperties: false,
      },
      execute: async (
        args: { tratamientoId: string; tipoResiduoId: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          treatment: ['assignWasteType'],
        });
        await this.treatmentsService.unassignWasteType(
          args.tratamientoId,
          ctx.organizationId,
          args.tipoResiduoId,
        );
        return { desasignado: true };
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
