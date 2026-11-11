import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { DisposalTripsService } from '../src/modules/route-scheduling/disposal-trips/application/disposal-trips.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const prisma = app.get(PrismaService);
    const trips = app.get(DisposalTripsService);
    const org = await prisma.organization.findUniqueOrThrow({ where: { slug: 'bioger' } });
    const admin = await prisma.member.findFirstOrThrow({ where: { organizationId: org.id, role: 'admin' } });
    const scale = await prisma.scale.findFirstOrThrow({ where: { organizationId: org.id, code: '00025', deletedAt: null } });
    const list = await trips.list(org.id, {});
    const seeded = list.filter((trip) => trip.plate.startsWith('PRB'));
    console.log('Viajes en pantalla de pesaje:', seeded.map((t) => `${t.plate} ${t.status}`).join(', '));
    for (const view of seeded) {
      const detail = await trips.getDetail(org.id, view.id);
      const service = detail.services[0];
      const discharge = service.discharges[0];
      const generator = await prisma.clienteGenerador.findFirstOrThrow({ where: { clientId: service.clientId! } });
      const treatmentId = discharge.suggestedTreatments[0]?.id;
      console.log(`${view.plate}: ${detail.services.length} servicio(s), residuo ${discharge.wasteTypeName}, tratamiento sugerido ${treatmentId ? 'sí' : 'NO'}, declarado ${detail.declaredWeight.kg} kg`);
      const entryWeight = detail.vehicle.requiresExitWeighing ? 10000 : 10000;
      const afterEntry = await trips.registerEntry(org.id, view.id, {
        scaleId: scale.id,
        weight: entryWeight,
        entries: [{
          scheduledServiceId: service.id,
          wasteTypeId: discharge.wasteTypeId,
          clientId: service.clientId,
          generatorId: generator.generadorId,
          treatmentId: treatmentId!,
          manifestNumber: service.manifestNumber,
          declaredKg: discharge.quantity,
        }],
      }, admin.userId);
      console.log(`  entrada ${entryWeight} kg -> ${afterEntry.status}, neto ${afterEntry.netWeight ?? '—'}`);
      if (afterEntry.status === 'EN_PLANTA') {
        const unloaded = await trips.confirmUnloadByScale(org.id, view.id, admin.userId);
        console.log(`  descargue confirmado -> ${unloaded.status}`);
        const afterExit = await trips.registerExit(org.id, view.id, { scaleId: scale.id, weight: 7000 }, admin.userId);
        console.log(`  salida 7000 kg -> ${afterExit.status}, neto ${afterExit.netWeight}`);
      }
    }
  } finally {
    await app.close();
  }
}
main().catch((error) => { console.error('FALLO:', error?.response ?? error?.message ?? error); process.exitCode = 1; });
