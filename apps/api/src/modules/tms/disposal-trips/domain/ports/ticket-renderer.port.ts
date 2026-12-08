import type { TicketData } from '../ticket/ticket-data';

export const TICKET_RENDERER_PORT = Symbol('TICKET_RENDERER_PORT');

export interface TicketRendererPort {
  render(data: TicketData): Promise<Buffer>;
}
