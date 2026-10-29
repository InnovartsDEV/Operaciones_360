import type { ScheduleExpectedWaste } from '@repo/shared';

export const SERVICE_WASTE_DETAIL_PORT = Symbol('SERVICE_WASTE_DETAIL_PORT');

export interface ServiceWasteDetailPort {
  findExpectedWaste(
    organizationId: string,
    externalRequestId: string,
  ): Promise<ScheduleExpectedWaste[]>;
}
