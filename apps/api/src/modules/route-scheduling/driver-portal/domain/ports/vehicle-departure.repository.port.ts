import type { VehicleDepartureSource } from '@repo/shared';
import type { RouteDepartureChecklist } from './route-departure.repository.port';

export const VEHICLE_DEPARTURE_REPOSITORY = Symbol(
  'VEHICLE_DEPARTURE_REPOSITORY',
);

export interface VehicleDeparture {
  id: string;
  organizationId: string;
  vehicleId: string;
  driverId: string;
  serviceDate: Date;
  departedAt: Date;
  lat: number | null;
  lng: number | null;
  checklist: RouteDepartureChecklist;
  source: VehicleDepartureSource;
  createdAt: Date;
}

export interface CreateVehicleDepartureInput {
  organizationId: string;
  vehicleId: string;
  driverId: string;
  serviceDate: Date;
  departedAt: Date;
  lat: number | null;
  lng: number | null;
  checklist: RouteDepartureChecklist;
  source: VehicleDepartureSource;
}

export class VehicleDepartureAlreadyExistsError extends Error {
  constructor() {
    super('Vehicle departure already exists for this date');
  }
}

export interface VehicleDepartureRepositoryPort {
  findForVehiclesOnDate(
    vehicleIds: string[],
    serviceDate: Date,
  ): Promise<VehicleDeparture[]>;
  create(input: CreateVehicleDepartureInput): Promise<VehicleDeparture>;
}
