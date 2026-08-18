export interface FixedRouteStop {
  id: string;
  fixedRouteId: string;
  clientId: string;
  createdAt: Date;
}

export interface FixedRoute {
  id: string;
  organizationId: string;
  vehicleId: string;
  disposalSiteId: string | null;
  name: string | null;
  weekdays: string[];
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  stops: FixedRouteStop[];
}
