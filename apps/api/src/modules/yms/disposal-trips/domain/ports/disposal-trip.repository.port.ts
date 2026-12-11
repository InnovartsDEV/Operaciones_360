import type {
  CodeNameRef,
  MeasurementUnitLike,
  NetWeightMethod,
  WasteTypeFlags,
} from '@repo/shared';
import type {
  DeclaredKgSource,
  DisposalTrip,
  DisposalTripStatus,
  DisposalUnloadSource,
} from '../entities/disposal-trip.entity';

export const DISPOSAL_TRIP_REPOSITORY = Symbol('DISPOSAL_TRIP_REPOSITORY');

export class DisposalTripConflictError extends Error {}

export interface WeighingVehicleRecord {
  id: string;
  plate: string;
  name: string | null;
  requiresExitWeighing: boolean;
  tareWeight: number | null;
}

export interface PlateVehicleRecord {
  id: string;
  plate: string;
  name: string | null;
  requiresExitWeighing: boolean;
  tareWeight: number | null;
  isActive: boolean;
  vehicleTypeId: string | null;
}

export interface WeighingScaleRecord {
  id: string;
  maxCapacity: number | null;
  active: boolean;
}

export interface CatalogItemRecord {
  id: string;
  name: string;
}

export interface AwaitingTripVehicle {
  organizationId: string;
  vehicleId: string;
  serviceDate: Date;
}

export interface TakeOpenTripInput {
  organizationId: string;
  vehicleId: string;
  plate: string;
  serviceDate: Date;
  driverId: string | null;
}

export interface DisposalTripEntryToCreate {
  scheduledServiceId: string;
  clientId: string | null;
  generatorId: string | null;
  generatorName: string;
  generatorDocument: string | null;
  wasteTypeId: string;
  originId: string | null;
  originAddress: string | null;
  treatmentId: string;
  disposalSiteId: string;
  manifestNumber: string | null;
  declaredKg: number;
  declaredKgSource: DeclaredKgSource;
}

export interface RegisterTripEntryInput {
  tripId: string;
  organizationId: string;
  serviceIds: string[];
  scaleId: string;
  weight: number;
  entryAt: Date;
  memberId: string | null;
  observations: string | null;
  servedRequestsCount: number;
  entries: DisposalTripEntryToCreate[];
  tareWeight: number | null;
  netWeight: number | null;
  netWeightMethod: NetWeightMethod;
  finalizeWithoutUnload: boolean;
}

export interface RegisterTripExitInput {
  tripId: string;
  vehicleId: string;
  organizationId: string;
  scaleId: string;
  weight: number;
  netWeight: number;
  exitAt: Date;
  dateReviewNeeded: boolean;
  memberId: string | null;
  observations: string | null;
  autoUnload: boolean;
}

export interface ConfirmTripUnloadInput {
  tripId: string;
  organizationId: string;
  unloadedAt: Date;
  source: DisposalUnloadSource;
  driverId: string | null;
  memberId: string | null;
  lat: number | null;
  lng: number | null;
  finalize: boolean;
}

export interface AdjustTripAllocationInput {
  organizationId: string;
  tripId: string;
  expectedUpdatedAt: Date;
  entries: { entryId: string; allocatedNetWeight: number }[];
}

export interface DisposalTripListFilter {
  organizationId: string;
  serviceDate: Date;
  includeOpen: boolean;
  exitedFrom?: Date;
  exitedTo?: Date;
  status?: DisposalTripStatus;
  plate?: string;
}

export interface DisposalTripRepositoryPort {
  findById(organizationId: string, id: string): Promise<DisposalTrip | null>;
  findFinalizedByScheduledService(
    organizationId: string,
    scheduledServiceId: string,
  ): Promise<DisposalTrip | null>;
  findWeighedByScheduledService(
    organizationId: string,
    scheduledServiceId: string,
  ): Promise<DisposalTrip | null>;
  findMany(filter: DisposalTripListFilter): Promise<DisposalTrip[]>;
  findFinalizedInRange(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<DisposalTrip[]>;
  findVehicleTypeIds(
    organizationId: string,
    vehicleIds: string[],
  ): Promise<Record<string, string | null>>;
  findTreatmentNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>>;
  findDischargeConsecutives(
    organizationId: string,
    scheduledServiceIds: string[],
  ): Promise<Record<string, number>>;
  findVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<WeighingVehicleRecord | null>;
  findVehicleByPlate(
    organizationId: string,
    plate: string,
  ): Promise<PlateVehicleRecord | null>;
  findAssignedDriverIds(
    organizationId: string,
    vehicleId: string,
  ): Promise<string[]>;
  findOpenTripByVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<DisposalTrip | null>;
  findLastFinalizedTrip(
    organizationId: string,
    vehicleId: string,
  ): Promise<DisposalTrip | null>;
  findRecentTripsByVehicle(
    organizationId: string,
    vehicleId: string,
    take: number,
  ): Promise<DisposalTrip[]>;
  findVehiclesAwaitingTrip(): Promise<AwaitingTripVehicle[]>;
  findHazardousWasteTypeIds(
    organizationId: string,
    ids: string[],
  ): Promise<string[]>;
  findWasteTypeFlags(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, WasteTypeFlags>>;
  takeOpenTrip(input: TakeOpenTripInput): Promise<DisposalTrip | null>;
  findScale(
    organizationId: string,
    scaleId: string,
  ): Promise<WeighingScaleRecord | null>;
  findMemberId(organizationId: string, userId: string): Promise<string | null>;
  findParameterNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>>;
  findDisposalSites(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, CodeNameRef>>;
  findDisposalSiteUnloadFlags(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, boolean>>;
  findMeasurementUnits(
    organizationId: string,
    ids: string[],
  ): Promise<MeasurementUnitLike[]>;
  findOrigins(organizationId: string): Promise<CatalogItemRecord[]>;
  findDriverNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>>;
  registerEntry(input: RegisterTripEntryInput): Promise<DisposalTrip>;
  registerExit(input: RegisterTripExitInput): Promise<DisposalTrip>;
  confirmUnload(input: ConfirmTripUnloadInput): Promise<DisposalTrip | null>;
  adjustAllocation(input: AdjustTripAllocationInput): Promise<DisposalTrip>;
  ensureTicketNumber(organizationId: string, tripId: string): Promise<number>;
}
