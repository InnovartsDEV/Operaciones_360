import type { RouteExclusion } from '../entities/scheduled-service.entity';

export const ROUTE_EXCLUSION_REPOSITORY = Symbol('ROUTE_EXCLUSION_REPOSITORY');

export interface RouteExclusionToCreate {
  organizationId: string;
  fixedRouteStopId: string;
  date: Date;
  reason?: string | null;
}

export interface RouteExclusionRepositoryPort {
  create(data: RouteExclusionToCreate): Promise<RouteExclusion>;
  existsForStopAndDate(fixedRouteStopId: string, date: Date): Promise<boolean>;
  findExcludedStopIds(date: Date): Promise<string[]>;
}
