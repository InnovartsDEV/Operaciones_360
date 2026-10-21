import type {
  FixedRoute,
  FixedRouteStop,
} from '../entities/fixed-route.entity';

export const FIXED_ROUTE_REPOSITORY = Symbol('FIXED_ROUTE_REPOSITORY');

export interface FixedRouteFilters {
  vehicleId?: string;
  weekday?: string;
  driverId?: string;
  search?: string;
  clientIds?: string[];
}

export interface FixedRouteStopInput {
  clientId: string;
  lat?: number | null;
  lng?: number | null;
  address?: string | null;
  wasteTypeIds: string[];
}

export interface CrewMemberInput {
  name: string;
  documentNumber: string;
  role?: string | null;
  email?: string | null;
}

export interface FixedRouteToCreate {
  vehicleId: string;
  driverId: string;
  disposalSiteId?: string | null;
  zoneId?: string | null;
  name?: string | null;
  weekdays: string[];
  startDate?: string | null;
  endDate?: string | null;
  stops: FixedRouteStopInput[];
  crew: CrewMemberInput[];
}

export interface FixedRouteToUpdate {
  vehicleId?: string;
  driverId?: string;
  disposalSiteId?: string | null;
  zoneId?: string | null;
  name?: string | null;
  weekdays?: string[];
  startDate?: string | null;
  endDate?: string | null;
}

export class FixedRouteStopHasHistoryError extends Error {
  constructor() {
    super('La parada tiene historial y no se puede eliminar.');
  }
}

export interface FixedRouteRepositoryPort {
  findStopIdsWithHistory(stopIds: string[]): Promise<string[]>;
  create(organizationId: string, dto: FixedRouteToCreate): Promise<FixedRoute>;
  findAll(
    organizationId: string,
    filters: FixedRouteFilters,
  ): Promise<FixedRoute[]>;
  findById(id: string): Promise<FixedRoute | null>;
  findActiveByWeekday(
    organizationId: string,
    weekday: string,
    date: Date,
  ): Promise<FixedRoute[]>;
  findStopById(stopId: string): Promise<FixedRouteStop | null>;
  findStopsByIds(stopIds: string[]): Promise<FixedRouteStop[]>;
  findByIds(routeIds: string[]): Promise<FixedRoute[]>;
  update(id: string, dto: FixedRouteToUpdate): Promise<FixedRoute>;
  replaceStops(
    fixedRouteId: string,
    stops: FixedRouteStopInput[],
  ): Promise<FixedRoute>;
  replaceCrew(
    fixedRouteId: string,
    crew: CrewMemberInput[],
  ): Promise<FixedRoute>;
  setActive(id: string, isActive: boolean): Promise<FixedRoute>;
  remove(id: string): Promise<FixedRoute>;
}
