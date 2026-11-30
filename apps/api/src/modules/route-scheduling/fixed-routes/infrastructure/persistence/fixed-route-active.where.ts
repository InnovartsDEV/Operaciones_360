import type { Prisma } from '@prisma/client';
import { weekdayCodeFor } from '../../domain/weekday-code';

export function fixedRouteActiveOnWhere(
  organizationId: string,
  weekday: string,
  date: Date,
): Prisma.RouteTemplateWhereInput {
  return {
    organizationId,
    deletedAt: null,
    isActive: true,
    weekdays: { has: weekday },
    AND: [
      { OR: [{ startDate: null }, { startDate: { lte: date } }] },
      { OR: [{ endDate: null }, { endDate: { gte: date } }] },
    ],
  };
}

export async function routeServesStopOn(
  db: Prisma.TransactionClient,
  organizationId: string,
  fixedRouteStopId: string,
  date: Date,
): Promise<boolean> {
  const routes = await db.routeTemplate.count({
    where: {
      ...fixedRouteActiveOnWhere(organizationId, weekdayCodeFor(date), date),
      stops: { some: { id: fixedRouteStopId } },
    },
  });
  return routes > 0;
}
