export type ScheduledServiceExecutionResult =
  | 'EJECUTADO'
  | 'PARCIAL'
  | 'NO_EJECUTADO';

export interface ScheduledServiceDischarge {
  id: string;
  wasteTypeId: string;
  quantity: number;
}

export interface ScheduledServiceResult {
  id: string;
  organizationId: string;
  scheduledServiceId: string;
  executionResult: ScheduledServiceExecutionResult;
  servicesAttendedCount: number;
  recordedAt: Date;
  recordedByMemberId: string | null;
  createdAt: Date;
  discharges: ScheduledServiceDischarge[];
}
