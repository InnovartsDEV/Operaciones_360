import {
  TARIFF_GENERATION_PENDING_MESSAGE,
  type TariffGenerationPending,
  type TariffGenerationPendingCode,
} from '@repo/shared';
import type {
  WasteRequest,
  WasteRequestItem,
} from './entities/waste-request.entity';

export type TariffGenerationRequest = Pick<
  WasteRequest,
  | 'requiresTransport'
  | 'tarifaVehiculoId'
  | 'vehicleTariffValue'
  | 'listVehicleTariffValue'
> & {
  items: Pick<
    WasteRequestItem,
    'id' | 'wasteType' | 'tarifaResiduoId' | 'tariffValue' | 'listTariffValue'
  >[];
};

export type TariffGenerationCheck =
  | {
      mode: 'quote';
      unavailableTarifaResiduoIds: ReadonlySet<string>;
      unavailableTarifaVehiculoIds: ReadonlySet<string>;
    }
  | {
      mode: 'acceptance';
      hasCotizacion: boolean;
      hasContrato: boolean;
      hasContratoFirmado: boolean;
      contractStartDate: Date | null;
      contractEndDate: Date | null;
    };

export type TariffGenerationValues = {
  valorLista: number | null;
  valorNegociado: number | null;
  valorAcordado: number;
};

export type TariffGenerationResiduo = TariffGenerationValues & {
  tarifaResiduoId: string;
  itemIds: string[];
};

export type TariffGenerationVehiculo = TariffGenerationValues & {
  tarifaVehiculoId: string;
};

export type TariffGenerationResult = {
  pendientes: TariffGenerationPending[];
  residuos: TariffGenerationResiduo[];
  vehiculo: TariffGenerationVehiculo | null;
};

function isAgreedValue(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function valuesOf(agreed: number, list: number | null): TariffGenerationValues {
  return {
    valorLista: list,
    valorNegociado: list !== null && agreed === list ? null : agreed,
    valorAcordado: agreed,
  };
}

function pending(
  code: TariffGenerationPendingCode,
  itemId: string | null = null,
  subject: string | null = null,
): TariffGenerationPending {
  const message = TARIFF_GENERATION_PENDING_MESSAGE[code];
  return {
    code,
    itemId,
    message: subject ? `${subject}: ${message}` : message,
  };
}

function hasValidContractDates(start: Date | null, end: Date | null) {
  return !!start && !!end && end.getTime() >= start.getTime();
}

export function validateTariffGeneration(
  request: TariffGenerationRequest,
  check: TariffGenerationCheck,
): TariffGenerationResult {
  const pendientes: TariffGenerationPending[] = [];
  const residuos = new Map<string, TariffGenerationResiduo>();

  for (const item of request.items) {
    const subject = item.wasteType?.name ?? null;
    if (!item.tarifaResiduoId || !isAgreedValue(item.tariffValue)) {
      pendientes.push(pending('ITEM_SIN_TARIFA', item.id, subject));
      continue;
    }
    if (
      check.mode === 'quote' &&
      check.unavailableTarifaResiduoIds.has(item.tarifaResiduoId)
    ) {
      pendientes.push(
        pending('TARIFA_RESIDUO_NO_DISPONIBLE', item.id, subject),
      );
      continue;
    }
    const existing = residuos.get(item.tarifaResiduoId);
    if (existing) {
      existing.itemIds.push(item.id);
      continue;
    }
    residuos.set(item.tarifaResiduoId, {
      tarifaResiduoId: item.tarifaResiduoId,
      itemIds: [item.id],
      ...valuesOf(item.tariffValue, item.listTariffValue),
    });
  }

  let vehiculo: TariffGenerationVehiculo | null = null;
  const tarifaVehiculoId = request.tarifaVehiculoId;
  const vehicleValue = request.vehicleTariffValue;
  if (!tarifaVehiculoId || !isAgreedValue(vehicleValue)) {
    if (request.requiresTransport) {
      pendientes.push(pending('TRANSPORTE_SIN_TARIFA'));
    }
  } else if (
    check.mode === 'quote' &&
    check.unavailableTarifaVehiculoIds.has(tarifaVehiculoId)
  ) {
    pendientes.push(pending('TARIFA_VEHICULO_NO_DISPONIBLE'));
  } else {
    vehiculo = {
      tarifaVehiculoId,
      ...valuesOf(vehicleValue, request.listVehicleTariffValue),
    };
  }

  if (check.mode === 'acceptance') {
    if (!check.hasCotizacion) pendientes.push(pending('SIN_COTIZACION'));
    if (!check.hasContrato) pendientes.push(pending('SIN_CONTRATO'));
    if (!check.hasContratoFirmado) {
      pendientes.push(pending('SIN_CONTRATO_FIRMADO'));
    }
    if (
      !hasValidContractDates(check.contractStartDate, check.contractEndDate)
    ) {
      pendientes.push(pending('SIN_VIGENCIA_CONTRATO'));
    }
  }

  return { pendientes, residuos: [...residuos.values()], vehiculo };
}
