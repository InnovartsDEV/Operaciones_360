import 'dotenv/config';
import { PrismaClient, type WasteRequestStatus } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const CLOSED_STATUSES: WasteRequestStatus[] = ['RECHAZADA', 'CERRADA'];

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL as string,
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  const requests = await prisma.wasteRequest.findMany({
    where: {
      scheduledVehicleId: { not: null },
      scheduledPickupDate: { not: null },
      status: { notIn: CLOSED_STATUSES },
    },
    include: { items: true },
  });

  console.log(`Found ${requests.length} waste requests to backfill.`);

  let created = 0;
  for (const wr of requests) {
    const estimatedLoad = wr.items.reduce(
      (sum, item) => sum + item.approximateQuantity.toNumber(),
      0,
    );

    const scheduledService = await prisma.scheduledService.upsert({
      where: { externalRequestId: wr.id },
      create: {
        organizationId: wr.organizationId,
        sourceType: 'AD_HOC',
        vehicleId: wr.scheduledVehicleId!,
        clientId: wr.clientId,
        serviceDate: wr.scheduledPickupDate!,
        pickupTime: wr.scheduledPickupTime,
        durationMinutes: wr.scheduledDurationMinutes,
        driverName: wr.scheduledDriverName,
        label: wr.folio,
        estimatedLoad,
        externalRequestId: wr.id,
      },
      update: {},
    });

    if (wr.scheduledServiceId !== scheduledService.id) {
      await prisma.wasteRequest.update({
        where: { id: wr.id },
        data: { scheduledServiceId: scheduledService.id },
      });
    }
    created++;
  }

  console.log(`Backfilled ${created} scheduled services.`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
