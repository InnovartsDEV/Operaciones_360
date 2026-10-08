import type { DisposalTripStatus } from '@repo/shared';

export type { DisposalTripStatus };

export interface DisposalTripEntry {
  id: string;
  organizationId: string;
  tripId: string;
  scheduledServiceId: string;
  clientId: string | null;
  generatorName: string;
  generatorDocument: string | null;
  wasteTypeId: string;
  originId: string;
  treatmentId: string;
  disposalSiteId: string | null;
  manifestNumber: string | null;
  createdAt: Date;
}

export interface DisposalTrip {
  id: string;
  organizationId: string;
  vehicleId: string;
  plate: string;
  driverId: string | null;
  serviceDate: Date;
  tripNumber: number;
  ticketNumber: number | null;
  status: DisposalTripStatus;
  entryScaleId: string | null;
  entryWeight: number | null;
  entryAt: Date | null;
  entryByMemberId: string | null;
  exitScaleId: string | null;
  exitWeight: number | null;
  exitAt: Date | null;
  exitByMemberId: string | null;
  netWeight: number | null;
  observations: string | null;
  servedRequestsCount: number;
  dateReviewNeeded: boolean;
  createdAt: Date;
  updatedAt: Date;
  entries: DisposalTripEntry[];
}
