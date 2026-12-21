import {
  clientContactEmail,
  type ContractVehicle,
  type QuoteBreakdown,
  type QuoteContract,
  type SystemTemplateCode,
} from '@repo/shared';
import type { Client } from '../../../tms/clients/domain/entities/client.entity';
import type { WasteRequest } from './entities/waste-request.entity';

const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const PAYMENT_TERMS_LABEL: Record<WasteRequest['paymentTerms'], string> = {
  CONTADO: 'Anticipado',
  CREDITO: 'Crédito',
};

const MISSING_CLIENT_FIELD_LABELS = {
  address: 'dirección',
  phone: 'teléfono',
  email: 'correo electrónico',
} as const;

export type QuotePayloadContext = {
  wasteRequest: WasteRequest;
  client: Client;
  breakdown: QuoteBreakdown;
  today: string;
  contract: QuoteContract;
  billingUnitNames: (string | null)[];
  quoteNumber: string | null;
};

export type QuotePayloadBuilder = (
  context: QuotePayloadContext,
) => Record<string, unknown>;

const present = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

export function missingClientContractFields(client: Client): string[] {
  const missing: string[] = [];
  if (!present(client.address))
    missing.push(MISSING_CLIENT_FIELD_LABELS.address);
  if (!present(client.phone)) missing.push(MISSING_CLIENT_FIELD_LABELS.phone);
  if (!clientContactEmail(client))
    missing.push(MISSING_CLIENT_FIELD_LABELS.email);
  return missing;
}

export function missingWasteRequestContractFields(
  wasteRequest: WasteRequest,
  code: SystemTemplateCode,
): string[] {
  if (
    (code === 'CONTRATO_PAB' || code === 'CONTRATO_CICLO_COMPLETO') &&
    (code !== 'CONTRATO_PAB' || wasteRequest.requiresTransport) &&
    !present(wasteRequest.pickupAddress)
  ) {
    return ['dirección de recolección de la solicitud'];
  }
  return [];
}

export function signatureDate(today: string) {
  const [year, month, day] = today.split('-').map(Number);
  return { dia: day, mes: MONTHS_ES[month - 1], anio: String(year) };
}

function quoteItems(context: QuotePayloadContext) {
  const { breakdown, billingUnitNames } = context;
  const items = breakdown.items.map((item, index) => {
    const unitValue = item.unitValue ?? 0;
    const lineValue = item.lineValue ?? 0;
    const hasBilling = item.unitValue !== null && item.unitValue > 0;
    return {
      descripcion: item.treatmentName
        ? `${item.wasteTypeName} - ${item.treatmentName}`
        : item.wasteTypeName,
      unidad: (hasBilling && billingUnitNames[index]) || item.unitName,
      cantidad: hasBilling ? round(lineValue / unitValue, 4) : item.quantity,
      valorUnitario: unitValue,
      subtotal: lineValue,
    };
  });
  if (breakdown.transportValue !== null && breakdown.tripsCount !== null) {
    items.push({
      descripcion: 'Transporte',
      unidad: 'Viaje',
      cantidad: breakdown.tripsCount,
      valorUnitario: breakdown.vehicleTariffValue ?? 0,
      subtotal: breakdown.transportValue,
    });
  }
  return items;
}

function buildQuotePayload(context: QuotePayloadContext) {
  const { wasteRequest, client, breakdown } = context;
  const subtotal = breakdown.quotedValue ?? breakdown.total ?? 0;
  const impuestos = breakdown.vatValue ?? 0;
  const comments = present(wasteRequest.quoteObservations);
  return {
    fecha: context.today,
    cliente: { nombre: client.name },
    solicitante: {
      nombre: wasteRequest.requesterName,
      correo: wasteRequest.requesterEmail,
    },
    items: quoteItems(context),
    subtotal,
    porcentajeIva: breakdown.vatRate ?? 0,
    impuestos,
    total: round(subtotal + impuestos),
    ...(comments ? { comentarios: comments } : {}),
    formaPago: PAYMENT_TERMS_LABEL[wasteRequest.paymentTerms],
  };
}

function buildContractBase(context: QuotePayloadContext) {
  const { wasteRequest, client, contract } = context;
  return {
    cliente: {
      nombre: client.name,
      nit: client.document,
      representanteLegal: contract.legalRepresentative,
      representanteCedula: contract.legalRepresentativeDocument,
      representanteCedulaLugar: contract.legalRepresentativeDocumentPlace,
      direccion: present(client.address) ?? '',
      telefono: present(client.phone) ?? '',
      correo: clientContactEmail(client) ?? '',
    },
    valorContrato: round(
      (wasteRequest.quotedValue ?? 0) + (wasteRequest.quoteVatValue ?? 0),
    ),
    duracionMeses: contract.durationMonths,
    fechaInicio: contract.startDate,
    fechaTerminacion: contract.endDate,
    numeroPropuesta: context.quoteNumber ?? '',
    firma: signatureDate(context.today),
  };
}

const toTemplateVehicle = (vehicle: ContractVehicle) => {
  if (
    vehicle.nombres !== undefined ||
    vehicle.apellidos !== undefined ||
    vehicle.identificacion !== undefined
  ) {
    return {
      nombres: vehicle.nombres,
      apellidos: vehicle.apellidos,
      identificacion: vehicle.identificacion,
      plate: vehicle.plate,
    };
  }
  return {
    placa: vehicle.plate,
    conductor: vehicle.driver,
    ...(present(vehicle.vehicleType)
      ? { tipoVehiculo: vehicle.vehicleType }
      : {}),
    ...(present(vehicle.driverDocument)
      ? { cedulaConductor: vehicle.driverDocument }
      : {}),
    ...(present(vehicle.arl) ? { arl: vehicle.arl } : {}),
  };
};

export const QUOTE_TEMPLATE_PAYLOAD_BUILDERS: Record<
  SystemTemplateCode,
  QuotePayloadBuilder
> = {
  COTIZACION_PAB: buildQuotePayload,
  CONTRATO_PAB: (context) => {
    const vehicles = context.contract.vehicles ?? [];
    return {
      ...buildContractBase(context),
      direccionRecoleccion:
        present(context.wasteRequest.pickupAddress) ??
        present(context.client.address) ??
        '',
      ...(vehicles.length > 0
        ? { vehiculos: vehicles.map(toTemplateVehicle) }
        : {}),
    };
  },
  CONTRATO_DISPOSICION_FINAL: (context) => {
    const vehicles = context.contract.vehicles ?? [];
    return {
      ...buildContractBase(context),
      ...(vehicles.length > 0
        ? { vehiculos: vehicles.map(toTemplateVehicle) }
        : {}),
    };
  },
  CONTRATO_CICLO_COMPLETO: (context) => ({
    ...buildContractBase(context),
    direccionRecoleccion:
      present(context.wasteRequest.pickupAddress) ?? '',
  }),
};
