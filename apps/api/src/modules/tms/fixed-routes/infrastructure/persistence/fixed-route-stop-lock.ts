import { Prisma } from '@prisma/client';

export async function lockFixedRouteStop(
  tx: Prisma.TransactionClient,
  fixedRouteStopId: string,
): Promise<void> {
  const key = `fixed-route-stop:${fixedRouteStopId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}::text))`;
}
