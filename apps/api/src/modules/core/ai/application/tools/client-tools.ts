import { BadRequestException, Injectable } from '@nestjs/common';
import { createClientSchema } from '@repo/shared';
import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { ClientsService } from '../../../../bioger-360/clients/application/clients.service';
import { PermissionGate } from './permission-gate';

function normalizeLoginEmail(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  const parsed = createClientSchema.shape.email.safeParse(value);
  if (!parsed.success || !parsed.data) {
    throw new BadRequestException(`Correo inválido: "${value}".`);
  }
  return parsed.data;
}

@Injectable()
export class ClientTools implements AiToolCollection {
  constructor(
    private readonly clientsService: ClientsService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private readonly tools: AiTool[] = [
    {
      name: 'listar_clientes',
      description:
        'Lista los clientes de la organización activa con su código, nombre, documento, ciudad, estado de cartera, días de mora y si están activos. Devuelve también el total. Parámetros opcionales: busqueda (texto libre sobre nombre, código o documento), limite y desplazamiento para paginar.',
      parameters: {
        type: 'object',
        properties: {
          busqueda: {
            type: 'string',
            description: 'Texto a buscar en nombre, código o documento',
          },
          limite: {
            type: 'number',
            description: 'Máximo de clientes a devolver (máximo 100)',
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
        const page = await this.clientsService.findAll(
          ctx.organizationId,
          args.busqueda,
          args.limite ?? 50,
          args.desplazamiento,
        );
        return {
          total: page.total,
          clientes: page.items.map((c) => ({
            id: c.id,
            codigo: c.code,
            nombre: c.name,
            documento: c.document,
            ciudad: c.city,
            estadoCartera: c.creditStatus,
            diasMora: c.daysDelinquent,
            activo: c.isActive,
          })),
        };
      },
    },
    {
      name: 'detalle_cliente',
      description:
        'Devuelve el detalle completo de un cliente por su id: datos de contacto, ubicación, representante legal, estado de cartera, tolerancia, tipo de validación y responsable asignado.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del cliente' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        const c = await this.clientsService.findOne(
          args.id,
          ctx.organizationId,
        );
        return {
          id: c.id,
          codigo: c.code,
          nombre: c.name,
          documento: c.document,
          numeroDocumento: c.documentNumber,
          representanteLegal: c.legalRepresentative,
          numeroAutoridadAmbiental: c.environmentalAuthorityNum,
          direccion: c.address,
          telefono: c.phone,
          contacto: c.contact,
          correoInicioSesion: c.email,
          correoFacturacion: c.billingEmail,
          actividadEconomica: c.economicActivity,
          fechaIngreso: c.admissionDate,
          ciudad: c.city,
          departamento: c.deparment,
          pais: c.country,
          esDomiciliario: c.domiciliary,
          esHospital: c.isHospital,
          esAgenteRetenedor: c.isBusinessAgent,
          miembroAsignadoId: c.idAssignedMember,
          estadoCartera: c.creditStatus,
          diasMora: c.daysDelinquent,
          tolerancia: c.tolerance,
          tipoValidacion: c.validationType,
          validacionActiva: c.isCheckEnabled,
          activo: c.isActive,
        };
      },
    },
    {
      name: 'crear_cliente',
      description:
        'Crea un cliente nuevo en la organización activa. Requiere el permiso client:create. El código y el documento deben ser únicos.',
      parameters: {
        type: 'object',
        properties: {
          codigo: { type: 'string', description: 'Código único del cliente' },
          nombre: { type: 'string', description: 'Razón social o nombre' },
          documento: {
            type: 'string',
            description: 'Documento o NIT del cliente, único',
          },
          numeroDocumento: {
            type: 'string',
            description: 'Número de documento sin dígito de verificación',
          },
          direccion: { type: 'string', description: 'Dirección' },
          telefono: { type: 'string', description: 'Teléfono' },
          contacto: { type: 'string', description: 'Persona de contacto' },
          email: {
            type: 'string',
            description:
              'Correo de inicio de sesión del portal (se usa para invitar al cliente y para entrar al portal); único en la organización',
          },
          correoFacturacion: {
            type: 'string',
            description:
              'Correo de facturación (normalmente viene de Siesa); no sirve para iniciar sesión',
          },
          ciudad: { type: 'string', description: 'Ciudad' },
          departamento: { type: 'string', description: 'Departamento' },
          pais: { type: 'string', description: 'País' },
          actividadEconomica: {
            type: 'string',
            description: 'Actividad económica',
          },
          representanteLegal: {
            type: 'string',
            description: 'Representante legal',
          },
          esHospital: {
            type: 'boolean',
            description: 'Si el cliente es una institución hospitalaria',
          },
          esDomiciliario: {
            type: 'boolean',
            description: 'Si el servicio es domiciliario',
          },
          miembroAsignadoId: {
            type: 'string',
            description: 'Id del miembro responsable de la cuenta',
          },
        },
        required: ['codigo', 'nombre', 'documento'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          codigo: string;
          nombre: string;
          documento: string;
          numeroDocumento?: string;
          direccion?: string;
          telefono?: string;
          contacto?: string;
          email?: string;
          correoFacturacion?: string;
          ciudad?: string;
          departamento?: string;
          pais?: string;
          actividadEconomica?: string;
          representanteLegal?: string;
          esHospital?: boolean;
          esDomiciliario?: boolean;
          miembroAsignadoId?: string;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { client: ['create'] });
        return this.clientsService.create(ctx.organizationId, {
          code: args.codigo,
          name: args.nombre,
          document: args.documento,
          documentNumber: args.numeroDocumento ?? null,
          address: args.direccion ?? null,
          phone: args.telefono ?? null,
          contact: args.contacto ?? '',
          email: normalizeLoginEmail(args.email) ?? null,
          billingEmail: args.correoFacturacion?.trim() || null,
          city: args.ciudad ?? '',
          deparment: args.departamento ?? '',
          country: args.pais ?? '',
          economicActivity: args.actividadEconomica ?? '',
          legalRepresentative: args.representanteLegal ?? null,
          isHospital: args.esHospital ?? false,
          domiciliary: args.esDomiciliario ?? false,
          idAssignedMember: args.miembroAsignadoId ?? null,
          isActive: true,
          isBusinessAgent: false,
          daysDelinquent: 0,
          environmentalAuthorityNum: null,
          admissionDate: '',
          isShip: false,
          isRouteSheet: false,
          isCheckEnabled: true,
          tolerance: 0,
          validationType: 1,
          creditStatus: 'AL_DIA',
        });
      },
    },
    {
      name: 'actualizar_cliente',
      description:
        'Actualiza los datos de un cliente existente. Requiere el permiso client:update. Solo se modifican los campos enviados.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del cliente a actualizar' },
          codigo: { type: 'string', description: 'Nuevo código' },
          nombre: { type: 'string', description: 'Nuevo nombre' },
          documento: { type: 'string', description: 'Nuevo documento' },
          direccion: { type: 'string', description: 'Nueva dirección' },
          telefono: { type: 'string', description: 'Nuevo teléfono' },
          contacto: { type: 'string', description: 'Nuevo contacto' },
          email: {
            type: 'string',
            description:
              'Nuevo correo de inicio de sesión del portal; si el cliente ya tiene acceso, también cambia el correo con el que entra',
          },
          correoFacturacion: {
            type: 'string',
            description:
              'Nuevo correo de facturación; no sirve para iniciar sesión',
          },
          ciudad: { type: 'string', description: 'Nueva ciudad' },
          departamento: { type: 'string', description: 'Nuevo departamento' },
          representanteLegal: {
            type: 'string',
            description: 'Nuevo representante legal',
          },
          miembroAsignadoId: {
            type: 'string',
            description: 'Nuevo miembro responsable',
          },
          estadoCartera: {
            type: 'string',
            description: 'Nuevo estado de cartera (por ejemplo AL_DIA, MORA)',
          },
          diasMora: { type: 'number', description: 'Días de mora' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (
        args: {
          id: string;
          codigo?: string;
          nombre?: string;
          documento?: string;
          direccion?: string;
          telefono?: string;
          contacto?: string;
          email?: string;
          correoFacturacion?: string;
          ciudad?: string;
          departamento?: string;
          representanteLegal?: string;
          miembroAsignadoId?: string;
          estadoCartera?: string;
          diasMora?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, { client: ['update'] });
        return this.clientsService.update(args.id, ctx.organizationId, {
          ...(args.codigo !== undefined && { code: args.codigo }),
          ...(args.nombre !== undefined && { name: args.nombre }),
          ...(args.documento !== undefined && { document: args.documento }),
          ...(args.direccion !== undefined && { address: args.direccion }),
          ...(args.telefono !== undefined && { phone: args.telefono }),
          ...(args.contacto !== undefined && { contact: args.contacto }),
          ...(args.email !== undefined && {
            email: normalizeLoginEmail(args.email),
          }),
          ...(args.correoFacturacion !== undefined && {
            billingEmail: args.correoFacturacion.trim() || null,
          }),
          ...(args.ciudad !== undefined && { city: args.ciudad }),
          ...(args.departamento !== undefined && {
            deparment: args.departamento,
          }),
          ...(args.representanteLegal !== undefined && {
            legalRepresentative: args.representanteLegal,
          }),
          ...(args.miembroAsignadoId !== undefined && {
            idAssignedMember: args.miembroAsignadoId,
          }),
          ...(args.estadoCartera !== undefined && {
            creditStatus: args.estadoCartera,
          }),
          ...(args.diasMora !== undefined && {
            daysDelinquent: args.diasMora,
          }),
        });
      },
    },
    {
      name: 'eliminar_cliente',
      description:
        'Elimina un cliente de la organización activa. Requiere el permiso client:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del cliente a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, { client: ['delete'] });
        return this.clientsService.remove(args.id, ctx.organizationId);
      },
    },
    {
      name: 'cambiar_estado_cliente',
      description:
        'Activa o desactiva un cliente. Requiere el permiso client:toggleActive.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id del cliente' },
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
          client: ['toggleActive'],
        });
        return this.clientsService.setActive(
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
