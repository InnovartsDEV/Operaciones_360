import type { TicketSettings } from '@repo/shared';

export const TICKET_PREVIEW_PORT = Symbol('TICKET_PREVIEW_PORT');

export interface TicketPreviewPort {
  render(organizationId: string, settings: TicketSettings): Promise<Buffer>;
}
