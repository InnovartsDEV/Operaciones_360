import { ensureOrderWorkflow } from '../src/modules/pom/order-workflow/infrastructure/order-workflow-provisioning';
import { recordOrderStatusChange } from '../src/modules/pom/order-workflow/infrastructure/order-status-history';
import { vehicleLabel } from '@repo/shared';
import 'dotenv/config';
import {
  asWasteItemUnit as asItemUnit,
  wasteItemUnitWhere as itemUnitWhere,
} from '../src/modules/waste/tariff-rules/waste-tariff-rows';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { nextSequence } from '../src/common/sequence/next-sequence';

const MARKER = '[PRUEBA BÁSCULA]';
const FOLIO_PREFIX = 'PRUEBA-BASC-';
const RUN = Date.now().toString(36).slice(-5).toUpperCase();

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length)
    .trim();
}

const ORG_SLUG = argValue('org') ?? process.env.SEED_ORG_SLUG ?? 'bioger';
const SCALE_CODE = argValue('codigo');
const CONTACT_EMAIL = argValue('correo') ?? 'prueba@bioger.com';
const CLEAN_ONLY = process.argv.includes('--limpiar');

function bogotaToday(): Date {
  const local = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return new Date(`${local.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL as string });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function cleanPreviousRuns(organizationId: string) {
  const now = new Date();
  const vehicles = await prisma.vehicle.findMany({
    where: { organizationId, name: { startsWith: MARKER }, deletedAt: null },
    select: { id: true },
  });
  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const requests = await prisma.order.findMany({
    where: {
      organizationId,
      folio: { startsWith: FOLIO_PREFIX },
      deletedAt: null,
    },
    select: { id: true },
  });
  const requestIds = requests.map((request) => request.id);

  const trips = await prisma.weighing.deleteMany({
    where: {
      organizationId,
      vehicleId: { in: vehicleIds },
      status: 'PENDIENTE_INGRESO',
      entries: { none: {} },
    },
  });
  const services = await prisma.tripStop.updateMany({
    where: {
      organizationId,
      status: { notIn: ['EJECUTADO', 'CANCELADO'] },
      OR: [
        { vehicleId: { in: vehicleIds } },
        { externalRequestId: { in: requestIds } },
      ],
    },
    data: { status: 'CANCELADO' },
  });
  await prisma.vehicleAssignment.deleteMany({
    where: { organizationId, vehicleId: { in: vehicleIds } },
  });
  await prisma.order.updateMany({
    where: { id: { in: requestIds } },
    data: { deletedAt: now },
  });
  await prisma.vehicle.updateMany({
    where: { id: { in: vehicleIds } },
    data: { isActive: false, deletedAt: now },
  });
  const drivers = await prisma.driver.updateMany({
    where: { organizationId, name: { startsWith: MARKER }, deletedAt: null },
    data: { isActive: false, deletedAt: now },
  });
  await prisma.party.updateMany({
    where: { organizationId, name: { startsWith: MARKER }, active: true },
    data: { active: false },
  });
  const clients = await prisma.client.updateMany({
    where: { organizationId, name: { startsWith: MARKER }, deletedAt: null },
    data: { isActive: false, deletedAt: now },
  });

  return {
    vehicles: vehicleIds.length,
    requests: requestIds.length,
    drivers: drivers.count,
    clients: clients.count,
    services: services.count,
    trips: trips.count,
  };
}

async function nextDischargeConsecutive(
  organizationId: string,
): Promise<number> {
  return nextSequence(prisma, organizationId, 'DISCHARGE');
}

async function findCatalog(organizationId: string) {
  const kg = await prisma.parameter.findFirst({
    where: {
      organizationId,
      code: 'KG',
      active: true,
      deletedAt: null,
      parameterType: { code: WASTE_REQUEST_CATALOG_CODES.measurementUnit },
    },
  });
  if (!kg)
    throw new Error('No existe la unidad de medida KG en la organización.');

  const documentType = await prisma.parameter.findFirst({
    where: {
      organizationId,
      active: true,
      deletedAt: null,
      parameterType: { code: WASTE_REQUEST_CATALOG_CODES.documentType },
    },
  });
  if (!documentType) throw new Error('No hay tipos de documento configurados.');

  const tariffs = await prisma.tariff
    .findMany({
      where: {
        organizationId,
        ...itemUnitWhere({ measurementUnitId: kg.id }),
        status: 'ACTIVA',
        deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gte: bogotaToday() } }],
      },
      include: { wasteDimension: true },
      orderBy: { createdAt: 'asc' },
    })
    .then((rows) => rows.map(asItemUnit));
  for (const hazardous of [false, true])
    for (const tariff of tariffs) {
      const wasteType = await prisma.itemType.findFirst({
        where: {
          id: tariff.wasteTypeId,
          ...(hazardous
            ? { wasteProfile: { is: { hazardous: true } } }
            : { NOT: { wasteProfile: { is: { hazardous: true } } } }),
          active: true,
          deletedAt: null,
        },
        include: { wasteProfile: true },
      });
      if (!wasteType || !tariff.tratamientoId) continue;
      const treatment = await prisma.wasteTreatment.findFirst({
        where: { id: tariff.tratamientoId, active: true, deletedAt: null },
      });
      if (!treatment) continue;
      const link = await prisma.wasteTreatmentRule.findFirst({
        where: {
          tratamientoId: treatment.id,
          wasteTypeId: wasteType.id,
          disposalSiteId: { not: null },
        },
      });
      if (!link?.disposalSiteId) continue;
      return {
        kg,
        documentType,
        tariff,
        wasteType,
        treatment,
        disposalSiteId: link.disposalSiteId,
      };
    }
  throw new Error(
    'No hay una tarifa activa en KG de un residuo con tratamiento y sitio de disposición configurados.',
  );
}

async function main() {
  const org = await prisma.organization.findUnique({
    where: { slug: ORG_SLUG },
  });
  if (!org)
    throw new Error(`No existe la organización con slug "${ORG_SLUG}".`);
  const organizationId = org.id;

  const cleaned = await cleanPreviousRuns(organizationId);
  console.log(
    `Pruebas anteriores limpiadas: ${cleaned.clients} clientes, ${cleaned.requests} solicitudes, ${cleaned.vehicles} vehículos, ${cleaned.drivers} conductores, ${cleaned.services} servicios cancelados, ${cleaned.trips} viajes sin pesaje eliminados.`,
  );
  if (CLEAN_ONLY) return;

  if (!SCALE_CODE) {
    throw new Error(
      'Falta el código de la báscula: usa --codigo=<Cod. Bascula configurado en el agente de Realtech>.',
    );
  }

  const today = bogotaToday();
  const catalog = await findCatalog(organizationId);
  const axle = await prisma.axleConfiguration.findFirst({
    where: {
      organizationId,
      active: true,
      deletedAt: null,
      pesoMaximoKg: { not: null },
    },
    orderBy: { pesoMaximoKg: 'desc' },
  });
  if (!axle)
    throw new Error('No hay configuraciones de ejes activas con peso máximo.');

  const existingScale = await prisma.scale.findFirst({
    where: { organizationId, code: SCALE_CODE, deletedAt: null },
  });
  if (existingScale && !existingScale.active) {
    throw new Error(
      `La báscula ${SCALE_CODE} existe pero está inactiva. Actívala en /scales antes de la prueba.`,
    );
  }
  const scale =
    existingScale ??
    (await prisma.scale.create({
      data: { organizationId, code: SCALE_CODE, name: `Báscula ${SCALE_CODE}` },
    }));

  const client = await prisma.client.create({
    data: {
      organizationId,
      code: `PB${RUN}`,
      name: `${MARKER} Cliente ${RUN}`,
      document: `PRUEBA-BASC-${RUN}`,
      documentNumber: `PB${RUN}`,
      siesaVerified: true,
      phone: '3000000000',
      address: 'Dirección de prueba báscula',
    },
  });
  await prisma.clientTariff.create({
    data: {
      organizationId: client.organizationId,
      clientId: client.id,
      tariffId: catalog.tariff.id,
    },
  });

  const generator = await prisma.party.create({
    data: {
      organizationId,
      name: `${MARKER} Generador ${RUN}`,
      documentTypeId: catalog.documentType.id,
      documentNumber: `PB${RUN}`,
    },
  });
  await prisma.clientParty.create({
    data: { clientId: client.id, generadorId: generator.id },
  });

  const vehicleSeeds = [
    { key: 'V1', requiresExitWeighing: true, tareWeight: 7000, kg: 3000 },
    { key: 'V2', requiresExitWeighing: false, tareWeight: 8000, kg: 2000 },
  ];

  const workflowVersionId = await ensureOrderWorkflow(prisma, organizationId);
  const request = await prisma.order.create({
    data: {
      workflowVersionId,
      organizationId,
      folio: `${FOLIO_PREFIX}${RUN}`,
      channel: 'INTERNAL',
      status: 'PROGRAMADA',
      statusReason: `${MARKER} Datos para probar la lectura de la báscula`,
      requesterDocumentTypeId: catalog.documentType.id,
      requesterDocumentNumber: client.documentNumber ?? '0',
      requesterName: client.name,
      requesterEmail: CONTACT_EMAIL,
      requesterPhone: '3000000000',
      clientId: client.id,
      requiresTransport: true,
      transport: {
        create: {
          axleConfigurationId: axle.id,
          vehicleTypeId: axle.vehicleTypeId,
        },
      },
      stops: {
        create: {
          position: 1,
          kind: 'PICKUP',
          address: 'Dirección de prueba báscula',
          startDate: today,
        },
      },
      dataProcessingAccepted: true,
      paymentTerms: 'CONTADO',
      pendienteDeProgramacion: false,
      requestedKg: vehicleSeeds.reduce((sum, seed) => sum + seed.kg, 0),
      items: {
        create: [
          {
            wasteTypeId: catalog.wasteType.id,
            approximateQuantity: vehicleSeeds.reduce(
              (sum, seed) => sum + seed.kg,
              0,
            ),
            measurementUnitId: catalog.kg.id,
            requestedKg: vehicleSeeds.reduce((sum, seed) => sum + seed.kg, 0),
            tarifaResiduoId: catalog.tariff.id,
            wasteProfile: {
              create: {
                treatmentId: catalog.treatment.id,
                disposalSiteId: catalog.disposalSiteId,
              },
            },
          },
        ],
      },
    },
  });
  await recordOrderStatusChange(prisma, {
    organizationId,
    orderId: request.id,
    workflowVersionId,
    from: null,
    to: request.status,
    reason: request.statusReason,
    changedByUserId: request.statusChangedBy,
    changedAt: request.statusChangedAt ?? request.submittedAt,
  });

  const rows: {
    vehiculo: string;
    conductor: string;
    pesaje: string;
    declarado: string;
    manifiesto: string;
  }[] = [];
  for (const [index, seed] of vehicleSeeds.entries()) {
    const driver = await prisma.driver.create({
      data: {
        organizationId,
        name: `${MARKER} Conductor ${seed.key} ${RUN}`,
        typeDocument: 'CC',
        numberDocument: `PB${RUN}${seed.key}`,
      },
    });
    const vehicle = await prisma.vehicle.create({
      data: {
        organizationId,
        plate: `PRB${RUN}${seed.key}`,
        name: `${MARKER} Vehículo ${seed.key}`,
        vehicleTypeId: axle.vehicleTypeId,
        axleConfigurationId: axle.id,
        requiresExitWeighing: seed.requiresExitWeighing,
        tareWeight: seed.tareWeight,
      },
    });
    await prisma.vehicleAssignment.create({
      data: { organizationId, driverId: driver.id, vehicleId: vehicle.id },
    });

    const now = new Date();
    const service = await prisma.tripStop.create({
      data: {
        organizationId,
        sourceType: 'AD_HOC',
        status: 'PENDIENTE_INGRESO',
        vehicleId: vehicle.id,
        clientId: client.id,
        driverId: driver.id,
        driverName: driver.name,
        serviceDate: today,
        pickupTime: '08:00',
        label: request.folio,
        externalRequestId: request.id,
        requestSequence: index + 1,
        confirmedAt: now,
        startedAt: now,
        arrivedAt: now,
        completedAt: now,
        completedByDriverId: driver.id,
        wasteTypes: {
          create: [{ organizationId, wasteTypeId: catalog.wasteType.id }],
        },
      },
    });
    const result = await prisma.tripStopResult.create({
      data: {
        organizationId,
        scheduledServiceId: service.id,
        executionResult: 'EJECUTADO',
        servicesAttendedCount: 1,
        manifestNumber: catalog.wasteType.wasteProfile?.hazardous
          ? `MAN-PRUEBA-${RUN}-${seed.key}`
          : null,
      },
    });
    await prisma.stopCollection.create({
      data: {
        organizationId,
        scheduledServiceResultId: result.id,
        consecutive: await nextDischargeConsecutive(organizationId),
        wasteTypeId: catalog.wasteType.id,
        quantity: seed.kg,
        measurementUnitId: catalog.kg.id,
      },
    });
    await prisma.weighing.create({
      data: {
        organizationId,
        vehicleId: vehicle.id,
        plate: vehicleLabel(vehicle),
        driverId: driver.id,
        serviceDate: today,
        tripNumber: 1,
        status: 'PENDIENTE_INGRESO',
      },
    });

    rows.push({
      vehiculo: vehicleLabel(vehicle),
      conductor: driver.name,
      pesaje: seed.requiresExitWeighing
        ? 'Entrada + salida (dos lecturas)'
        : `Solo entrada, neto con tara ${seed.tareWeight.toLocaleString('es-CO')} kg`,
      declarado: `${seed.kg.toLocaleString('es-CO')} kg ${catalog.wasteType.name}`,
      manifiesto: catalog.wasteType.wasteProfile?.hazardous
        ? `MAN-PRUEBA-${RUN}-${seed.key}`
        : '—',
    });
  }

  console.log(
    `\nDatos de prueba de báscula creados en ${org.name} (corrida ${RUN}).`,
  );
  console.table([
    {
      dato: 'Báscula',
      valor: `${scale.name} · código ${scale.code}${existingScale ? ' (existente)' : ' (creada)'}`,
    },
    { dato: 'Cliente', valor: client.name },
    { dato: 'Generador', valor: generator.name },
    { dato: 'Solicitud', valor: `${request.folio} · PROGRAMADA` },
    {
      dato: 'Residuo',
      valor: `${catalog.wasteType.name} · tarifa ${catalog.tariff.name}`,
    },
    { dato: 'Fecha de servicio', valor: today.toISOString().slice(0, 10) },
  ]);
  console.table(rows);
  console.log(
    [
      'Pasos para la prueba:',
      '  1. Como administrador: /scales → pestaña Básculas → "Conexión del agente": URL ws://localhost:<puerto> y mensaje de lectura.',
      '  2. En el PC de la báscula (con el agente abierto): /scales → pestaña Pesaje → abre uno de los vehículos de la tabla.',
      `  3. Elige la báscula ${scale.code} y pulsa "Leer báscula".`,
      '  4. Al terminar, limpia los datos con --limpiar.',
    ].join('\n'),
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
