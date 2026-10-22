import type { DisposalTripTicketStage } from '@repo/shared';

export type { DisposalTripTicketStage };

export interface TicketData {
  stage: DisposalTripTicketStage;
  ticketNumber: string;
  client: string;
  nit: string;
  generator: string;
  plate: string;
  firstWeightAt: string;
  secondWeightAt: string;
  firstWeight: string;
  secondWeight: string;
  netWeight: string;
  vehicleType: string;
  capacity: string;
  driver: string;
  product: string;
  origin: string;
  destination: string;
  note: string;
  verificationUrl: string;
}
