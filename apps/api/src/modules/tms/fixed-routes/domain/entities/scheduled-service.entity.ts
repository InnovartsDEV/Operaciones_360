import type { ScheduledServiceResult } from './scheduled-service-result.entity';

export type ScheduledServiceSource = 'FIXED_ROUTE' | 'AD_HOC';
export type ScheduledServiceStatus =
  | 'PROGRAMADO'
  | 'CONFIRMADO'
  | 'EN_RUTA'
  | 'RECOLECTANDO'
  | 'PENDIENTE_INGRESO'
  | 'EJECUTADO'
  | 'CANCELADO';
export type ScheduledServicePriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';

export interface ScheduledServiceCrewMember {
  id: string;
  scheduledServiceId: string;
  name: string;
  documentNumber: string;
  role: string | null;
  email: string | null;
}

export interface ScheduledService {
  id: string;
  organizationId: string;
  sourceType: ScheduledServiceSource;
  status: ScheduledServiceStatus;
  priority: ScheduledServicePriority;
  fixedRouteId: string | null;
  fixedRouteStopId: string | null;
  vehicleId: string;
  clientId: string | null;
  clientName?: string | null;
  rescheduledFrom?: string | null;
  driverId: string | null;
  serviceDate: Date;
  pickupTime: string | null;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number | null;
  serviceNumber: string | null;
  notificationEmail: string | null;
  notificationSentAt: Date | null;
  externalRequestId: string | null;
  requestSequence?: number | null;
  isClientDelivery?: boolean;
  kind?: 'PICKUP' | 'DELIVERY' | 'UNLOAD';
  deliveryWindowId?: string | null;
  outsideWindow?: boolean;
  confirmedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  completedByDriverId: string | null;
  createdAt: Date;
  result?: ScheduledServiceResult | null;
  crew: ScheduledServiceCrewMember[];
  wasteTypes: {
    id: string;
    name: string;
    declaredQuantity?: number | null;
    measurementUnitId?: string | null;
  }[];
}

export interface RouteExclusion {
  id: string;
  organizationId: string;
  fixedRouteStopId: string;
  date: Date;
  reason: string | null;
  rescheduledServiceId: string | null;
  createdAt: Date;
}
