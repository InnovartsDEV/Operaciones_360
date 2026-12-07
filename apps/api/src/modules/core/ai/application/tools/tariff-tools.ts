import { Injectable } from '@nestjs/common';
import type { TariffStatusInput } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { TarifasResiduoService } from '../../../../bioger-360/tariffs/application/tarifas-residuo.service';
import { TarifasVehiculoService } from '../../../../bioger-360/tariffs/application/tarifas-vehiculo.service';
import type {
  TarifaResiduo,
  TarifaVehiculo,
} from '../../../../bioger-360/tariffs/domain/entities/tarifa.entity';
import { PermissionGate } from './permission-gate';

const TARIFF_STATUSES = ['ACTIVA', 'INACTIVA', 'VENCIDA'];

const commonFields = (valueLabel: string) => ({
  nombre: { type: 'string', description: 'Nombre único de la tarifa' },
  valor: { type: 'number', description: valueLabel },
  incrementoAnualPorcentaje: {
    type: 'number',
    description: 'Porcentaje de incremento anual, entre 0 y 100',
  },
  venceEl: {
    type: 'string',
    description: 'Fecha de vencimiento en formato AAAA-MM-DD',
  },
});

const pagingFields = {
  busqueda: {
    type: 'string',
    description: 'Texto a buscar en el nombre de la tarifa',
  },
  limite: {
    type: 'number',
    description: 'Máximo de tarifas a devolver (máximo 100)',
  },
  desplazamiento: {
    type: 'number',
    description: 'Número de resultados a saltar para paginar',
  },
};

type ListArgs = { busqueda?: string; limite?: number; desplazamiento?: number };

type CommonArgs = {
  nombre?: string;
  valor?: number;
  incrementoAnualPorcentaje?: number;
  venceEl?: string;
};

type AssignArgs = {
  clienteId: string;
  tarifaId: string;
  valorNegociado?: number;
  vigenteDesde?: string;
  vigenteHasta?: string;
};

const assignFields = {
  clienteId: { type: 'string', description: 'Id del cliente' },
  tarifaId: { type: 'string', description: 'Id de la tarifa' },
  valorNegociado: {
    type: 'number',
    description: 'Valor negociado con el cliente, opcional',
  },
  vigenteDesde: {
    type: 'string',
    description: 'Inicio de vigencia en formato AAAA-MM-DD, opcional',
  },
  vigenteHasta: {
    type: 'string',
    description: 'Fin de vigencia en formato AAAA-MM-DD, opcional',
  },
};

const summarizeCommon = (
  t: TarifaResiduo | TarifaVehiculo,
): Record<string, unknown> => ({
  id: t.id,
  nombre: t.name,
  valor: t.value,
  incrementoAnualPorcentaje: t.annualIncreasePercent,
  estado: t.status,
  venceEl: t.expiresAt,
});

const summarizeResiduo = (t: TarifaResiduo) => ({
  ...summarizeCommon(t),
  tipoResiduoId: t.wasteTypeId,
  tipoResiduo: t.wasteType?.name ?? null,
  tratamientoId: t.tratamientoId,
  tratamiento: t.tratamiento?.name ?? null,
  unidadMedidaId: t.measurementUnitId,
  unidadMedida: t.measurementUnit?.name ?? null,
  celdaDisposicion: t.disposalSite?.name ?? null,
});

const summarizeVehiculo = (t: TarifaVehiculo) => ({
  ...summarizeCommon(t),
  tipoVehiculoId: t.vehicleTypeId,
  tipoVehiculo: t.vehicleType?.name ?? null,
});

const toCommonUpdate = (args: CommonArgs) => ({
  ...(args.nombre !== undefined && { name: args.nombre }),
  ...(args.valor !== undefined && { value: args.valor }),
  ...(args.incrementoAnualPorcentaje !== undefined && {
    annualIncreasePercent: args.incrementoAnualPorcentaje,
  }),
  ...(args.venceEl !== undefined && { expiresAt: args.venceEl }),
});

@Injectable()
export class TariffTools implements AiToolCollection {
  constructor(
    private readonly residuoService: TarifasResiduoService,
    private readonly vehiculoService: TarifasVehiculoService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    ...this.residuoTools(),
    ...this.vehiculoTools(),
  ];

  private residuoTools(): AiTool[] {
    return [
      {
        name: 'listar_tarifas_residuo',
        description:
          'Lista las tarifas de residuo (cobro de disposición por unidad de medida) de la organización activa: nombre, valor por unidad, incremento anual, estado (ACTIVA, INACTIVA o VENCIDA), vencimiento, tipo de residuo, tratamiento, unidad de medida y celda de disposición derivada. Parámetros opcionales: busqueda, limite y desplazamiento.',
        parameters: {
          type: 'object',
          properties: pagingFields,
          additionalProperties: false,
        },
        execute: async (args: ListArgs, ctx) => {
          const page = await this.residuoService.findAll(
            ctx.organizationId,
            args.busqueda,
            args.limite ?? 50,
            args.desplazamiento,
          );
          return {
            total: page.total,
            tarifas: page.items.map(summarizeResiduo),
          };
        },
      },
      {
        name: 'detalle_tarifa_residuo',
        description:
          'Devuelve el detalle completo de una tarifa de residuo por su id.',
        parameters: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Id de la tarifa de residuo' },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (args: { id: string }, ctx) => {
          const t = await this.residuoService.findOne(
            args.id,
            ctx.organizationId,
          );
          return {
            ...summarizeResiduo(t),
            valorActualizadoEl: t.valueUpdatedAt,
          };
        },
      },
      {
        name: 'crear_tarifa_residuo',
        description:
          'Crea una tarifa de residuo. Requiere el permiso tariff:create. El nombre debe ser único y la combinación residuo + tratamiento + unidad no puede repetirse. El tratamiento debe estar asociado al tipo de residuo (usa listar_tratamientos). La unidad de medida es un parámetro UNIDAD_MEDIDA (usa listar_parametros).',
        parameters: {
          type: 'object',
          properties: {
            ...commonFields('Valor por unidad de medida'),
            estado: {
              type: 'string',
              enum: TARIFF_STATUSES,
              description: 'Estado inicial de la tarifa',
            },
            tipoResiduoId: { type: 'string', description: 'Tipo de residuo' },
            tratamientoId: { type: 'string', description: 'Tratamiento' },
            unidadMedidaId: {
              type: 'string',
              description: 'Unidad de medida en la que se cobra',
            },
          },
          required: [
            'nombre',
            'valor',
            'tipoResiduoId',
            'tratamientoId',
            'unidadMedidaId',
          ],
          additionalProperties: false,
        },
        execute: async (
          args: CommonArgs & {
            nombre: string;
            valor: number;
            estado?: TariffStatusInput;
            tipoResiduoId: string;
            tratamientoId: string;
            unidadMedidaId: string;
          },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['create'],
          });
          return this.residuoService.create(ctx.organizationId, {
            name: args.nombre,
            value: args.valor,
            annualIncreasePercent: args.incrementoAnualPorcentaje ?? 0,
            status: args.estado ?? 'ACTIVA',
            expiresAt: args.venceEl ?? null,
            wasteTypeId: args.tipoResiduoId,
            tratamientoId: args.tratamientoId,
            measurementUnitId: args.unidadMedidaId,
          });
        },
      },
      {
        name: 'actualizar_tarifa_residuo',
        description:
          'Actualiza una tarifa de residuo existente. Requiere el permiso tariff:update. Solo se modifican los campos enviados.',
        parameters: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Id de la tarifa de residuo a actualizar',
            },
            ...commonFields('Nuevo valor por unidad de medida'),
            tipoResiduoId: {
              type: 'string',
              description: 'Nuevo tipo de residuo',
            },
            tratamientoId: { type: 'string', description: 'Nuevo tratamiento' },
            unidadMedidaId: {
              type: 'string',
              description: 'Nueva unidad de medida',
            },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (
          args: CommonArgs & {
            id: string;
            tipoResiduoId?: string;
            tratamientoId?: string;
            unidadMedidaId?: string;
          },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['update'],
          });
          return this.residuoService.update(args.id, ctx.organizationId, {
            ...toCommonUpdate(args),
            ...(args.tipoResiduoId !== undefined && {
              wasteTypeId: args.tipoResiduoId,
            }),
            ...(args.tratamientoId !== undefined && {
              tratamientoId: args.tratamientoId,
            }),
            ...(args.unidadMedidaId !== undefined && {
              measurementUnitId: args.unidadMedidaId,
            }),
          });
        },
      },
      {
        name: 'eliminar_tarifa_residuo',
        description:
          'Elimina una tarifa de residuo. Requiere el permiso tariff:delete. Acción destructiva: confirma con el usuario antes de usarla.',
        parameters: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Id de la tarifa de residuo a eliminar',
            },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (args: { id: string }, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['delete'],
          });
          return this.residuoService.remove(args.id, ctx.organizationId);
        },
      },
      {
        name: 'cambiar_estado_tarifa_residuo',
        description:
          'Cambia el estado de una tarifa de residuo a ACTIVA, INACTIVA o VENCIDA. Requiere el permiso tariff:toggleActive.',
        parameters: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Id de la tarifa de residuo' },
            estado: {
              type: 'string',
              enum: TARIFF_STATUSES,
              description: 'Nuevo estado de la tarifa',
            },
          },
          required: ['id', 'estado'],
          additionalProperties: false,
        },
        execute: async (
          args: { id: string; estado: TariffStatusInput },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['toggleActive'],
          });
          return this.residuoService.setStatus(
            args.id,
            ctx.organizationId,
            args.estado,
          );
        },
      },
      {
        name: 'listar_tarifas_residuo_cliente',
        description:
          'Lista las tarifas de residuo asignadas a un cliente, con el valor negociado y el periodo de vigencia de cada asignación.',
        parameters: {
          type: 'object',
          properties: {
            clienteId: { type: 'string', description: 'Id del cliente' },
          },
          required: ['clienteId'],
          additionalProperties: false,
        },
        execute: async (args: { clienteId: string }, ctx) => {
          const assignments = await this.residuoService.listByClient(
            args.clienteId,
            ctx.organizationId,
          );
          return assignments.map((a) => ({
            tarifaId: a.tarifaResiduoId,
            tarifaNombre: a.tarifaResiduo.name,
            tipoResiduo: a.tarifaResiduo.wasteType?.name ?? null,
            tratamiento: a.tarifaResiduo.tratamiento?.name ?? null,
            unidadMedida: a.tarifaResiduo.measurementUnit?.name ?? null,
            valorLista: a.tarifaResiduo.value,
            valorNegociado: a.negotiatedValue,
            vigenteDesde: a.validFrom,
            vigenteHasta: a.validUntil,
            estadoTarifa: a.tarifaResiduo.status,
          }));
        },
      },
      {
        name: 'asignar_tarifa_residuo_cliente',
        description:
          'Asigna una tarifa de residuo a un cliente (o actualiza la asignación existente), opcionalmente con un valor negociado por unidad y un periodo de vigencia. Requiere el permiso tariff:assign.',
        parameters: {
          type: 'object',
          properties: assignFields,
          required: ['clienteId', 'tarifaId'],
          additionalProperties: false,
        },
        execute: async (args: AssignArgs, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['assign'],
          });
          return this.residuoService.assignToClient(
            args.clienteId,
            ctx.organizationId,
            {
              tarifaResiduoId: args.tarifaId,
              negotiatedValue: args.valorNegociado ?? null,
              validFrom: args.vigenteDesde ?? null,
              validUntil: args.vigenteHasta ?? null,
            },
          );
        },
      },
      {
        name: 'desasignar_tarifa_residuo_cliente',
        description:
          'Quita la asignación de una tarifa de residuo a un cliente. Requiere el permiso tariff:assign.',
        parameters: {
          type: 'object',
          properties: {
            clienteId: { type: 'string', description: 'Id del cliente' },
            tarifaId: { type: 'string', description: 'Id de la tarifa' },
          },
          required: ['clienteId', 'tarifaId'],
          additionalProperties: false,
        },
        execute: async (args: { clienteId: string; tarifaId: string }, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['assign'],
          });
          return this.residuoService.unassignFromClient(
            args.clienteId,
            args.tarifaId,
            ctx.organizationId,
          );
        },
      },
    ];
  }

  private vehiculoTools(): AiTool[] {
    return [
      {
        name: 'listar_tarifas_vehiculo',
        description:
          'Lista las tarifas de vehículo (cobro de transporte por viaje) de la organización activa: nombre, valor por viaje, incremento anual, estado (ACTIVA, INACTIVA o VENCIDA), vencimiento y tipo de vehículo. Parámetros opcionales: busqueda, limite y desplazamiento.',
        parameters: {
          type: 'object',
          properties: pagingFields,
          additionalProperties: false,
        },
        execute: async (args: ListArgs, ctx) => {
          const page = await this.vehiculoService.findAll(
            ctx.organizationId,
            args.busqueda,
            args.limite ?? 50,
            args.desplazamiento,
          );
          return {
            total: page.total,
            tarifas: page.items.map(summarizeVehiculo),
          };
        },
      },
      {
        name: 'detalle_tarifa_vehiculo',
        description:
          'Devuelve el detalle completo de una tarifa de vehículo por su id.',
        parameters: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Id de la tarifa de vehículo' },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (args: { id: string }, ctx) => {
          const t = await this.vehiculoService.findOne(
            args.id,
            ctx.organizationId,
          );
          return {
            ...summarizeVehiculo(t),
            valorActualizadoEl: t.valueUpdatedAt,
          };
        },
      },
      {
        name: 'crear_tarifa_vehiculo',
        description:
          'Crea una tarifa de vehículo. Requiere el permiso tariff:create. El nombre debe ser único y solo puede existir una tarifa por tipo de vehículo. El tipo de vehículo es un parámetro TIPO_VEHICULO (usa listar_parametros).',
        parameters: {
          type: 'object',
          properties: {
            ...commonFields('Valor por viaje'),
            estado: {
              type: 'string',
              enum: TARIFF_STATUSES,
              description: 'Estado inicial de la tarifa',
            },
            tipoVehiculoId: { type: 'string', description: 'Tipo de vehículo' },
          },
          required: ['nombre', 'valor', 'tipoVehiculoId'],
          additionalProperties: false,
        },
        execute: async (
          args: CommonArgs & {
            nombre: string;
            valor: number;
            estado?: TariffStatusInput;
            tipoVehiculoId: string;
          },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['create'],
          });
          return this.vehiculoService.create(ctx.organizationId, {
            name: args.nombre,
            value: args.valor,
            annualIncreasePercent: args.incrementoAnualPorcentaje ?? 0,
            status: args.estado ?? 'ACTIVA',
            expiresAt: args.venceEl ?? null,
            vehicleTypeId: args.tipoVehiculoId,
          });
        },
      },
      {
        name: 'actualizar_tarifa_vehiculo',
        description:
          'Actualiza una tarifa de vehículo existente. Requiere el permiso tariff:update. Solo se modifican los campos enviados.',
        parameters: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Id de la tarifa de vehículo a actualizar',
            },
            ...commonFields('Nuevo valor por viaje'),
            tipoVehiculoId: {
              type: 'string',
              description: 'Nuevo tipo de vehículo',
            },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (
          args: CommonArgs & { id: string; tipoVehiculoId?: string },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['update'],
          });
          return this.vehiculoService.update(args.id, ctx.organizationId, {
            ...toCommonUpdate(args),
            ...(args.tipoVehiculoId !== undefined && {
              vehicleTypeId: args.tipoVehiculoId,
            }),
          });
        },
      },
      {
        name: 'eliminar_tarifa_vehiculo',
        description:
          'Elimina una tarifa de vehículo. Requiere el permiso tariff:delete. Acción destructiva: confirma con el usuario antes de usarla.',
        parameters: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'Id de la tarifa de vehículo a eliminar',
            },
          },
          required: ['id'],
          additionalProperties: false,
        },
        execute: async (args: { id: string }, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['delete'],
          });
          return this.vehiculoService.remove(args.id, ctx.organizationId);
        },
      },
      {
        name: 'cambiar_estado_tarifa_vehiculo',
        description:
          'Cambia el estado de una tarifa de vehículo a ACTIVA, INACTIVA o VENCIDA. Requiere el permiso tariff:toggleActive.',
        parameters: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Id de la tarifa de vehículo' },
            estado: {
              type: 'string',
              enum: TARIFF_STATUSES,
              description: 'Nuevo estado de la tarifa',
            },
          },
          required: ['id', 'estado'],
          additionalProperties: false,
        },
        execute: async (
          args: { id: string; estado: TariffStatusInput },
          ctx,
        ) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['toggleActive'],
          });
          return this.vehiculoService.setStatus(
            args.id,
            ctx.organizationId,
            args.estado,
          );
        },
      },
      {
        name: 'listar_tarifas_vehiculo_cliente',
        description:
          'Lista las tarifas de vehículo asignadas a un cliente, con el valor negociado por viaje y el periodo de vigencia de cada asignación.',
        parameters: {
          type: 'object',
          properties: {
            clienteId: { type: 'string', description: 'Id del cliente' },
          },
          required: ['clienteId'],
          additionalProperties: false,
        },
        execute: async (args: { clienteId: string }, ctx) => {
          const assignments = await this.vehiculoService.listByClient(
            args.clienteId,
            ctx.organizationId,
          );
          return assignments.map((a) => ({
            tarifaId: a.tarifaVehiculoId,
            tarifaNombre: a.tarifaVehiculo.name,
            tipoVehiculo: a.tarifaVehiculo.vehicleType?.name ?? null,
            valorLista: a.tarifaVehiculo.value,
            valorNegociado: a.negotiatedValue,
            vigenteDesde: a.validFrom,
            vigenteHasta: a.validUntil,
            estadoTarifa: a.tarifaVehiculo.status,
          }));
        },
      },
      {
        name: 'asignar_tarifa_vehiculo_cliente',
        description:
          'Asigna una tarifa de vehículo a un cliente (o actualiza la asignación existente), opcionalmente con un valor negociado por viaje y un periodo de vigencia. Requiere el permiso tariff:assign.',
        parameters: {
          type: 'object',
          properties: assignFields,
          required: ['clienteId', 'tarifaId'],
          additionalProperties: false,
        },
        execute: async (args: AssignArgs, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['assign'],
          });
          return this.vehiculoService.assignToClient(
            args.clienteId,
            ctx.organizationId,
            {
              tarifaVehiculoId: args.tarifaId,
              negotiatedValue: args.valorNegociado ?? null,
              validFrom: args.vigenteDesde ?? null,
              validUntil: args.vigenteHasta ?? null,
            },
          );
        },
      },
      {
        name: 'desasignar_tarifa_vehiculo_cliente',
        description:
          'Quita la asignación de una tarifa de vehículo a un cliente. Requiere el permiso tariff:assign.',
        parameters: {
          type: 'object',
          properties: {
            clienteId: { type: 'string', description: 'Id del cliente' },
            tarifaId: { type: 'string', description: 'Id de la tarifa' },
          },
          required: ['clienteId', 'tarifaId'],
          additionalProperties: false,
        },
        execute: async (args: { clienteId: string; tarifaId: string }, ctx) => {
          await this.permissionGate.require(ctx.headers, {
            tariff: ['assign'],
          });
          return this.vehiculoService.unassignFromClient(
            args.clienteId,
            args.tarifaId,
            ctx.organizationId,
          );
        },
      },
    ];
  }

  all(): AiTool[] {
    return this.tools;
  }
}
