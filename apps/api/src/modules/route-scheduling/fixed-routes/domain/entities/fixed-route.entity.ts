export interface FixedRouteStop {
  id: string;
  fixedRouteId: string;
  clientId: string;
  lat: number | null;
  lng: number | null;
  order: number;
  createdAt: Date;
}

export interface FixedRoute {
  id: string;
  organizationId: string;
  vehicleId: string;
  disposalSiteId: string | null;
  name: string | null;
  weekdays: string[];
  startDate: Date | null;
  endDate: Date | null;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  stops: FixedRouteStop[];
}
