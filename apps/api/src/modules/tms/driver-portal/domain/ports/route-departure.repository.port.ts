import type { DepartureChecklistKey } from '@repo/shared';

export const ROUTE_DEPARTURE_REPOSITORY = Symbol('ROUTE_DEPARTURE_REPOSITORY');

export interface RouteDepartureCrewSnapshot {
  id: string;
  name: string;
  documentNumber: string;
  role: string | null;
}

export type RouteDepartureChecklist = Record<DepartureChecklistKey, boolean>;

export interface RouteDeparture {
  id: string;
  organizationId: string;
  fixedRouteId: string;
  vehicleId: string;
  driverId: string;
  serviceDate: Date;
  departedAt: Date;
  lat: number | null;
  lng: number | null;
  crew: RouteDepartureCrewSnapshot[];
  checklist: RouteDepartureChecklist;
  createdAt: Date;
}

export interface StartRouteDepartureInput {
  organizationId: string;
  fixedRouteId: string;
  vehicleId: string;
  driverId: string;
  serviceDate: Date;
  departedAt: Date;
  lat: number | null;
  lng: number | null;
  crew: RouteDepartureCrewSnapshot[];
  checklist: RouteDepartureChecklist;
  serviceIdsToConfirm: string[];
  registerVehicleDeparture: boolean;
}

export class RouteDepartureAlreadyExistsError extends Error {
  constructor() {
    super('Route departure already exists for this date');
  }
}

export interface RouteDepartureRepositoryPort {
  findForRoutesOnDate(
    fixedRouteIds: string[],
    serviceDate: Date,
  ): Promise<RouteDeparture[]>;
  startRoute(input: StartRouteDepartureInput): Promise<RouteDeparture>;
}
