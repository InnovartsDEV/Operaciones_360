import type {
  DisposalTripTicketStage,
  ResolvedTicketHeader,
} from '@repo/shared';

export type { DisposalTripTicketStage };

export interface TicketData {
  header: ResolvedTicketHeader;
  stage: DisposalTripTicketStage;
  ticketNumber: string;
  client: string;
  nit: string;
  generator: string;
  plate: string;
  firstWeightAt: string;
  secondWeightAtLabel: string;
  secondWeightAt: string;
  firstWeight: string;
  secondWeightLabel: string;
  secondWeight: string;
  netWeight: string;
  netWeightMethod: string;
  allocation: string;
  vehicleType: string;
  capacity: string;
  driver: string;
  product: string;
  entryType: string;
  origin: string;
  destination: string;
  note: string;
  verificationUrl: string;
}
