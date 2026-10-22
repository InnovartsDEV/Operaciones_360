import { Injectable } from '@nestjs/common';
import { normalizePlate } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { VehiclesService } from '../../../route-scheduling/vehicles/application/vehicles.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class VehicleTools implements AiToolCollection {
  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_vehiculos',
      description:
        'Lista los vehículos de la organización activa con su placa, nombre, tipo de vehículo y si están activos. Parámetro opcional: activosSolo (boolean).',
      parameters: {
        type: 'object',
        properties: {
          activosSolo: {
            type: 'boolean',
            description: 'Si true, devuelve solo vehículos activos',
          },
        },
        additionalProperties: false,
      },
      execute: async (args: { activosSolo?: boolean }, ctx) => {
        const vehicles = await this.vehiclesService.findAll(ctx.organizationId);
        return vehicles
          .filter((v) => !args.activosSolo || v.isActive)
          .map((v) => ({
            id: v.id,
            placa: v.plate,
            nombre: v.name,
            tipoVehiculoId: v.vehicleTypeId,
            activo: v.isActive,
          }));
      },
    },
    {
      name: 'detalle_vehiculo',
      description:
        'Busca un vehículo por id o por placa y devuelve todos sus datos. Devuelve null si no existe.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del vehículo' },
          placa: { type: 'string', description: 'Placa del vehículo' },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { id?: string; placa?: string },
        ctx,
      ): Promise<unknown> => {
        const vehicles = await this.vehiclesService.findAll(ctx.organizationId);
        const vehicle = vehicles.find((v) =>
          args.id
            ? v.id === args.id
            : args.placa
              ? normalizePlate(v.plate) === normalizePlate(args.placa)
              : false,
        );
        if (!vehicle) return null;
        return {
          id: vehicle.id,
          placa: vehicle.plate,
          nombre: vehicle.name,
          tipoVehiculoId: vehicle.vehicleTypeId,
          activo: vehicle.isActive,
        };
      },
    },
    {
      name: 'crear_vehiculo',
      description:
        'Registra un vehículo nuevo en la organización activa. Requiere el permiso vehicle:create.',
      parameters: {
        type: 'object',
        properties: {
          placa: { type: 'string', description: 'Placa del vehículo' },
          nombre: {
            type: 'string',
            description: 'Nombre o alias del vehículo, opcional',
          },
          tipoVehiculoId: {
            type: 'string',
            description:
              'Id del parámetro de tipo de vehículo, opcional. Usa listar_parametros para obtenerlo.',
          },
        },
        required: ['placa'],
        additionalProperties: false,
      },
      execute: async (
        args: { placa: string; nombre?: string; tipoVehiculoId?: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { vehicle: ['create'] });
        return this.vehiclesService.create(ctx.organizationId, {
          plate: args.placa,
          name: args.nombre ?? null,
          vehicleTypeId: args.tipoVehiculoId ?? null,
          requiresExitWeighing: true,
          tareWeight: null,
        });
      },
    },
    {
      name: 'actualizar_vehiculo',
      description:
        'Actualiza los datos de un vehículo existente. Requiere el permiso vehicle:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del vehículo a actualizar' },
          placa: { type: 'string', description: 'Nueva placa' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          tipoVehiculoId: {
            type: 'string',
            description: 'Nuevo tipo de vehículo',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          placa?: string;
          nombre?: string;
          tipoVehiculoId?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { vehicle: ['update'] });
        return this.vehiclesService.update(args.id, ctx.organizationId, {
          ...(args.placa !== undefined && { plate: args.placa }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.tipoVehiculoId !== undefined && {
            vehicleTypeId: args.tipoVehiculoId,
          }),
        });
      },
    },
    {
      name: 'eliminar_vehiculo',
      description:
        'Elimina un vehículo de la organización activa. Requiere el permiso vehicle:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del vehículo a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { vehicle: ['delete'] });
        return this.vehiclesService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_vehiculo',
      description:
        'Activa o desactiva un vehículo. Requiere el permiso vehicle:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del vehículo' },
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
          vehicle: ['toggleActive'],
        });
        return this.vehiclesService.setActive(
          args.id,
          ctx.organizationId,
          args.activo,
        );
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
