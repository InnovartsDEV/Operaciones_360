import type { NetWeightMethod } from '@repo/shared';
import type {
  DeclaredKgSource,
  DisposalTripStatus,
  DisposalUnloadSource,
} from '@repo/shared';

export type { DeclaredKgSource, DisposalTripStatus, DisposalUnloadSource };

export interface DisposalTripEntry {
  id: string;
  organizationId: string;
  tripId: string;
  scheduledServiceId: string;
  clientId: string | null;
  generatorName: string;
  generatorDocument: string | null;
  wasteTypeId: string;
  originId: string | null;
  originAddress: string | null;
  treatmentId: string;
  disposalSiteId: string | null;
  disposalSiteRequiresUnloadConfirmation: boolean | null;
  manifestNumber: string | null;
  declaredKg: number | null;
  declaredKgSource: DeclaredKgSource | null;
  allocatedNetWeight: number | null;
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
  tareWeight: number | null;
  netWeightMethod: NetWeightMethod | null;
  unloadedAt: Date | null;
  unloadedSource: DisposalUnloadSource | null;
  unloadedByDriverId: string | null;
  unloadedByMemberId: string | null;
  observations: string | null;
  servedRequestsCount: number;
  dateReviewNeeded: boolean;
  createdAt: Date;
  updatedAt: Date;
  entries: DisposalTripEntry[];
}
