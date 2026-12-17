import { Injectable } from '@nestjs/common';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { ZonesService } from '../../../zones/application/zones.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class ZoneTools implements AiToolCollection {
  constructor(
    private readonly zonesService: ZonesService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_zonas',
      description:
        'Lista las zonas geográficas de la organización activa con su nombre, zona padre y si están activas. Parámetro opcional: activasSolo (boolean).',
      parameters: {
        type: 'object',
        properties: {
          activasSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo zonas activas',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { activasSolo?: boolean }, ctx) => {
        const zones = await this.zonesService.findAll(ctx.organizationId);
        const byId = new Map(zones.map((z) => [z.id, z]));
        return zones
          .filter((z) => !args.activasSolo || z.active)
          .map((z) => ({
            id: z.id,
            nombre: z.name,
            activa: z.active,
            zonaPadre: z.parentId ? (byId.get(z.parentId)?.name ?? null) : null,
            numeroSubzonas: zones.filter((x) => x.parentId === z.id).length,
          }));
      },
    },
    {
      name: 'detalle_zona',
      description:
        'Busca una zona por id o por nombre y devuelve todos sus datos. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la zona' },
          nombre: { type: 'string', description: 'Nombre de la zona' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { id?: string; nombre?: string },
        ctx,
      ): Promise<unknown> => {
        const zones = await this.zonesService.findAll(ctx.organizationId);
        const zone = zones.find((z) =>
          args.id
            ? z.id === args.id
            : args.nombre
              ? z.name.toLowerCase() === args.nombre.toLowerCase()
              : false,
        );
        if (!zone) return null;
        return {
          id: zone.id,
          nombre: zone.name,
          zonaPadreId: zone.parentId,
          activa: zone.active,
          numeroSubzonas: zones.filter((x) => x.parentId === zone.id).length,
        };
      },
    },
    {
      name: 'crear_zona',
      description:
        'Crea una zona nueva en la organización activa. Requiere el permiso zone:create.',
      parameters: {
        type: 'object',
        properties: {
          nombre: { type: 'string', description: 'Nombre de la zona' },
          zonaPadreId: {
            type: 'string',
            description: 'Id de la zona padre, si es una subzona',
          },
          activa: { type: 'boolean', description: 'Si la zona nace activa' },
        },
        required: ['nombre'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          nombre: string;
          zonaPadreId?: string;
          activa?: boolean;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { zone: ['create'] });
        return this.zonesService.create(ctx.organizationId, {
          name: args.nombre,
          parentId: args.zonaPadreId ?? null,
          active: args.activa ?? true,
        });
      },
    },
    {
      name: 'actualizar_zona',
      description:
        'Actualiza los datos de una zona existente. Requiere el permiso zone:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la zona a actualizar' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          zonaPadreId: { type: 'string', description: 'Nueva zona padre' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          nombre?: string;
          zonaPadreId?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { zone: ['update'] });
        return this.zonesService.update(args.id, ctx.organizationId, {
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.zonaPadreId !== undefined && { parentId: args.zonaPadreId }),
        });
      },
    },
    {
      name: 'eliminar_zona',
      description:
        'Elimina una zona de la organización activa. Requiere el permiso zone:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la zona a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { zone: ['delete'] });
        return this.zonesService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_zona',
      description:
        'Activa o desactiva una zona. Requiere el permiso zone:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la zona' },
          activa: {
            type: 'boolean',
            description: 'true para activar, false para desactivar',
          },
        },
        required: ['id', 'activa'],
        additionalProperties: false,
      },
      execute: async (args: { id: string; activa: boolean }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          zone: ['toggleActive'],
        });
        return this.zonesService.setActive(
          args.id,
          ctx.organizationId,
          args.activa,
        );
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
