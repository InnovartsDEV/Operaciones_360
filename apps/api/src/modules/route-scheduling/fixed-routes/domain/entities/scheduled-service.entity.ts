export interface ScheduledService {
  id: string;
  organizationId: string;
  fixedRouteId: string;
  fixedRouteStopId: string;
  vehicleId: string;
  clientId: string;
  serviceDate: Date;
  createdAt: Date;
}

export interface RouteExclusion {
  id: string;
  organizationId: string;
  fixedRouteStopId: string;
  date: Date;
  reason: string | null;
  createdAt: Date;
}
