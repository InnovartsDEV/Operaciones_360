export type ScheduledServiceExecutionResult =
  | 'EJECUTADO'
  | 'PARCIAL'
  | 'NO_EJECUTADO';

export interface ScheduledServiceDischarge {
  id: string;
  consecutive: number;
  wasteTypeId: string;
  quantity: number;
  measurementUnitId: string | null;
}

export interface ScheduledServiceResultPhoto {
  id: string;
  storagePath: string;
  mimeType: string;
  position: number;
}

export interface ScheduledServiceResult {
  id: string;
  organizationId: string;
  scheduledServiceId: string;
  executionResult: ScheduledServiceExecutionResult;
  servicesAttendedCount: number;
  manifestNumber: string | null;
  receivedByName: string | null;
  receivedByDocument: string | null;
  recordedAt: Date;
  recordedByMemberId: string | null;
  createdAt: Date;
  discharges: ScheduledServiceDischarge[];
  photos: ScheduledServiceResultPhoto[];
  signature: ScheduledServiceResultPhoto | null;
}
