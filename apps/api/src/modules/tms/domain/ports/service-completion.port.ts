export const SERVICE_COMPLETION_PORT = Symbol('SERVICE_COMPLETION_PORT');

export type ServiceCompletionReason =
  | 'SALIDA_BASCULA'
  | 'DESCARGA_SIN_PESAJE_SALIDA'
  | 'INGRESO_TARA_SIN_DESCARGA'
  | 'AJUSTE_REPARTO'
  | 'REGISTRO_CONDUCTOR'
  | 'CIERRE_MANUAL';

export interface ServicesCompleted {
  organizationId: string;
  serviceIds: string[];
  tripId: string | null;
  ticketNumber: number | null;
  reason: ServiceCompletionReason;
}

export interface ServiceCompletionPort {
  onServicesCompleted(completion: ServicesCompleted): Promise<void>;
}
