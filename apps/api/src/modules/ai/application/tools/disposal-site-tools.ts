import { Injectable } from '@nestjs/common';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { DisposalSitesService } from '../../../parameters/disposal-sites/application/disposal-sites.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class DisposalSiteTools implements AiToolCollection {
  constructor(
    private readonly disposalSitesService: DisposalSitesService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_parques_disposicion',
      description:
        'Lista los parques o sitios de disposición final de la organización activa con su código, nombre, dirección, horario, capacidad, coordenadas y si están activos. Parámetro opcional: activosSolo (boolean).',
      parameters: {
        type: 'object',
        properties: {
          activosSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo parques activos',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { activosSolo?: boolean }, ctx) => {
        const sites = await this.disposalSitesService.findAll(
          ctx.organizationId,
        );
        return sites
          .filter((s) => !args.activosSolo || s.active)
          .map((s) => ({
            id: s.id,
            codigo: s.code,
            nombre: s.name,
            direccion: s.address,
            horario: s.schedule,
            capacidad: s.capacity,
            latitud: s.lat,
            longitud: s.lng,
            activo: s.active,
          }));
      },
    },
    {
      name: 'detalle_parque_disposicion',
      description:
        'Busca un parque de disposición por id, código o nombre y devuelve todos sus datos junto con los tipos de residuo que acepta. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del parque' },
          codigo: { type: 'string', description: 'Código del parque' },
          nombre: { type: 'string', description: 'Nombre del parque' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { id?: string; codigo?: string; nombre?: string },
        ctx,
      ): Promise<unknown> => {
        const sites = await this.disposalSitesService.findAll(
          ctx.organizationId,
        );
        const site = sites.find((s) =>
          args.id
            ? s.id === args.id
            : args.codigo
              ? s.code.toLowerCase() === args.codigo.toLowerCase()
              : args.nombre
                ? s.name.toLowerCase() === args.nombre.toLowerCase()
                : false,
        );
        if (!site) return null;
        const wasteTypes = await this.disposalSitesService.listWasteTypes(
          site.id,
          ctx.organizationId,
        );
        return {
          id: site.id,
          codigo: site.code,
          nombre: site.name,
          direccion: site.address,
          horario: site.schedule,
          capacidad: site.capacity,
          latitud: site.lat,
          longitud: site.lng,
          activo: site.active,
          tiposResiduo: wasteTypes,
        };
      },
    },
    {
      name: 'listar_tipos_residuo_parque',
      description:
        'Lista los tipos de residuo que acepta un parque de disposición concreto.',
      parameters: {
        type: 'object',
        properties: {
          parqueId: { type: 'string', description: 'Id del parque' },
        },
        required: ['parqueId'],
        additionalProperties: false,
      },
      execute: (args: { parqueId: string }, ctx) =>
        this.disposalSitesService.listWasteTypes(
          args.parqueId,
          ctx.organizationId,
        ),
    },
    {
      name: 'crear_parque_disposicion',
      description:
        'Crea un parque de disposición nuevo. Requiere el permiso disposalSite:create. El código debe ser único.',
      parameters: {
        type: 'object',
        properties: {
          codigo: { type: 'string', description: 'Código único del parque' },
          nombre: { type: 'string', description: 'Nombre del parque' },
          direccion: { type: 'string', description: 'Dirección, opcional' },
          horario: {
            type: 'string',
            description: 'Horario de atención, opcional',
          },
          capacidad: {
            type: 'number',
            description: 'Capacidad en toneladas, opcional',
          },
          latitud: { type: 'number', description: 'Latitud, opcional' },
          longitud: { type: 'number', description: 'Longitud, opcional' },
          activo: { type: 'boolean', description: 'Si el parque nace activo' },
        },
        required: ['codigo', 'nombre'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          codigo: string;
          nombre: string;
          direccion?: string;
          horario?: string;
          capacidad?: number;
          latitud?: number;
          longitud?: number;
          activo?: boolean;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          disposalSite: ['create'],
        });
        return this.disposalSitesService.create(ctx.organizationId, {
          code: args.codigo,
          name: args.nombre,
          address: args.direccion ?? null,
          schedule: args.horario ?? null,
          capacity: args.capacidad ?? null,
          lat: args.latitud ?? null,
          lng: args.longitud ?? null,
          active: args.activo ?? true,
        });
      },
    },
    {
      name: 'actualizar_parque_disposicion',
      description:
        'Actualiza los datos de un parque de disposición existente. Requiere el permiso disposalSite:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del parque a actualizar' },
          codigo: { type: 'string', description: 'Nuevo código' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          direccion: { type: 'string', description: 'Nueva dirección' },
          horario: { type: 'string', description: 'Nuevo horario' },
          capacidad: { type: 'number', description: 'Nueva capacidad' },
          latitud: { type: 'number', description: 'Nueva latitud' },
          longitud: { type: 'number', description: 'Nueva longitud' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          codigo?: string;
          nombre?: string;
          direccion?: string;
          horario?: string;
          capacidad?: number;
          latitud?: number;
          longitud?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          disposalSite: ['update'],
        });
        return this.disposalSitesService.update(args.id, ctx.organizationId, {
          ...(args.codigo !== undefined && { code: args.codigo }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.direccion !== undefined && { address: args.direccion }),
          ...(args.horario !== undefined && { schedule: args.horario }),
          ...(args.capacidad !== undefined && { capacity: args.capacidad }),
          ...(args.latitud !== undefined && { lat: args.latitud }),
          ...(args.longitud !== undefined && { lng: args.longitud }),
        });
      },
    },
    {
      name: 'eliminar_parque_disposicion',
      description:
        'Elimina un parque de disposición. Requiere el permiso disposalSite:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del parque a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          disposalSite: ['delete'],
        });
        return this.disposalSitesService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_parque_disposicion',
      description:
        'Activa o desactiva un parque de disposición. Requiere el permiso disposalSite:toggleActive. Si al desactivarlo quedan básculas activas asociadas, la respuesta incluye una advertencia que debes transmitir al usuario.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del parque' },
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
          disposalSite: ['toggleActive'],
        });
        return this.disposalSitesService.setActive(
          args.id,
          ctx.organizationId,
          args.activo,
        );
      },
    },
    {
      name: 'asignar_tipo_residuo_parque',
      description:
        'Asigna un tipo de residuo a un parque de disposición para que pueda recibirlo. Requiere el permiso disposalSite:assignWasteType. Usa listar_parametros para obtener los ids de tipos de residuo.',
      parameters: {
        type: 'object',
        properties: {
          parqueId: { type: 'string', description: 'Id del parque' },
          tipoResiduoId: {
            type: 'string',
            description: 'Id del parámetro de tipo de residuo',
          },
        },
        required: ['parqueId', 'tipoResiduoId'],
        additionalProperties: false,
      },
      execute: async (
        args: { parqueId: string; tipoResiduoId: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          disposalSite: ['assignWasteType'],
        });
        return this.disposalSitesService.assignWasteType(
          args.parqueId,
          ctx.organizationId,
          args.tipoResiduoId,
        );
      },
    },
    {
      name: 'desasignar_tipo_residuo_parque',
      description:
        'Quita un tipo de residuo de un parque de disposición. Requiere el permiso disposalSite:assignWasteType.',
      parameters: {
        type: 'object',
        properties: {
          parqueId: { type: 'string', description: 'Id del parque' },
          tipoResiduoId: {
            type: 'string',
            description: 'Id del parámetro de tipo de residuo',
          },
        },
        required: ['parqueId', 'tipoResiduoId'],
        additionalProperties: false,
      },
      execute: async (
        args: { parqueId: string; tipoResiduoId: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          disposalSite: ['assignWasteType'],
        });
        return this.disposalSitesService.unassignWasteType(
          args.parqueId,
          ctx.organizationId,
          args.tipoResiduoId,
        );
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
