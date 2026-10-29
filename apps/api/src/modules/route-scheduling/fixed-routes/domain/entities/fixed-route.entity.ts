export interface FixedRouteStop {
  id: string;
  fixedRouteId: string;
  clientId: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  order: number;
  createdAt: Date;
  wasteTypes: {
    id: string;
    name: string;
    declaredQuantity?: number | null;
    measurementUnitId?: string | null;
  }[];
}

export interface FixedRouteCrewMember {
  id: string;
  fixedRouteId: string;
  name: string;
  documentNumber: string;
  role: string | null;
  email: string | null;
}

export interface FixedRoute {
  id: string;
  organizationId: string;
  vehicleId: string;
  driverId: string;
  disposalSiteId: string | null;
  zoneId: string | null;
  name: string | null;
  clientId?: string | null;
  referenceWasteRequestId?: string | null;
  pickupTime?: string | null;
  weekdays: string[];
  startDate: Date | null;
  endDate: Date | null;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  stops: FixedRouteStop[];
  crew: FixedRouteCrewMember[];
}
