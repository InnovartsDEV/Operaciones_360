import { Injectable } from '@nestjs/common';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { ScalesService } from '../../../parameters/scales/application/scales.service';
import { DisposalSitesService } from '../../../parameters/disposal-sites/application/disposal-sites.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class ScaleTools implements AiToolCollection {
  constructor(
    private readonly scalesService: ScalesService,
    private readonly disposalSitesService: DisposalSitesService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_basculas',
      description:
        'Lista las básculas de la organización activa con su código, nombre, capacidad máxima, el parque de disposición al que pertenecen y si están activas. Parámetros opcionales: activasSolo (boolean) y parqueId para filtrar por parque de disposición.',
      parameters: {
        type: 'object',
        properties: {
          activasSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo básculas activas',
          },
          parqueId: {
            type: 'string',
            description: 'Filtrar por id del parque de disposición',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { activasSolo?: boolean; parqueId?: string },
        ctx,
      ) => {
        const [scales, sites] = await Promise.all([
          this.scalesService.findAll(ctx.organizationId),
          this.disposalSitesService.findAll(ctx.organizationId),
        ]);
        const siteById = new Map(sites.map((s) => [s.id, s]));
        return scales
          .filter((s) => !args.activasSolo || s.active)
          .filter((s) => !args.parqueId || s.disposalSiteId === args.parqueId)
          .map((s) => ({
            id: s.id,
            codigo: s.code,
            nombre: s.name,
            capacidadMaxima: s.maxCapacity,
            parqueId: s.disposalSiteId,
            parqueNombre: siteById.get(s.disposalSiteId)?.name ?? null,
            activa: s.active,
          }));
      },
    },
    {
      name: 'detalle_bascula',
      description:
        'Busca una báscula por id, código o nombre y devuelve todos sus datos. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la báscula' },
          codigo: { type: 'string', description: 'Código de la báscula' },
          nombre: { type: 'string', description: 'Nombre de la báscula' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { id?: string; codigo?: string; nombre?: string },
        ctx,
      ): Promise<unknown> => {
        const scales = await this.scalesService.findAll(ctx.organizationId);
        const scale = scales.find((s) =>
          args.id
            ? s.id === args.id
            : args.codigo
              ? s.code.toLowerCase() === args.codigo.toLowerCase()
              : args.nombre
                ? s.name.toLowerCase() === args.nombre.toLowerCase()
                : false,
        );
        if (!scale) return null;
        const sites = await this.disposalSitesService.findAll(
          ctx.organizationId,
        );
        return {
          id: scale.id,
          codigo: scale.code,
          nombre: scale.name,
          capacidadMaxima: scale.maxCapacity,
          parqueId: scale.disposalSiteId,
          parqueNombre:
            sites.find((s) => s.id === scale.disposalSiteId)?.name ?? null,
          activa: scale.active,
        };
      },
    },
    {
      name: 'crear_bascula',
      description:
        'Crea una báscula nueva asociada a un parque de disposición. Requiere el permiso scale:create. El código debe ser único y el parque debe estar activo.',
      parameters: {
        type: 'object',
        properties: {
          codigo: { type: 'string', description: 'Código único de la báscula' },
          nombre: { type: 'string', description: 'Nombre de la báscula' },
          parqueId: {
            type: 'string',
            description: 'Id del parque de disposición al que pertenece',
          },
          capacidadMaxima: {
            type: 'number',
            description: 'Capacidad máxima en kilogramos, opcional',
          },
          activa: { type: 'boolean', description: 'Si la báscula nace activa' },
        },
        required: ['codigo', 'nombre', 'parqueId'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          codigo: string;
          nombre: string;
          parqueId: string;
          capacidadMaxima?: number;
          activa?: boolean;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { scale: ['create'] });
        return this.scalesService.create(ctx.organizationId, {
          code: args.codigo,
          name: args.nombre,
          disposalSiteId: args.parqueId,
          maxCapacity: args.capacidadMaxima ?? null,
          active: args.activa ?? true,
        });
      },
    },
    {
      name: 'actualizar_bascula',
      description:
        'Actualiza los datos de una báscula existente. Requiere el permiso scale:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la báscula a actualizar' },
          codigo: { type: 'string', description: 'Nuevo código' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          parqueId: {
            type: 'string',
            description: 'Nuevo parque de disposición',
          },
          capacidadMaxima: {
            type: 'number',
            description: 'Nueva capacidad máxima',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          codigo?: string;
          nombre?: string;
          parqueId?: string;
          capacidadMaxima?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { scale: ['update'] });
        return this.scalesService.update(args.id, ctx.organizationId, {
          ...(args.codigo !== undefined && { code: args.codigo }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.parqueId !== undefined && { disposalSiteId: args.parqueId }),
          ...(args.capacidadMaxima !== undefined && {
            maxCapacity: args.capacidadMaxima,
          }),
        });
      },
    },
    {
      name: 'eliminar_bascula',
      description:
        'Elimina una báscula de la organización activa. Requiere el permiso scale:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la báscula a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { scale: ['delete'] });
        return this.scalesService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_bascula',
      description:
        'Activa o desactiva una báscula. Requiere el permiso scale:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la báscula' },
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
          scale: ['toggleActive'],
        });
        return this.scalesService.setActive(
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
