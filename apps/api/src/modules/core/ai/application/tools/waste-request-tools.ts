import { Injectable } from '@nestjs/common';
import type { WasteRequestStatus } from '@prisma/client';
import type {
  AiTool,
  AiToolCollection,
  AiToolContext,
} from '../../domain/models/chat.types';
import { WasteRequestsService } from '../../../../pom/waste-requests/application/waste-requests.service';
import { WasteRequestCatalogsService } from '../../../../pom/waste-requests/application/waste-request-catalogs.service';
import { WasteTypesService } from '../../../../tms/waste-types/application/waste-types.service';
import { PermissionGate } from './permission-gate';

const WASTE_REQUEST_STATUSES = [
  'PENDIENTE',
  'BLOQUEADA',
  'PENDIENTE_COTIZACION',
  'COTIZADA',
  'PROGRAMADA',
  'EN_EJECUCION',
  'PENDIENTE_CREACION_SIESA',
  'RECHAZADA_CLIENTE',
  'CERRADA',
  'RECHAZADA',
];

const CSV_PREVIEW_LIMIT = 8000;

@Injectable()
export class WasteRequestTools implements AiToolCollection {
  constructor(
    private readonly wasteRequestsService: WasteRequestsService,
    private readonly catalogsService: WasteRequestCatalogsService,
    private readonly wasteTypesService: WasteTypesService,
    private readonly permissionGate: PermissionGate,
  ) {}

  private actorId(ctx: AiToolContext): string | null {
    return ctx.session.user?.id ?? null;
  }

  private readonly tools: AiTool[] = [
    {
      name: 'listar_solicitudes',
      description:
        'Lista las solicitudes de recolección de residuos de la organización activa con su folio, estado, solicitante, valor de tarifa y fecha. Requiere el permiso wasteRequest:read. Parámetros opcionales: estado, busqueda, clienteId, tratamientoId, tipoResiduoId, limite y desplazamiento.',
      parameters: {
        type: 'object',
        properties: {
          estado: {
            type: 'string',
            enum: WASTE_REQUEST_STATUSES,
            description: 'Filtrar por estado de la solicitud',
          },
          busqueda: {
            type: 'string',
            description: 'Texto a buscar en folio, nombre o documento',
          },
          clienteId: { type: 'string', description: 'Filtrar por cliente' },
          tratamientoId: {
            type: 'string',
            description: 'Filtrar por tratamiento',
          },
          tipoResiduoId: {
            type: 'string',
            description: 'Filtrar por tipo de residuo',
          },
          limite: {
            type: 'number',
            description: 'Máximo de solicitudes a devolver (máximo 100)',
          },
          desplazamiento: {
            type: 'number',
            description: 'Número de resultados a saltar para paginar',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: {
          estado?: WasteRequestStatus;
          busqueda?: string;
          clienteId?: string;
          tratamientoId?: string;
          tipoResiduoId?: string;
          limite?: number;
          desplazamiento?: number;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['read'],
        });
        const page = await this.wasteRequestsService.findAll(
          ctx.organizationId,
          args.estado,
          args.busqueda,
          args.limite,
          args.desplazamiento,
          args.clienteId,
          args.tratamientoId,
          args.tipoResiduoId,
        );
        return {
          total: page.total,
          solicitudes: page.items.map((wr) => ({
            id: wr.id,
            folio: wr.folio,
            estado: wr.status,
            canal: wr.channel,
            solicitante: wr.requesterName,
            documento: wr.requesterDocumentNumber,
            email: wr.requesterEmail,
            clienteId: wr.clientId,
            valorTarifa: wr.tariffValue,
            valorCotizado: wr.quotedValue,
            carteraPendiente: wr.carteraHasOverdue,
            documentosPendientes: wr.docsPendientes,
            motivoEstado: wr.statusReason,
            fechaSolicitud: wr.submittedAt,
          })),
        };
      },
    },
    {
      name: 'detalle_solicitud',
      description:
        'Devuelve el detalle completo de una solicitud de residuos por su id: solicitante, residuos solicitados, condiciones de recolección, cotización, programación y trazabilidad del último cambio de estado. Requiere el permiso wasteRequest:read.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la solicitud' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['read'],
        });
        const wr = await this.wasteRequestsService.findOne(
          args.id,
          ctx.organizationId,
        );
        return {
          id: wr.id,
          folio: wr.folio,
          estado: wr.status,
          canal: wr.channel,
          motivoEstado: wr.statusReason,
          solicitante: {
            nombre: wr.requesterName,
            documento: wr.requesterDocumentNumber,
            rut: wr.requesterRut,
            email: wr.requesterEmail,
            telefono: wr.requesterPhone,
          },
          clienteId: wr.clientId,
          residuos: wr.items.map((i) => ({
            tipoResiduoId: i.wasteTypeId,
            tipoResiduo: i.wasteType?.name ?? null,
            cantidadAproximada: i.approximateQuantity,
            unidadMedidaId: i.measurementUnitId,
            tarifaResiduoId: i.tarifaResiduoId,
            valorTarifaUnitario: i.tariffValue,
            valorDisposicion: i.lineValue,
            tratamientoId: i.treatmentId,
            parqueDisposicionId: i.disposalSiteId,
          })),
          requiereTransporte: wr.requiresTransport,
          transporte: {
            tipoVehiculoId: wr.vehicleTypeId,
            configuracionEjesId: wr.axleConfigurationId,
            tarifaVehiculoId: wr.tarifaVehiculoId,
            viajes: wr.tripsCount,
            valorTarifaPorViaje: wr.vehicleTariffValue,
            valorTransporte: wr.transportValue,
          },
          recoleccion: {
            direccion: wr.pickupAddress,
            departamento: wr.pickupDepartment,
            ciudad: wr.pickupCity,
            frecuenciaId: wr.pickupFrequencyId,
            fechaInicio: wr.pickupStartDate,
            dias: wr.pickupWeekdays,
          },
          condicionPago: wr.paymentTerms,
          valorTarifa: wr.tariffValue,
          valorCotizado: wr.quotedValue,
          observacionesCotizacion: wr.quoteObservations,
          programacion: {
            pendienteDeProgramacion: wr.pendienteDeProgramacion,
            vehiculos: wr.services
              .filter((service) => service.status !== 'CANCELADO')
              .map((service) => ({
                numero: service.requestSequence,
                placa: service.vehiclePlate,
                conductor: service.driverName,
                fecha: service.serviceDate,
                hora: service.pickupTime,
                estado: service.status,
              })),
          },
          carteraPendiente: wr.carteraHasOverdue,
          carteraRevisadaEl: wr.carteraCheckedAt,
          documentosPendientes: wr.docsPendientes,
          observaciones: wr.observations,
          estadoCambiadoEl: wr.statusChangedAt,
          estadoCambiadoPor: wr.statusChangedByName,
          fechaSolicitud: wr.submittedAt,
        };
      },
    },
    {
      name: 'listar_catalogos_solicitud',
      description:
        'Devuelve los catálogos necesarios para crear o interpretar una solicitud de residuos: tipos de documento, unidades de medida, frecuencias de recolección, tipos de vehículo y documentos requeridos, cada uno con su id, código y nombre. Los tipos de residuo no se incluyen porque son muchos: búscalos con buscar_tipos_residuo. Requiere el permiso wasteRequest:read.',
      parameters: null,
      execute: async (_args, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['read'],
        });
        const catalogs = await this.catalogsService.forOrganization(
          ctx.organizationId,
        );
        return Object.fromEntries(
          Object.entries(catalogs).map(([key, parameters]) => [
            key,
            (parameters as { id: string; code: string; name: string }[]).map(
              (p) => ({
                id: p.id,
                codigo: p.code,
                nombre: p.name,
              }),
            ),
          ]),
        );
      },
    },
    {
      name: 'buscar_tipos_residuo',
      description:
        'Busca tipos de residuo activos de la organización por texto en código o nombre y devuelve una página con id, código, nombre y total. Úsala para resolver el tipoResiduoId antes de crear una solicitud. Requiere el permiso wasteRequest:read. Parámetros opcionales: busqueda, limite y desplazamiento.',
      parameters: {
        type: 'object',
        properties: {
          busqueda: {
            type: 'string',
            description: 'Texto a buscar en el código o el nombre del residuo',
          },
          limite: {
            type: 'number',
            description: 'Cantidad máxima de resultados (por defecto 20)',
          },
          desplazamiento: {
            type: 'number',
            description: 'Cantidad de resultados a omitir para paginar',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { busqueda?: string; limite?: number; desplazamiento?: number },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['read'],
        });
        const limit = Math.min(Math.max(Math.trunc(args.limite ?? 20), 1), 50);
        const offset = Math.max(Math.trunc(args.desplazamiento ?? 0), 0);
        const result = await this.wasteTypesService.findAll(
          ctx.organizationId,
          {
            search: args.busqueda?.trim() || undefined,
            active: true,
            sort: 'name',
            limit,
            offset,
          },
        );
        const page = Array.isArray(result)
          ? { items: result, total: result.length }
          : result;
        return {
          total: page.total,
          tiposResiduo: page.items.map((wasteType) => ({
            id: wasteType.id,
            codigo: wasteType.code,
            nombre: wasteType.name,
          })),
        };
      },
    },
    {
      name: 'crear_solicitud',
      description:
        'Crea una solicitud interna de recolección de residuos para un cliente registrado y verificado en Siesa (resuelve su id con las herramientas de clientes). Requiere el permiso wasteRequest:create. Usa listar_catalogos_solicitud para resolver los ids de tipo de documento y unidad de medida, y buscar_tipos_residuo para el tipo de residuo, antes de llamarla. No sirve para clientes no verificados en Siesa ni cuando hay que adjuntar RUT: esos casos exigen el flujo de borrador con documentos desde la pantalla de solicitudes. Confirma todos los datos con el usuario antes de crearla.',
      parameters: {
        type: 'object',
        properties: {
          tipoDocumentoId: {
            type: 'string',
            description:
              'Id del parámetro de tipo de documento del solicitante',
          },
          clienteId: {
            type: 'string',
            description: 'Id del cliente al que pertenece la solicitud',
          },
          email: { type: 'string', description: 'Correo del solicitante' },
          telefono: { type: 'string', description: 'Teléfono del solicitante' },
          representanteLegal: {
            type: 'string',
            description:
              'Nombre del representante legal del cliente (el que trae la ficha del cliente si ya lo tiene)',
          },
          cedulaRepresentante: {
            type: 'string',
            description: 'Cédula del representante legal',
          },
          lugarExpedicionCedula: {
            type: 'string',
            description:
              'Lugar de expedición de la cédula del representante legal',
          },
          residuos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tipoResiduoId: {
                  type: 'string',
                  description:
                    'Id del tipo de residuo (usa buscar_tipos_residuo)',
                },
                cantidadAproximada: {
                  type: 'number',
                  description: 'Cantidad aproximada, mayor que cero',
                },
                unidadMedidaId: {
                  type: 'string',
                  description: 'Id del parámetro de unidad de medida',
                },
                tarifaResiduoId: {
                  type: 'string',
                  description:
                    'Id de la tarifa de residuo (usa listar_tarifas_residuo_cliente o listar_tarifas_residuo); debe corresponder al residuo y tratamiento',
                },
                tratamientoId: {
                  type: 'string',
                  description: 'Id del tratamiento',
                },
              },
              required: [
                'tipoResiduoId',
                'cantidadAproximada',
                'unidadMedidaId',
              ],
              additionalProperties: false,
            },
            description: 'Residuos incluidos en la solicitud, al menos uno',
          },
          requiereTransporte: {
            type: 'boolean',
            description:
              'Si true, son obligatorios direccion, departamento, ciudad, frecuenciaId, fechaInicio y diasRecoleccion',
          },
          direccion: {
            type: 'string',
            description: 'Dirección de recolección',
          },
          departamento: {
            type: 'string',
            description: 'Departamento de recolección',
          },
          ciudad: {
            type: 'string',
            description:
              'Ciudad de recolección, debe pertenecer al departamento indicado',
          },
          frecuenciaId: {
            type: 'string',
            description: 'Id del parámetro de frecuencia de recolección',
          },
          fechaInicio: {
            type: 'string',
            description: 'Fecha de inicio de recolección en formato AAAA-MM-DD',
          },
          diasRecoleccion: {
            type: 'array',
            items: { type: 'string' },
            description: 'Días de la semana para la recolección',
          },
          tipoVehiculoId: {
            type: 'string',
            description:
              'Id del tipo de vehículo (parámetro TIPO_VEHICULO, de listar_catalogos_solicitud); obligatorio si requiereTransporte',
          },
          viajes: {
            type: 'integer',
            description:
              'Cantidad de viajes; obligatoria si requiereTransporte y la organización no tiene el módulo Báscula',
          },
          configuracionEjesId: {
            type: 'string',
            description:
              'Id de la configuración de ejes del vehículo (de listar_tipos_vehiculo); obligatorio si requiereTransporte y la organización tiene el módulo Báscula, debe pertenecer al tipo de vehículo y define el peso máximo por viaje',
          },
          tarifaVehiculoId: {
            type: 'string',
            description:
              'Id de la tarifa de vehículo para el transporte, opcional; requiere requiereTransporte y tipoVehiculoId, y debe corresponder al tipo de vehículo',
          },
          observaciones: { type: 'string', description: 'Observaciones' },
          condicionPago: {
            type: 'string',
            enum: ['CONTADO', 'CREDITO'],
            description:
              'Condición de pago. Siempre hay que autorizar el estudio de crédito.',
          },
          autorizaEstudioCredito: {
            type: 'boolean',
            description:
              'Obligatorio en true: el cliente siempre debe autorizar el estudio de crédito',
          },
          aceptaTratamientoDatos: {
            type: 'boolean',
            description:
              'Debe ser true. Confirma explícitamente con el usuario que el solicitante aceptó el Tratamiento de Datos Personales antes de enviarlo.',
          },
        },
        required: [
          'tipoDocumentoId',
          'clienteId',
          'email',
          'telefono',
          'representanteLegal',
          'cedulaRepresentante',
          'lugarExpedicionCedula',
          'residuos',
          'aceptaTratamientoDatos',
        ],
        additionalProperties: false,
      },
      execute: async (
        args: {
          tipoDocumentoId: string;
          clienteId: string;
          email: string;
          telefono: string;
          representanteLegal: string;
          cedulaRepresentante: string;
          lugarExpedicionCedula: string;
          residuos: {
            tipoResiduoId: string;
            cantidadAproximada: number;
            unidadMedidaId: string;
            tarifaResiduoId?: string;
            tratamientoId?: string;
          }[];
          requiereTransporte?: boolean;
          direccion?: string;
          departamento?: string;
          ciudad?: string;
          frecuenciaId?: string;
          fechaInicio?: string;
          diasRecoleccion?: string[];
          tipoVehiculoId?: string;
          viajes?: number;
          configuracionEjesId?: string;
          tarifaVehiculoId?: string;
          observaciones?: string;
          condicionPago?: 'CONTADO' | 'CREDITO';
          autorizaEstudioCredito?: boolean;
          aceptaTratamientoDatos: boolean;
        },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['create'],
        });
        const legalRepresentative = args.representanteLegal?.trim();
        const legalRepresentativeDocument = args.cedulaRepresentante?.trim();
        const legalRepresentativeDocumentPlace =
          args.lugarExpedicionCedula?.trim();
        if (
          !legalRepresentative ||
          !legalRepresentativeDocument ||
          !legalRepresentativeDocumentPlace
        ) {
          return {
            error:
              'Faltan los datos del representante legal (nombre, cédula y lugar de expedición).',
          };
        }
        if (!args.aceptaTratamientoDatos) {
          return {
            error:
              'No se puede crear la solicitud sin la aceptación del Tratamiento de Datos Personales por parte del solicitante.',
          };
        }
        return this.wasteRequestsService.create(
          ctx.organizationId,
          'INTERNAL',
          args.clienteId,
          {
            requesterDocumentTypeId: args.tipoDocumentoId,
            requesterDocumentNumber: '-',
            requesterRut: null,
            requesterName: '-',
            requesterEmail: args.email,
            requesterPhone: args.telefono,
            legalRepresentative,
            legalRepresentativeDocument,
            legalRepresentativeDocumentPlace,
            isPublicUtility: false,
            nuapCode: null,
            contractType: null,
            generatorIds: [],
            items: args.residuos.map((r) => ({
              wasteTypeId: r.tipoResiduoId,
              approximateQuantity: r.cantidadAproximada,
              measurementUnitId: r.unidadMedidaId,
              tarifaResiduoId: r.tarifaResiduoId ?? null,
              treatmentId: r.tratamientoId ?? null,
              disposalSiteId: null,
            })),
            requiresTransport: args.requiereTransporte ?? false,
            vehicleTypeId: args.tipoVehiculoId ?? null,
            axleConfigurationId: args.configuracionEjesId ?? null,
            manualTrips: args.viajes ?? null,
            tarifaVehiculoId: args.tarifaVehiculoId ?? null,
            pickupAddress: args.direccion ?? null,
            pickupDepartment: args.departamento ?? null,
            pickupCity: args.ciudad ?? null,
            pickupLat: null,
            pickupLng: null,
            pickupFrequencyId: args.frecuenciaId ?? null,
            pickupStartDate: args.fechaInicio ?? null,
            pickupWeekdays: args.diasRecoleccion ?? [],
            observations: args.observaciones ?? null,
            dataProcessingAccepted: true,
            paymentTerms: args.condicionPago ?? 'CONTADO',
            creditStudyAuthorized: args.autorizaEstudioCredito ?? false,
          },
        );
      },
    },
    {
      name: 'cambiar_estado_solicitud',
      description:
        'Cambia el estado de una solicitud de residuos. Requiere el permiso wasteRequest:update. Transiciones válidas: PENDIENTE→(BLOQUEADA, PENDIENTE_COTIZACION, CERRADA, RECHAZADA), BLOQUEADA→(PENDIENTE_COTIZACION, PROGRAMADA solo con cliente verificado en Siesa, CERRADA, RECHAZADA), PENDIENTE_COTIZACION→(CERRADA, RECHAZADA), COTIZADA→(CERRADA, RECHAZADA), PROGRAMADA→(PENDIENTE_COTIZACION solo sin servicio programado, CERRADA, RECHAZADA), PENDIENTE_CREACION_SIESA→(CERRADA, RECHAZADA), RECHAZADA_CLIENTE→(PENDIENTE_COTIZACION para renegociar, RECHAZADA). CERRADA y RECHAZADA son finales. COTIZADA y PENDIENTE_CREACION_SIESA no son destinos manuales. El motivo es obligatorio en todo cambio salvo PENDIENTE→PENDIENTE_COTIZACION.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la solicitud' },
          estado: {
            type: 'string',
            enum: WASTE_REQUEST_STATUSES,
            description: 'Nuevo estado',
          },
          motivo: {
            type: 'string',
            description: 'Motivo del cambio de estado',
          },
        },
        required: ['id', 'estado'],
        additionalProperties: false,
      },
      execute: async (
        args: { id: string; estado: WasteRequestStatus; motivo?: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['update'],
        });
        return this.wasteRequestsService.changeStatus(
          args.id,
          ctx.organizationId,
          { status: args.estado, reason: args.motivo },
          this.actorId(ctx),
        );
      },
    },
    {
      name: 'revalidar_cliente_solicitud',
      description:
        'Vuelve a consultar en Siesa el cliente de una solicitud PENDIENTE_CREACION_SIESA: si ya está creado y al día pasa a pendiente de programación; con mora pasa a BLOQUEADA. Requiere el permiso wasteRequest:validateClient.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la solicitud' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['validateClient'],
        });
        return this.wasteRequestsService.revalidateClient(
          args.id,
          ctx.organizationId,
          this.actorId(ctx),
        );
      },
    },
    {
      name: 'decidir_cartera_solicitud',
      description:
        'Aprueba o rechaza una solicitud bloqueada por cartera pendiente. Requiere el permiso wasteRequest:decideCartera. APROBAR la pasa a PENDIENTE_COTIZACION; RECHAZAR la cierra como rechazada. El motivo es obligatorio. Confirma la decisión con el usuario antes de ejecutarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la solicitud' },
          decision: {
            type: 'string',
            enum: ['APROBAR', 'RECHAZAR'],
            description: 'Decisión sobre la cartera pendiente',
          },
          motivo: {
            type: 'string',
            description: 'Motivo de la decisión, obligatorio',
          },
        },
        required: ['id', 'decision', 'motivo'],
        additionalProperties: false,
      },
      execute: async (
        args: { id: string; decision: 'APROBAR' | 'RECHAZAR'; motivo: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['decideCartera'],
        });
        return this.wasteRequestsService.decideCartera(
          args.id,
          ctx.organizationId,
          { decision: args.decision, reason: args.motivo },
          this.actorId(ctx),
        );
      },
    },
    {
      name: 'exportar_solicitudes',
      description:
        'Genera el export CSV de solicitudes de residuos. Requiere el permiso wasteRequest:export. Devuelve una vista previa del CSV; si es muy largo se trunca, e indica al usuario que descargue el archivo completo desde la pantalla de solicitudes.',
      parameters: {
        type: 'object',
        properties: {
          estado: {
            type: 'string',
            enum: WASTE_REQUEST_STATUSES,
            description: 'Filtrar por estado',
          },
          busqueda: {
            type: 'string',
            description: 'Texto a buscar en folio, nombre o documento',
          },
        },
        additionalProperties: false,
      },
      execute: async (
        args: { estado?: WasteRequestStatus; busqueda?: string },
        ctx,
      ) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['export'],
        });
        const csv = await this.wasteRequestsService.exportCsv(
          ctx.organizationId,
          args.estado,
          args.busqueda,
        );
        const truncado = csv.length > CSV_PREVIEW_LIMIT;
        return {
          filas: Math.max(0, csv.split('\n').length - 1),
          truncado,
          csv: truncado ? csv.slice(0, CSV_PREVIEW_LIMIT) : csv,
        };
      },
    },
    {
      name: 'eliminar_solicitud',
      description:
        'Elimina una solicitud de residuos. Requiere el permiso wasteRequest:delete. Acción destructiva: confirma con el usuario antes de usarla.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Id de la solicitud a eliminar' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      execute: async (args: { id: string }, ctx) => {
        await this.permissionGate.require(ctx.headers, {
          wasteRequest: ['delete'],
        });
        return this.wasteRequestsService.remove(args.id, ctx.organizationId);
      },
    },
  ];

  all(): AiTool[] {
    return this.tools;
  }
}
