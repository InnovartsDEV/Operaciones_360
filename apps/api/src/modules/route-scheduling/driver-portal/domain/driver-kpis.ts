import {
  isScheduledServiceCompleted,
  type DriverDailyKpis,
  type ScheduledServiceStatus,
} from '@repo/shared';
import { getBogotaDateParts } from '../../../../common/date/bogota-date';

const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const EARTH_RADIUS_KM = 6371;

export type KpiService = {
  id: string;
  status: ScheduledServiceStatus;
  serviceDate: Date;
  pickupTime: string | null;
  durationMinutes: number | null;
  completedAt: Date | null;
};

export type Coordinates = { lat: number; lng: number };

function pickupMinutes(pickupTime: string | null): number | null {
  if (!pickupTime) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(pickupTime);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function serviceDeadline(service: KpiService): Date {
  const localMidnight = service.serviceDate.getTime() + BOGOTA_UTC_OFFSET_MS;
  const minutes = pickupMinutes(service.pickupTime);
  if (minutes === null) return new Date(localMidnight + DAY_MS);
  const windowEndMinutes = minutes + (service.durationMinutes ?? 0);
  return new Date(localMidnight + windowEndMinutes * 60 * 1000);
}

export function isCompletedOnTime(service: KpiService): boolean {
  if (!isScheduledServiceCompleted(service.status) || !service.completedAt)
    return false;
  return service.completedAt.getTime() <= serviceDeadline(service).getTime();
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function computeDriverDailyKpis(
  date: string,
  services: KpiService[],
  locations: Map<string, Coordinates>,
): DriverDailyKpis {
  const assignedServices = services.filter((s) => s.status !== 'CANCELADO');
  const completedServices = assignedServices.filter((s) =>
    isScheduledServiceCompleted(s.status),
  );
  const onTime = completedServices.filter(isCompletedOnTime).length;
  const assigned = assignedServices.length;

  const path = completedServices
    .filter((s) => s.completedAt && locations.has(s.id))
    .sort((a, b) => a.completedAt!.getTime() - b.completedAt!.getTime())
    .map((s) => locations.get(s.id)!);
  let km = 0;
  for (let i = 1; i < path.length; i++) {
    km += haversineKm(path[i - 1], path[i]);
  }

  return {
    date,
    assigned,
    completed: completedServices.length,
    onTime,
    compliancePct: assigned ? Math.round((onTime / assigned) * 100) : 0,
    kmTraveled: Math.round(km * 10) / 10,
  };
}

export function bogotaToday(now: Date): Date {
  const { year, month, day } = getBogotaDateParts(now);
  return new Date(Date.UTC(year, month - 1, day));
}
