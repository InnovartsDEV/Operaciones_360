import type {
  ClientTariffGenerationSource,
  ClientTariffGenerationStatus,
  ClientTariffKind,
  TariffGenerationPending,
} from '@repo/shared';

export interface ClientTariffGeneration {
  id: string;
  organizationId: string;
  clientId: string;
  wasteRequestId: string;
  folio: string;
  cotizacionDocumentId: string | null;
  contratoDocumentId: string | null;
  contratoFirmadoDocumentId: string | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  status: ClientTariffGenerationStatus;
  pendientes: TariffGenerationPending[];
  source: ClientTariffGenerationSource;
  actorUserId: string | null;
  createdAt: Date;
}

export interface ClientTariffVersion {
  id: string;
  generacionId: string;
  organizationId: string;
  clientId: string;
  tipo: ClientTariffKind;
  tarifaResiduoId: string | null;
  tarifaVehiculoId: string | null;
  clienteTarifaResiduoId: string | null;
  clienteTarifaVehiculoId: string | null;
  wasteTypeId: string | null;
  tratamientoId: string | null;
  measurementUnitId: string | null;
  vehicleTypeId: string | null;
  valorLista: number | null;
  valorNegociado: number | null;
  valorAcordado: number;
  validFrom: Date;
  validUntil: Date | null;
  supersededAt: Date | null;
  supersededById: string | null;
  createdAt: Date;
}
