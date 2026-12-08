import { WEEKDAY_CODES, type WeekdayCode } from '@repo/shared';
import type {
  ScheduledServiceSource,
  ScheduledServiceStatus,
} from '@repo/shared';

export type CalendarRoute = {
  id: string;
  vehicleId: string;
  weekdays: string[];
  startDate: Date | null;
  endDate: Date | null;
  isActive: boolean;
};

export type ConfirmableService = {
  id: string;
  fixedRouteId: string | null;
  sourceType: ScheduledServiceSource;
  status: ScheduledServiceStatus;
};

export const ROUTE_ALREADY_STARTED_MESSAGE =
  'Esta ruta ya fue iniciada hoy. No puedes iniciarla dos veces el mismo día.';
export const ROUTE_NOT_TODAY_MESSAGE =
  'Esta ruta no está programada para hoy. Solo puedes iniciar rutas del día.';
export const DRIVER_WITHOUT_VEHICLE_MESSAGE =
  'No tienes un vehículo asignado. Contacta a tu coordinador.';

export function weekdayCodeOf(date: Date): WeekdayCode {
  return WEEKDAY_CODES[(date.getUTCDay() + 6) % 7];
}

export function routeRunsOnDate(route: CalendarRoute, date: Date): boolean {
  if (!route.isActive) return false;
  if (!route.weekdays.includes(weekdayCodeOf(date))) return false;
  if (route.startDate && date.getTime() < route.startDate.getTime()) {
    return false;
  }
  if (route.endDate && date.getTime() > route.endDate.getTime()) {
    return false;
  }
  return true;
}

export function departureBlockReason(
  route: CalendarRoute,
  today: Date,
  alreadyDeparted: boolean,
): string | null {
  if (!routeRunsOnDate(route, today)) return ROUTE_NOT_TODAY_MESSAGE;
  if (alreadyDeparted) return ROUTE_ALREADY_STARTED_MESSAGE;
  return null;
}

export function servicesToConfirmOnDeparture<T extends ConfirmableService>(
  services: T[],
  fixedRouteId: string,
): T[] {
  return services.filter(
    (s) =>
      s.fixedRouteId === fixedRouteId &&
      s.sourceType === 'FIXED_ROUTE' &&
      s.status === 'PROGRAMADO',
  );
}

export function resolveDriverVehicleRoute<T extends CalendarRoute>(
  routes: T[],
  today: Date,
): T | null {
  const active = routes.filter((r) => r.isActive);
  return active.find((r) => routeRunsOnDate(r, today)) ?? active[0] ?? null;
}
