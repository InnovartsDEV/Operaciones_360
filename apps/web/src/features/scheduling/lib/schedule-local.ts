import { vehicleLabel } from '@repo/shared';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import type {
    Driver,
    FixedRoute,
    ScheduleServiceRow,
    Vehicle,
} from '@repo/shared';
import type { ScheduleWeekDay } from '../api/hooks';

export function weeksForRange(from: string, to: string): string[] {
    const start = startOfWeek(parseISO(from), { weekStartsOn: 1 });
    const end = startOfWeek(parseISO(to), { weekStartsOn: 1 });
    const weeks: string[] = [];
    for (let cursor = start; cursor.getTime() <= end.getTime(); cursor = addDays(cursor, 7)) {
        weeks.push(format(cursor, 'yyyy-MM-dd'));
    }
    return weeks;
}

export function buildLocalScheduleRows(
    week: readonly ScheduleWeekDay[] | undefined,
    vehicles: readonly Vehicle[] | undefined,
    drivers: readonly Driver[] | undefined,
    routes: readonly FixedRoute[] | undefined,
): ScheduleServiceRow[] {
    const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));
    const driverById = new Map((drivers ?? []).map((driver) => [driver.id, driver]));
    const routeById = new Map((routes ?? []).map((route) => [route.id, route]));
    const stopAddressById = new Map(
        (routes ?? []).flatMap((route) => route.stops.map((stop) => [stop.id, stop.address ?? null] as const)),
    );
    return (week ?? []).flatMap((day) =>
        day.services.map((service): ScheduleServiceRow => {
            const vehicle = vehicleById.get(service.vehicleId);
            const driver = service.driverId ? driverById.get(service.driverId) : undefined;
            return {
                ...service,
                vehiclePlate: (vehicle ? vehicleLabel(vehicle) : null),
                vehicleName: vehicle?.name ?? null,
                vehicleTypeId: vehicle?.vehicleTypeId ?? null,
                driverDisplayName: driver?.name ?? service.driverName ?? null,
                fixedRouteName: service.fixedRouteId ? (routeById.get(service.fixedRouteId)?.name ?? null) : null,
                address: service.fixedRouteStopId ? (stopAddressById.get(service.fixedRouteStopId) ?? null) : null,
                rescheduledFrom: service.rescheduledFrom ?? null,
            };
        }),
    );
}

export function loadRatio(load: number | null | undefined, capacity: number | null | undefined): number | null {
    if (load === null || load === undefined || !capacity) return null;
    return load / capacity;
}
