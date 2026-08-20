import { Injectable } from '@nestjs/common';
import type { TariffStatusInput } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { TariffsService } from '../../../bioger-360/tariffs/application/tariffs.service';
import { PermissionGate } from './permission-gate';

const TARIFF_STATUSES = ['ACTIVA', 'INACTIVA', 'VENCIDA'];

@Injectable()
export class TariffTools implements AiToolCollection {
  constructor(
    private readonly tariffsService: TariffsService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_tarifas',
      description:
        'Lista las tarifas de la organización activa con su nombre, valor, incremento anual, estado (ACTIVA, INACTIVA o VENCIDA), fecha de vencimiento y los tipos de vehículo, residuo y tratamiento asociados. Parámetros opcionales: busqueda, limite y desplazamiento.',
      parameters: {
        type: 'object',
        properties: {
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
        },
        additionalProperties: false,
      },
      execute: async (
        args: { busqueda?: string; limite?: number; desplazamiento?: number },
        ctx,
      ) => {
        const page = await this.tariffsService.findAll(
          ctx.organizationId,
          args.busqueda,
          args.limite ?? 50,
          args.desplazamiento,
        );
        return {
          total: page.total,
          tarifas: page.items.map((t) => ({
            id: t.id,
            nombre: t.name,
            valor: t.value,
            incrementoAnualPorcentaje: t.annualIncreasePercent,
            estado: t.status,
            venceEl: t.expiresAt,
            tipoVehiculoId: t.vehicleTypeId,
            tipoResiduoId: t.wasteTypeId,
            tratamientoId: t.tratamientoId,
          })),
        };
      },
    },
    {
      name: 'detalle_tarifa',
      description: 'Devuelve el detalle completo de una tarifa por su id.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la tarifa' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        const t = await this.tariffsService.findOne(
          args.id,
          ctx.organizationId,
        );
        return {
          id: t.id,
          nombre: t.name,
          valor: t.value,
          incrementoAnualPorcentaje: t.annualIncreasePercent,
          estado: t.status,
          venceEl: t.expiresAt,
          tipoVehiculoId: t.vehicleTypeId,
          tipoResiduoId: t.wasteTypeId,
          tratamientoId: t.tratamientoId,
          valorActualizadoEl: t.valueUpdatedAt,
        };
      },
    },
    {
      name: 'listar_tarifas_cliente',
      description:
        'Lista las tarifas asignadas a un cliente concreto, con el valor negociado y el periodo de vigencia de cada asignación.',
      parameters: {
        type: 'object',
        properties: {
          clienteId: { type: 'string', description: 'Id del cliente' },
        },
        required: ['clienteId'],
        additionalProperties: false,
      },
      execute: async (args: { clienteId: string }, ctx) => {
        const assignments = await this.tariffsService.listByClient(
          args.clienteId,
          ctx.organizationId,
        );
        return assignments.map((a) => ({
          tarifaId: a.tariffId,
          tarifaNombre: a.tariff.name,
          valorLista: a.tariff.value,
          valorNegociado: a.negotiatedValue,
          vigenteDesde: a.validFrom,
          vigenteHasta: a.validUntil,
          estadoTarifa: a.tariff.status,
        }));
      },
    },
    {
      name: 'crear_tarifa',
      description:
        'Crea una tarifa nueva. Requiere el permiso tariff:create. El nombre debe ser único. Los ids de tipo de vehículo y tipo de residuo son parámetros del sistema (usa listar_parametros); el tratamiento se obtiene con listar_tratamientos.',
      parameters: {
        type: 'object',
        properties: {
          nombre: { type: 'string', description: 'Nombre único de la tarifa' },
          valor: { type: 'number', description: 'Valor de la tarifa' },
          incrementoAnualPorcentaje: {
            type: 'number',
            description: 'Porcentaje de incremento anual, entre 0 y 100',
          },
          estado: {
            type: 'string',
            enum: TARIFF_STATUSES,
            description: 'Estado inicial de la tarifa',
          },
          venceEl: {
            type: 'string',
            description: 'Fecha de vencimiento en formato AAAA-MM-DD',
          },
          tipoVehiculoId: { type: 'string', description: 'Tipo de vehículo' },
          tipoResiduoId: { type: 'string', description: 'Tipo de residuo' },
          tratamientoId: { type: 'string', description: 'Tratamiento' },
        },
        required: ['nombre', 'valor'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          nombre: string;
          valor: number;
          incrementoAnualPorcentaje?: number;
          estado?: TariffStatusInput;
          venceEl?: string;
          tipoVehiculoId?: string;
          tipoResiduoId?: string;
          tratamientoId?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { tariff: ['create'] });
        return this.tariffsService.create(ctx.organizationId, {
          name: args.nombre,
          value: args.valor,
          annualIncreasePercent: args.incrementoAnualPorcentaje ?? 0,
          status: args.estado ?? 'ACTIVA',
          expiresAt: args.venceEl ?? null,
          vehicleTypeId: args.tipoVehiculoId ?? null,
          wasteTypeId: args.tipoResiduoId ?? null,
          tratamientoId: args.tratamientoId ?? null,
        });
      },
    },
    {
      name: 'actualizar_tarifa',
      description:
        'Actualiza una tarifa existente. Requiere el permiso tariff:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la tarifa a actualizar' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          valor: { type: 'number', description: 'Nuevo valor' },
          incrementoAnualPorcentaje: {
            type: 'number',
            description: 'Nuevo porcentaje de incremento anual',
          },
          venceEl: {
            type: 'string',
            description: 'Nueva fecha de vencimiento (AAAA-MM-DD)',
          },
          tipoVehiculoId: {
            type: 'string',
            description: 'Nuevo tipo de vehículo',
          },
          tipoResiduoId: {
            type: 'string',
            description: 'Nuevo tipo de residuo',
          },
          tratamientoId: { type: 'string', description: 'Nuevo tratamiento' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          nombre?: string;
          valor?: number;
          incrementoAnualPorcentaje?: number;
          venceEl?: string;
          tipoVehiculoId?: string;
          tipoResiduoId?: string;
          tratamientoId?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { tariff: ['update'] });
        return this.tariffsService.update(args.id, ctx.organizationId, {
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.valor !== undefined && { value: args.valor }),
          ...(args.incrementoAnualPorcentaje !== undefined && {
            annualIncreasePercent: args.incrementoAnualPorcentaje,
          }),
          ...(args.venceEl !== undefined && { expiresAt: args.venceEl }),
          ...(args.tipoVehiculoId !== undefined && {
            vehicleTypeId: args.tipoVehiculoId,
          }),
          ...(args.tipoResiduoId !== undefined && {
            wasteTypeId: args.tipoResiduoId,
          }),
          ...(args.tratamientoId !== undefined && {
            tratamientoId: args.tratamientoId,
          }),
        });
      },
    },
    {
      name: 'eliminar_tarifa',
      description:
        'Elimina una tarifa. Requiere el permiso tariff:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la tarifa a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { tariff: ['delete'] });
        return this.tariffsService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_tarifa',
      description:
        'Cambia el estado de una tarifa a ACTIVA, INACTIVA o VENCIDA. Requiere el permiso tariff:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la tarifa' },
          estado: {
            type: 'string',
            enum: TARIFF_STATUSES,
            description: 'Nuevo estado de la tarifa',
          },
        },
        required: ['id', 'estado'],
        additionalProperties: false,
      },
      execute: async (args: { id: string; estado: TariffStatusInput }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          tariff: ['toggleActive'],
        });
        return this.tariffsService.setStatus(
          args.id,
          ctx.organizationId,
          args.estado,
        );
      },
    },
    {
      name: 'asignar_tarifa_cliente',
      description:
        'Asigna una tarifa a un cliente, opcionalmente con un valor negociado y un periodo de vigencia. Requiere el permiso tariff:assign.',
      parameters: {
        type: 'object',
        properties: {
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
        },
        required: ['clienteId', 'tarifaId'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          clienteId: string;
          tarifaId: string;
          valorNegociado?: number;
          vigenteDesde?: string;
          vigenteHasta?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { tariff: ['assign'] });
        return this.tariffsService.assignToClient(
          args.clienteId,
          ctx.organizationId,
          {
            tariffId: args.tarifaId,
            negotiatedValue: args.valorNegociado ?? null,
            validFrom: args.vigenteDesde ?? null,
            validUntil: args.vigenteHasta ?? null,
          },
        );
      },
    },
    {
      name: 'desasignar_tarifa_cliente',
      description:
        'Quita la asignación de una tarifa a un cliente. Requiere el permiso tariff:assign.',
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
        await this.permissionGate.require(ctx.headers, { tariff: ['assign'] });
        return this.tariffsService.unassignFromClient(
          args.clienteId,
          args.tarifaId,
          ctx.organizationId,
        );
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
