import type {
  ScheduledServiceExecutionResult,
  ScheduledServiceResult,
} from '../entities/scheduled-service-result.entity';

export const SCHEDULED_SERVICE_RESULT_REPOSITORY = Symbol(
  'SCHEDULED_SERVICE_RESULT_REPOSITORY',
);

export interface RecordScheduledServiceResultInput {
  organizationId: string;
  scheduledServiceId: string;
  executionResult: ScheduledServiceExecutionResult;
  servicesAttendedCount: number;
  discharges: {
    wasteTypeId: string;
    quantity: number;
    measurementUnitId?: string | null;
  }[];
  recordedByUserId: string | null;
  manifestNumber?: string | null;
  photoStoragePath?: string | null;
  photoMimeType?: string | null;
}

export interface ScheduledServiceResultRepositoryPort {
  findByScheduledServiceId(
    scheduledServiceId: string,
  ): Promise<ScheduledServiceResult | null>;
  upsert(
    input: RecordScheduledServiceResultInput,
  ): Promise<ScheduledServiceResult>;
}
