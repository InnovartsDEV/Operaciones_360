import { Injectable } from '@nestjs/common';
import { WEEKDAY_CODES, type WeekdayCode } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { FixedRoutesService } from '../../../../route-scheduling/fixed-routes/application/fixed-routes.service';
import { RouteScheduleService } from '../../../../route-scheduling/fixed-routes/application/route-schedule.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class FixedRouteTools implements AiToolCollection {
  constructor(
    private readonly fixedRoutesService: FixedRoutesService,
    private readonly routeScheduleService: RouteScheduleService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_rutas_fijas',
      description:
        'Lista las rutas fijas de recolección de la organización activa con su vehículo, parque de disposición, días de la semana, número de paradas y si están activas. Parámetros opcionales: vehiculoId y diaSemana (Lun, Mar, Mié, Jue, Vie, Sáb o Dom).',
      parameters: {
        type: 'object',
        properties: {
          vehiculoId: {
            type: 'string',
            description: 'Filtrar por id de vehículo',
          },
          diaSemana: {
            type: 'string',
            enum: [...WEEKDAY_CODES],
            description: 'Filtrar por día de la semana',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { vehiculoId?: string; diaSemana?: string },
        ctx,
      ) => {
        const routes = await this.fixedRoutesService.findAll(
          ctx.organizationId,
          { vehicleId: args.vehiculoId, weekday: args.diaSemana },
        );
        return routes.map((r) => ({
          id: r.id,
          nombre: r.name,
          vehiculoId: r.vehicleId,
          parqueId: r.disposalSiteId,
          diasSemana: r.weekdays,
          numeroParadas: r.stops.length,
          activa: r.isActive,
        }));
      },
    },
    {
      name: 'detalle_ruta_fija',
      description:
        'Devuelve el detalle de una ruta fija por su id, incluidas todas sus paradas en orden de recorrido con el cliente de cada una.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la ruta fija' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        const route = await this.fixedRoutesService.findOne(
          args.id,
          ctx.organizationId,
        );
        return {
          id: route.id,
          nombre: route.name,
          vehiculoId: route.vehicleId,
          parqueId: route.disposalSiteId,
          diasSemana: route.weekdays,
          activa: route.isActive,
          paradas: route.stops.map((s, index) => ({
            id: s.id,
            clienteId: s.clientId,
            orden: index + 1,
            tiposResiduo: s.wasteTypes.map((wasteType) => wasteType.name),
          })),
        };
      },
    },
    {
      name: 'crear_ruta_fija',
      description:
        'Crea una ruta fija de recolección. Requiere el permiso fixedRoute:create. Necesita un vehículo, al menos un día de la semana y al menos una parada con su cliente. Usa listar_vehiculos y listar_clientes para obtener los ids.',
      parameters: {
        type: 'object',
        properties: {
          vehiculoId: {
            type: 'string',
            description: 'Id del vehículo que cubre la ruta',
          },
          conductorId: {
            type: 'string',
            description: 'Id del conductor asignado a la ruta',
          },
          nombre: {
            type: 'string',
            description: 'Nombre de la ruta, opcional',
          },
          parqueId: {
            type: 'string',
            description: 'Id del parque de disposición de destino, opcional',
          },
          diasSemana: {
            type: 'array',
            items: { type: 'string', enum: [...WEEKDAY_CODES] },
            description: 'Días en que opera la ruta',
          },
          paradas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                clienteId: { type: 'string', description: 'Id del cliente' },
                latitud: { type: 'number' },
                longitud: { type: 'number' },
                tiposResiduoIds: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'Ids de los tipos de residuo de la parada. Si se omite, se usan los tipos de residuo de las tarifas de residuo vigentes del cliente; si el cliente no tiene ninguna es obligatorio.',
                },
              },
              required: ['clienteId'],
              additionalProperties: false,
            },
            description: 'Paradas de la ruta, en orden de recorrido',
          },
        },
        required: ['vehiculoId', 'conductorId', 'diasSemana', 'paradas'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          vehiculoId: string;
          conductorId: string;
          nombre?: string;
          parqueId?: string;
          diasSemana: WeekdayCode[];
          paradas: {
            clienteId: string;
            latitud?: number;
            longitud?: number;
            tiposResiduoIds?: string[];
          }[];
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          fixedRoute: ['create'],
        });
        const stops = await Promise.all(
          args.paradas.map(async (p) => ({
            clientId: p.clienteId,
            lat: p.latitud ?? null,
            lng: p.longitud ?? null,
            address: null,
            wasteTypeIds:
              p.tiposResiduoIds ??
              (await this.fixedRoutesService.findTariffWasteTypeIds(
                ctx.organizationId,
                p.clienteId,
              )),
          })),
        );
        return this.fixedRoutesService.create(ctx.organizationId, {
          vehicleId: args.vehiculoId,
          driverId: args.conductorId,
          name: args.nombre ?? null,
          disposalSiteId: args.parqueId ?? null,
          weekdays: args.diasSemana,
          stops,
          crew: [],
        });
      },
    },
    {
      name: 'actualizar_ruta_fija',
      description:
        'Actualiza una ruta fija existente. Requiere el permiso fixedRoute:update. Solo se modifican los campos enviados; si envías paradas, reemplazan por completo las anteriores.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la ruta a actualizar' },
          vehiculoId: { type: 'string', description: 'Nuevo vehículo' },
          conductorId: { type: 'string', description: 'Nuevo conductor' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          parqueId: {
            type: 'string',
            description: 'Nuevo parque de disposición',
          },
          diasSemana: {
            type: 'array',
            items: { type: 'string', enum: [...WEEKDAY_CODES] },
            description: 'Nuevos días de operación',
          },
          paradas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                clienteId: { type: 'string' },
                latitud: { type: 'number' },
                longitud: { type: 'number' },
                tiposResiduoIds: {
                  type: 'array',
                  items: { type: 'string' },
                  description:
                    'Ids de los tipos de residuo de la parada. Si se omite, se conservan los que ya tenía la parada o, si es nueva, los de las tarifas de residuo vigentes del cliente.',
                },
              },
              required: ['clienteId'],
              additionalProperties: false,
            },
            description:
              'Nuevas paradas: reemplazan todas las existentes en la ruta',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          vehiculoId?: string;
          conductorId?: string;
          nombre?: string;
          parqueId?: string;
          diasSemana?: WeekdayCode[];
          paradas?: {
            clienteId: string;
            latitud?: number;
            longitud?: number;
            tiposResiduoIds?: string[];
          }[];
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          fixedRoute: ['update'],
        });
        const currentByClientId = new Map<
          string,
          { address: string | null; wasteTypeIds: string[] }
        >();
        if (args.paradas !== undefined) {
          const current = await this.fixedRoutesService.findOne(
            args.id,
            ctx.organizationId,
          );
          for (const stop of current.stops) {
            currentByClientId.set(stop.clientId, {
              address: stop.address,
              wasteTypeIds: stop.wasteTypes.map((wasteType) => wasteType.id),
            });
          }
        }
        const stops =
          args.paradas === undefined
            ? undefined
            : await Promise.all(
                args.paradas.map(async (p) => {
                  const current = currentByClientId.get(p.clienteId);
                  const kept = current?.wasteTypeIds ?? [];
                  return {
                    clientId: p.clienteId,
                    lat: p.latitud ?? null,
                    lng: p.longitud ?? null,
                    address: current?.address ?? null,
                    wasteTypeIds:
                      p.tiposResiduoIds ??
                      (kept.length > 0
                        ? kept
                        : await this.fixedRoutesService.findTariffWasteTypeIds(
                            ctx.organizationId,
                            p.clienteId,
                          )),
                  };
                }),
              );
        return this.fixedRoutesService.update(args.id, ctx.organizationId, {
          ...(args.vehiculoId !== undefined && { vehicleId: args.vehiculoId }),
          ...(args.conductorId !== undefined && { driverId: args.conductorId }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.parqueId !== undefined && { disposalSiteId: args.parqueId }),
          ...(args.diasSemana !== undefined && { weekdays: args.diasSemana }),
          ...(stops !== undefined && { stops }),
        });
      },
    },
    {
      name: 'eliminar_ruta_fija',
      description:
        'Elimina una ruta fija. Requiere el permiso fixedRoute:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la ruta a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          fixedRoute: ['delete'],
        });
        return this.fixedRoutesService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_ruta_fija',
      description:
        'Activa o desactiva una ruta fija. Una ruta inactiva deja de generar servicios programados. Requiere el permiso fixedRoute:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la ruta' },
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
          fixedRoute: ['toggleActive'],
        });
        return this.fixedRoutesService.setActive(
          args.id,
          ctx.organizationId,
          args.activa,
        );
      },
    },
    {
      name: 'excluir_servicio_ruta',
      description:
        'Excluye una parada de una ruta fija en una fecha concreta, cancelando ese servicio programado. Requiere el permiso fixedRoute:exclude. Usa detalle_ruta_fija para obtener el id de la parada.',
      parameters: {
        type: 'object',
        properties: {
          paradaId: {
            type: 'string',
            description: 'Id de la parada de la ruta fija a excluir',
          },
          fecha: {
            type: 'string',
            description: 'Fecha del servicio a excluir en formato AAAA-MM-DD',
          },
          motivo: {
            type: 'string',
            description: 'Motivo de la exclusión, opcional',
          },
        },
        required: ['paradaId', 'fecha'],
        additionalProperties: false,
      },
      execute: async (
        args: { paradaId: string; fecha: string; motivo?: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          fixedRoute: ['exclude'],
        });
        return this.routeScheduleService.excludeService(ctx.organizationId, {
          fixedRouteStopId: args.paradaId,
          date: args.fecha,
          reason: args.motivo ?? null,
        });
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
