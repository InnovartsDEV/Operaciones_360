import type { Prisma } from '@prisma/client';
import type { WasteRequestService } from '../../domain/entities/waste-request.entity';

export async function loadWasteRequestServices(
  client: Prisma.TransactionClient,
  requestIds: readonly string[],
): Promise<Map<string, WasteRequestService[]>> {
  const byRequest = new Map<string, WasteRequestService[]>();
  if (requestIds.length === 0) return byRequest;
  const rows = await client.scheduledService.findMany({
    where: { externalRequestId: { in: [...new Set(requestIds)] } },
    orderBy: [{ requestSequence: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      externalRequestId: true,
      serviceNumber: true,
      requestSequence: true,
      status: true,
      isClientDelivery: true,
      deliveryWindowId: true,
      vehicleId: true,
      driverId: true,
      driverName: true,
      serviceDate: true,
      pickupTime: true,
      durationMinutes: true,
      confirmedAt: true,
      startedAt: true,
      arrivedAt: true,
      completedAt: true,
      disposalTripEntries: {
        select: {
          trip: {
            select: {
              id: true,
              status: true,
              exitAt: true,
              ticketNumber: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });
  const vehicleIds = [...new Set(rows.map((row) => row.vehicleId))];
  const vehicles =
    vehicleIds.length > 0
      ? await client.vehicle.findMany({
          where: { id: { in: vehicleIds } },
          select: { id: true, plate: true },
        })
      : [];
  const plates = new Map(
    vehicles.map((vehicle) => [vehicle.id, vehicle.plate]),
  );
  for (const row of rows) {
    if (!row.externalRequestId) continue;
    const trip = row.disposalTripEntries[0]?.trip ?? null;
    const service: WasteRequestService = {
      id: row.id,
      serviceNumber: row.serviceNumber,
      requestSequence: row.requestSequence,
      status: row.status,
      isClientDelivery: row.isClientDelivery,
      deliveryWindowId: row.deliveryWindowId,
      vehicleId: row.vehicleId,
      vehiclePlate: plates.get(row.vehicleId) ?? null,
      driverId: row.driverId,
      driverName: row.driverName,
      serviceDate: row.serviceDate,
      pickupTime: row.pickupTime,
      durationMinutes: row.durationMinutes,
      confirmedAt: row.confirmedAt,
      startedAt: row.startedAt,
      arrivedAt: row.arrivedAt,
      completedAt: row.completedAt,
      weighedAt: trip?.status === 'FINALIZADO' ? trip.exitAt : null,
      disposalTripId: trip?.id ?? null,
      disposalTripStatus: trip?.status ?? null,
      ticketNumber: trip?.ticketNumber ?? null,
    };
    const list = byRequest.get(row.externalRequestId) ?? [];
    list.push(service);
    byRequest.set(row.externalRequestId, list);
  }
  return byRequest;
}
