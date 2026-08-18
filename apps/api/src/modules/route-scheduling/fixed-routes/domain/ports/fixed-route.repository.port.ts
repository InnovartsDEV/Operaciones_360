import type {
  FixedRoute,
  FixedRouteStop,
} from '../entities/fixed-route.entity';

export const FIXED_ROUTE_REPOSITORY = Symbol('FIXED_ROUTE_REPOSITORY');

export interface FixedRouteFilters {
  vehicleId?: string;
  weekday?: string;
}

export interface FixedRouteStopInput {
  clientId: string;
  lat?: number | null;
  lng?: number | null;
}

export interface FixedRouteToCreate {
  vehicleId: string;
  disposalSiteId?: string | null;
  name?: string | null;
  weekdays: string[];
  stops: FixedRouteStopInput[];
}

export interface FixedRouteToUpdate {
  vehicleId?: string;
  disposalSiteId?: string | null;
  name?: string | null;
  weekdays?: string[];
}

export interface FixedRouteRepositoryPort {
  create(organizationId: string, dto: FixedRouteToCreate): Promise<FixedRoute>;
  findAll(
    organizationId: string,
    filters: FixedRouteFilters,
  ): Promise<FixedRoute[]>;
  findById(id: string): Promise<FixedRoute | null>;
  findActiveByWeekday(
    organizationId: string,
    weekday: string,
  ): Promise<FixedRoute[]>;
  findStopById(stopId: string): Promise<FixedRouteStop | null>;
  update(id: string, dto: FixedRouteToUpdate): Promise<FixedRoute>;
  replaceStops(
    fixedRouteId: string,
    stops: FixedRouteStopInput[],
  ): Promise<FixedRoute>;
  setActive(id: string, isActive: boolean): Promise<FixedRoute>;
  remove(id: string): Promise<FixedRoute>;
}
