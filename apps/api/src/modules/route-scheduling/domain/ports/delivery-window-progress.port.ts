import type { DeliveryWindowProgress } from '@repo/shared';

export const DELIVERY_WINDOW_PROGRESS_PORT = Symbol(
  'DELIVERY_WINDOW_PROGRESS_PORT',
);

export interface DeliveryWindowProgressPort {
  findProgress(
    organizationId: string,
    externalRequestId: string,
  ): Promise<DeliveryWindowProgress | null>;
}
