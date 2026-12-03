import { vehicleLabel } from '@repo/shared';
import { BadRequestException, Injectable } from '@nestjs/common';
import { normalizePlate, WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { VehiclesService } from '../../../route-scheduling/vehicles/application/vehicles.service';
import { AxleConfigurationsService } from '../../../parameters/axle-configurations/application/axle-configurations.service';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import { PermissionGate } from './permission-gate';

@Injectable()
export class VehicleTools implements AiToolCollection {
  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly permissionGate: PermissionGate,
    private readonly parametersService: ParametersService,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly axleConfigurationsService: AxleConfigurationsService,
  ) {}

  private async resolveAxleConfigurationId(
    organizationId: string,
    tipoVehiculoId?: string,
    configuracionEjesId?: string,
  ): Promise<string | null> {
    if (!(await this.vehiclesService.isWeighingEnabled(organizationId))) {
      return null;
    }
    if (configuracionEjesId) return configuracionEjesId;
    if (!tipoVehiculoId) {
      throw new BadRequestException(
        'Indica configuracionEjesId o tipoVehiculoId. Usa listar_tipos_vehiculo para consultarlos.',
      );
    }
    const configurations =
      await this.axleConfigurationsService.findActiveByVehicleType(
        organizationId,
        tipoVehiculoId,
      );
    if (configurations.length === 0) {
      throw new BadRequestException(
        'El tipo de vehículo no tiene configuraciones de ejes activas.',
      );
    }
    if (configurations.length !== 1) {
      throw new BadRequestException(
        'El tipo de vehículo tiene varias configuraciones de ejes; indica configuracionEjesId (usa listar_tipos_vehiculo).',
      );
    }
    return configurations[0].id;
  }

  private readonly tools: AiTool[] = [
    {
      name: 'listar_tipos_vehiculo',
      description:
        'Lista los tipos de vehículo activos (parámetros TIPO_VEHICULO) de la organización activa con sus configuraciones de ejes activas (id, designación y peso máximo en kg). Úsala para obtener tipoVehiculoId y configuracionEjesId.',
      parameters: null,
      execute: async (_args, ctx) => {
        const types = await this.parameterTypesService.findAll(
          ctx.organizationId,
        );
        const vehicleTypeType = types.find(
          (t) => t.code === WASTE_REQUEST_CATALOG_CODES.vehicleType,
        );
        if (!vehicleTypeType) return [];
        const [parameters, configurations] = await Promise.all([
          this.parametersService.findAll(
            ctx.organizationId,
            vehicleTypeType.id,
          ),
          this.axleConfigurationsService.findActive(ctx.organizationId),
        ]);
        return parameters
          .filter((p) => p.active)
          .map((p) => ({
            id: p.id,
            codigo: p.code,
            nombre: p.name,
            configuracionesEjes: configurations
              .filter((a) => a.vehicleTypeId === p.id)
              .map((a) => ({
                id: a.id,
                designacion: a.designacion,
                pesoMaximoKg: a.pesoMaximoKg,
              })),
          }));
      },
    },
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
        const vehicles = await this.vehiclesService.findAll(
          ctx.organizationId,
          'bioger',
        );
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
        const vehicles = await this.vehiclesService.findAll(
          ctx.organizationId,
          'bioger',
        );
        const vehicle = vehicles.find((v) =>
          args.id
            ? v.id === args.id
            : args.placa
              ? normalizePlate(vehicleLabel(v)) === normalizePlate(args.placa)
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
              'Id del tipo de vehículo. Usa listar_tipos_vehiculo para obtenerlo.',
          },
          configuracionEjesId: {
            type: 'string',
            description:
              'Id de la configuración de ejes. Opcional si el tipo de vehículo tiene una sola configuración.',
          },
          codigoRunt: {
            type: 'string',
            description: 'Código RUNT del vehículo, opcional',
          },
          taraKg: {
            type: 'number',
            description:
              'Tara (peso vacío) del vehículo en kg, mayor que 0 y máximo 2 decimales. Obligatoria si la organización tiene el módulo Báscula: pídesela al usuario si no la indicó.',
          },
        },
        required: ['placa'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          placa: string;
          nombre?: string;
          tipoVehiculoId?: string;
          configuracionEjesId?: string;
          codigoRunt?: string;
          taraKg?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { vehicle: ['create'] });
        const axleConfigurationId = await this.resolveAxleConfigurationId(
          ctx.organizationId,
          args.tipoVehiculoId,
          args.configuracionEjesId,
        );
        return this.vehiclesService.create(ctx.organizationId, {
          plate: args.placa,
          name: args.nombre ?? null,
          vehicleTypeId: args.tipoVehiculoId ?? null,
          axleConfigurationId,
          codigoRunt: args.codigoRunt ?? null,
          requiresExitWeighing: true,
          tareWeight: args.taraKg ?? null,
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
          configuracionEjesId: {
            type: 'string',
            description:
              'Nueva configuración de ejes. Opcional si el nuevo tipo tiene una sola.',
          },
          codigoRunt: { type: 'string', description: 'Nuevo código RUNT' },
          taraKg: {
            type: 'number',
            description:
              'Nueva tara (peso vacío) en kg, mayor que 0 y máximo 2 decimales',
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
          configuracionEjesId?: string;
          codigoRunt?: string;
          taraKg?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { vehicle: ['update'] });
        const axleConfigurationId =
          args.tipoVehiculoId !== undefined ||
          args.configuracionEjesId !== undefined
            ? await this.resolveAxleConfigurationId(
                ctx.organizationId,
                args.tipoVehiculoId,
                args.configuracionEjesId,
              )
            : undefined;
        return this.vehiclesService.update(args.id, ctx.organizationId, {
          ...(args.placa !== undefined && { plate: args.placa }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.tipoVehiculoId !== undefined && {
            vehicleTypeId: args.tipoVehiculoId,
          }),
          ...(axleConfigurationId !== undefined && { axleConfigurationId }),
          ...(args.codigoRunt !== undefined && { codigoRunt: args.codigoRunt }),
          ...(args.taraKg !== undefined && { tareWeight: args.taraKg }),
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
