import { ensureOrderWorkflow } from '../src/modules/pom/order-workflow/infrastructure/order-workflow-provisioning';
import { recordOrderStatusChange } from '../src/modules/pom/order-workflow/infrastructure/order-status-history';
import { vehicleLabel } from '@repo/shared';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { itemUnitWhere } from '../src/lib/tariff-rows';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { nextSequence } from '../src/common/sequence/next-sequence';
import {
  clientContactEmail,
  DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
  WASTE_REQUEST_CATALOG_CODES,
  WEEKDAY_CODES,
} from '@repo/shared';

const ORG_SLUG = process.env.SEED_ETAPA2_ORG_SLUG ?? 'bioger';
const TAG = 'E2';
const RUN = Date.now().toString(36).slice(-4).toUpperCase();

function bogotaToday(): Date {
  const local = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return new Date(`${local.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL as string });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function archivePreviousRun(organizationId: string) {
  const vehicles = await prisma.vehicle.findMany({
    where: { organizationId, plate: { startsWith: TAG }, deletedAt: null },
    select: { id: true },
  });
  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const requests = await prisma.order.findMany({
    where: {
      organizationId,
      folio: { startsWith: `${TAG}-` },
      deletedAt: null,
    },
    select: { id: true },
  });
  const requestIds = requests.map((request) => request.id);
  const routes = await prisma.routeTemplate.findMany({
    where: { organizationId, name: { startsWith: `${TAG} ` }, deletedAt: null },
    select: { id: true },
  });
  const now = new Date();
  await prisma.weighing.deleteMany({
    where: {
      vehicleId: { in: vehicleIds },
      status: 'PENDIENTE_INGRESO',
      entries: { none: {} },
    },
  });
  await prisma.tripStop.updateMany({
    where: {
      organizationId,
      status: { notIn: ['EJECUTADO', 'CANCELADO'] },
      OR: [
        { vehicleId: { in: vehicleIds } },
        { externalRequestId: { in: requestIds } },
        { fixedRouteId: { in: routes.map((route) => route.id) } },
      ],
    },
    data: { status: 'CANCELADO' },
  });
  await prisma.routeTemplate.updateMany({
    where: { id: { in: routes.map((route) => route.id) } },
    data: { isActive: false, deletedAt: now },
  });
  await prisma.order.updateMany({
    where: { id: { in: requestIds } },
    data: { deletedAt: now },
  });
  await prisma.vehicle.updateMany({
    where: { id: { in: vehicleIds } },
    data: { isActive: false, deletedAt: now },
  });
  return {
    vehicles: vehicleIds.length,
    requests: requestIds.length,
    routes: routes.length,
  };
}

async function parameterOfType(
  organizationId: string,
  typeCode: string,
  code?: string,
) {
  return prisma.parameter.findFirst({
    where: {
      organizationId,
      deletedAt: null,
      ...(code ? { code } : {}),
      parameterType: { code: typeCode },
    },
  });
}

async function nextDischargeConsecutive(
  organizationId: string,
): Promise<number> {
  return nextSequence(prisma, organizationId, 'DISCHARGE');
}

type Discharge = { wasteTypeId: string; quantity: number; unitId: string };

async function main() {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { slug: ORG_SLUG },
  });
  const organizationId = org.id;
  const today = bogotaToday();
  const todayCode = WEEKDAY_CODES[(today.getUTCDay() + 6) % 7];
  const archived = await archivePreviousRun(organizationId);

  const kg = await parameterOfType(
    organizationId,
    WASTE_REQUEST_CATALOG_CODES.measurementUnit,
    'KG',
  );
  const ton = await parameterOfType(
    organizationId,
    WASTE_REQUEST_CATALOG_CODES.measurementUnit,
    'TON',
  );
  if (!kg || !ton)
    throw new Error(
      'Faltan las unidades KG/TON: corre primero pnpm --filter api db:seed.',
    );
  const unitType = await prisma.parameterType.findFirstOrThrow({
    where: { code: WASTE_REQUEST_CATALOG_CODES.measurementUnit },
  });
  const bag =
    (await parameterOfType(
      organizationId,
      WASTE_REQUEST_CATALOG_CODES.measurementUnit,
      'BOLSA',
    )) ??
    (await prisma.parameter.create({
      data: {
        organizationId,
        parameterTypeId: unitType.id,
        code: 'BOLSA',
        name: 'Bolsas',
        active: true,
        attributes: {},
      },
    }));

  const origin = await parameterOfType(
    organizationId,
    DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
  );
  if (!origin)
    throw new Error(
      'No hay orígenes de residuo: corre primero pnpm --filter api db:seed.',
    );
  const documentType = await parameterOfType(
    organizationId,
    WASTE_REQUEST_CATALOG_CODES.documentType,
  );
  if (!documentType) throw new Error('No hay tipos de documento configurados.');

  const respel = await prisma.itemType.findFirstOrThrow({
    where: {
      organizationId,
      wasteProfile: { is: { hazardous: true } },
      active: true,
      deletedAt: null,
    },
  });
  const ordinary = await prisma.itemType.findFirstOrThrow({
    where: {
      organizationId,
      NOT: { wasteProfile: { is: { hazardous: true } } },
      active: true,
      deletedAt: null,
    },
  });
  const axle = await prisma.axleConfiguration.findFirstOrThrow({
    where: {
      organizationId,
      active: true,
      deletedAt: null,
      pesoMaximoKg: { not: null },
    },
    orderBy: { pesoMaximoKg: 'desc' },
  });

  const site = await prisma.location.upsert({
    where: {
      id:
        (
          await prisma.location.findFirst({
            where: { organizationId, code: `${TAG}-CELDA` },
          })
        )?.id ?? randomUUID(),
    },
    update: { active: true, deletedAt: null },
    create: {
      organizationId,
      code: `${TAG}-CELDA`,
      name: 'Celda pruebas Etapa 2',
    },
  });
  const treatment = await prisma.wasteTreatment.upsert({
    where: {
      id:
        (
          await prisma.wasteTreatment.findFirst({
            where: { organizationId, code: `${TAG}-TRAT` },
          })
        )?.id ?? randomUUID(),
    },
    update: { active: true, deletedAt: null },
    create: {
      organizationId,
      code: `${TAG}-TRAT`,
      name: 'Tratamiento pruebas Etapa 2',
    },
  });
  for (const wasteType of [respel, ordinary]) {
    const link = await prisma.wasteTreatmentRule.findFirst({
      where: { tratamientoId: treatment.id, wasteTypeId: wasteType.id },
    });
    if (link) {
      await prisma.wasteTreatmentRule.update({
        where: { id: link.id },
        data: { disposalSiteId: site.id },
      });
    } else {
      await prisma.wasteTreatmentRule.create({
        data: {
          tratamientoId: treatment.id,
          wasteTypeId: wasteType.id,
          disposalSiteId: site.id,
        },
      });
    }
  }
  const tariffs = new Map<string, string>();
  for (const wasteType of [respel, ordinary]) {
    const existing = await prisma.tariff.findFirst({
      where: {
        organizationId,
        name: `${TAG} ${wasteType.code}`,
        deletedAt: null,
        ...itemUnitWhere(),
      },
    });
    const tariff =
      existing ??
      (await prisma.tariff.create({
        data: {
          organizationId,
          basis: 'ITEM_UNIT',
          name: `${TAG} ${wasteType.code}`,
          itemTypeId: wasteType.id,
          measurementUnitId: kg.id,
          value: 1000,
          wasteDimension: { create: { treatmentId: treatment.id } },
        },
      }));
    tariffs.set(wasteType.id, tariff.id);
  }
  const scale =
    (await prisma.scale.findFirst({
      where: { organizationId, code: `${TAG}-BASC`, deletedAt: null },
    })) ??
    (await prisma.scale.create({
      data: {
        organizationId,
        code: `${TAG}-BASC`,
        name: 'Báscula pruebas Etapa 2',
        maxCapacity: 80000,
      },
    }));

  await prisma.orderNotificationSettings.upsert({
    where: { organizationId },
    update: {},
    create: {
      organizationId,
      commercialEmails: ['comercial@bioger.com'],
      accountingEmails: [],
    },
  });

  async function createClient(key: string, name: string) {
    const client = await prisma.client.create({
      data: {
        organizationId,
        code: `${TAG}${RUN}${key}`,
        name,
        document: `${TAG}-${RUN}-${key}`,
        documentNumber: `9${Date.now().toString().slice(-7)}${key.slice(1)}`,
        siesaVerified: true,
        email: `${key.toLowerCase()}.${RUN.toLowerCase()}@prueba.bioger.com`,
        phone: '3000000000',
        address: 'Calle de pruebas 1',
      },
    });
    for (const tariffId of tariffs.values()) {
      await prisma.clientTariff.create({
        data: {
          organizationId: client.organizationId,
          clientId: client.id,
          tariffId,
        },
      });
    }
    return client;
  }
  const c1 = await createClient('C1', `Cliente Uno ${RUN} (contrato vigente)`);
  const c2 = await createClient('C2', `Cliente Dos ${RUN} (sin contrato)`);
  const c3 = await createClient('C3', `Cliente Tres ${RUN} (contrato vencido)`);

  async function createDriver(key: string, clientId: string | null = null) {
    return prisma.driver.create({
      data: {
        organizationId,
        clientId,
        name: `Conductor ${key} ${RUN}`,
        typeDocument: 'CC',
        numberDocument: `${TAG}${RUN}${key}`,
      },
    });
  }
  async function createVehicle(
    key: string,
    options: {
      clientId?: string | null;
      requiresExitWeighing?: boolean;
      tareWeight?: number | null;
      driverId?: string;
    },
  ) {
    const vehicle = await prisma.vehicle.create({
      data: {
        organizationId,
        clientId: options.clientId ?? null,
        plate: `${TAG}${RUN}${key}`,
        name: `Vehículo ${key} pruebas Etapa 2`,
        vehicleTypeId: axle.vehicleTypeId,
        axleConfigurationId: axle.id,
        requiresExitWeighing: options.requiresExitWeighing ?? true,
        tareWeight: options.tareWeight ?? 7000,
      },
    });
    if (options.driverId && !options.clientId) {
      await prisma.vehicleAssignment.create({
        data: {
          organizationId,
          driverId: options.driverId,
          vehicleId: vehicle.id,
        },
      });
    }
    return vehicle;
  }

  const d1 = await createDriver('D1');
  const d2 = await createDriver('D2');
  const d3 = await createDriver('D3');
  const d4 = await createDriver('D4');
  const dc1 = await createDriver('DC1', c1.id);
  const v1 = await createVehicle('V1', { driverId: d1.id });
  const v2 = await createVehicle('V2', {
    driverId: d2.id,
    requiresExitWeighing: false,
    tareWeight: 8000,
  });
  const v3 = await createVehicle('V3', { driverId: d3.id });
  const v4 = await createVehicle('V4', { driverId: d4.id });
  const vc1 = await createVehicle('VC1', { clientId: c1.id });

  const contractStart = addDays(today, -30);
  const contractEnd = addDays(today, 60);

  type ItemSeed = {
    wasteTypeId: string;
    quantity: number;
    unitId: string;
    requestedKg: number | null;
  };
  async function createRequest(
    key: string,
    client: {
      id: string;
      name: string;
      documentNumber: string | null;
      email: string | null;
    },
    items: ItemSeed[],
    options: {
      requiresTransport: boolean;
      status?: 'PROGRAMADA' | 'CERRADA';
      contract?: [Date, Date] | null;
    },
  ) {
    const requestedKg = items.every((item) => item.requestedKg !== null)
      ? items.reduce((sum, item) => sum + (item.requestedKg ?? 0), 0)
      : null;
    const workflowVersionId = await ensureOrderWorkflow(prisma, organizationId);
    const order = await prisma.order.create({
      data: {
        workflowVersionId,
        organizationId,
        folio: `${TAG}-${RUN}-${key}`,
        channel: 'INTERNAL',
        status: options.status ?? 'PROGRAMADA',
        statusReason: 'Datos de prueba Etapa 2',
        requesterDocumentTypeId: documentType!.id,
        requesterDocumentNumber: client.documentNumber ?? '0',
        requesterName: client.name,
        requesterEmail: clientContactEmail(client) ?? 'prueba@bioger.com',
        requesterPhone: '3000000000',
        clientId: client.id,
        requiresTransport: options.requiresTransport,
        transport: options.requiresTransport
          ? {
              create: {
                axleConfigurationId: axle.id,
                vehicleTypeId: axle.vehicleTypeId,
              },
            }
          : undefined,
        stops: {
          create: {
            position: 1,
            kind: 'PICKUP',
            address: 'Calle de pruebas 1',
            startDate: today,
          },
        },
        dataProcessingAccepted: true,
        paymentTerms: 'CONTADO',
        pendienteDeProgramacion: false,
        requestedKg,
        contract: options.contract
          ? {
              create: {
                contractStartDate: options.contract[0],
                contractEndDate: options.contract[1],
              },
            }
          : undefined,
        items: {
          create: items.map((item) => ({
            wasteTypeId: item.wasteTypeId,
            approximateQuantity: item.quantity,
            measurementUnitId: item.unitId,
            requestedKg: item.requestedKg,
            tarifaResiduoId: tariffs.get(item.wasteTypeId) ?? null,
            treatmentId: treatment.id,
            disposalSiteId: site.id,
          })),
        },
      },
    });
    await recordOrderStatusChange(prisma, {
      organizationId,
      orderId: order.id,
      workflowVersionId,
      from: null,
      to: order.status,
      reason: order.statusReason,
      changedByUserId: order.statusChangedBy,
      changedAt: order.statusChangedAt ?? order.submittedAt,
    });
    return order;
  }

  const reqA = await createRequest(
    'A',
    c1,
    [
      {
        wasteTypeId: respel.id,
        quantity: 6000,
        unitId: kg.id,
        requestedKg: 6000,
      },
      {
        wasteTypeId: ordinary.id,
        quantity: 4,
        unitId: ton.id,
        requestedKg: 4000,
      },
    ],
    { requiresTransport: true, contract: [contractStart, contractEnd] },
  );
  const reqB = await createRequest(
    'B',
    c2,
    [
      {
        wasteTypeId: ordinary.id,
        quantity: 3000,
        unitId: kg.id,
        requestedKg: 3000,
      },
    ],
    { requiresTransport: true },
  );
  const reqD = await createRequest(
    'D',
    c1,
    [
      {
        wasteTypeId: ordinary.id,
        quantity: 20,
        unitId: bag.id,
        requestedKg: null,
      },
    ],
    { requiresTransport: true, contract: [contractStart, contractEnd] },
  );
  const reqE = await createRequest(
    'E',
    c1,
    [
      {
        wasteTypeId: ordinary.id,
        quantity: 5,
        unitId: ton.id,
        requestedKg: 5000,
      },
    ],
    { requiresTransport: false, contract: [contractStart, contractEnd] },
  );
  await createRequest(
    'F',
    c3,
    [
      {
        wasteTypeId: ordinary.id,
        quantity: 1000,
        unitId: kg.id,
        requestedKg: 1000,
      },
    ],
    {
      requiresTransport: true,
      status: 'CERRADA',
      contract: [addDays(today, -120), addDays(today, -10)],
    },
  );

  async function collectedService(input: {
    vehicleId: string;
    driver: { id: string; name: string };
    clientId: string;
    label: string;
    externalRequestId?: string | null;
    requestSequence?: number | null;
    sourceType?: 'AD_HOC' | 'FIXED_ROUTE';
    fixedRouteId?: string;
    fixedRouteStopId?: string;
    discharges: Discharge[];
    manifestNumber?: string | null;
  }) {
    const service = await prisma.tripStop.create({
      data: {
        organizationId,
        sourceType: input.sourceType ?? 'AD_HOC',
        status: 'PENDIENTE_INGRESO',
        vehicleId: input.vehicleId,
        clientId: input.clientId,
        driverId: input.driver.id,
        driverName: input.driver.name,
        serviceDate: today,
        pickupTime: '08:00',
        label: input.label,
        externalRequestId: input.externalRequestId ?? null,
        requestSequence: input.requestSequence ?? null,
        fixedRouteId: input.fixedRouteId ?? null,
        fixedRouteStopId: input.fixedRouteStopId ?? null,
        confirmedAt: new Date(),
        startedAt: new Date(),
        arrivedAt: new Date(),
        completedAt: new Date(),
        completedByDriverId: input.driver.id,
        wasteTypes: {
          create: [...new Set(input.discharges.map((d) => d.wasteTypeId))].map(
            (wasteTypeId) => ({
              organizationId,
              wasteTypeId,
            }),
          ),
        },
      },
    });
    const result = await prisma.tripStopResult.create({
      data: {
        organizationId,
        scheduledServiceId: service.id,
        executionResult: 'EJECUTADO',
        servicesAttendedCount: 1,
        manifestNumber: input.manifestNumber ?? null,
      },
    });
    for (const discharge of input.discharges) {
      await prisma.stopCollection.create({
        data: {
          organizationId,
          scheduledServiceResultId: result.id,
          consecutive: await nextDischargeConsecutive(organizationId),
          wasteTypeId: discharge.wasteTypeId,
          quantity: discharge.quantity,
          measurementUnitId: discharge.unitId,
        },
      });
    }
    return service;
  }

  await collectedService({
    vehicleId: v1.id,
    driver: d1,
    clientId: c1.id,
    label: reqA.folio,
    externalRequestId: reqA.id,
    requestSequence: 1,
    discharges: [{ wasteTypeId: respel.id, quantity: 2000, unitId: kg.id }],
    manifestNumber: `MAN-${RUN}-A1`,
  });
  await collectedService({
    vehicleId: v1.id,
    driver: d1,
    clientId: c2.id,
    label: reqB.folio,
    externalRequestId: reqB.id,
    requestSequence: 1,
    discharges: [{ wasteTypeId: ordinary.id, quantity: 3000, unitId: kg.id }],
  });
  await collectedService({
    vehicleId: v2.id,
    driver: d2,
    clientId: c1.id,
    label: reqA.folio,
    externalRequestId: reqA.id,
    requestSequence: 2,
    discharges: [{ wasteTypeId: ordinary.id, quantity: 6, unitId: ton.id }],
  });
  await collectedService({
    vehicleId: v3.id,
    driver: d3,
    clientId: c1.id,
    label: reqA.folio,
    externalRequestId: reqA.id,
    requestSequence: 3,
    discharges: [{ wasteTypeId: respel.id, quantity: 1000, unitId: kg.id }],
    manifestNumber: `MAN-${RUN}-A3`,
  });

  const allWeekdays = [...WEEKDAY_CODES];
  const routeR1 = await prisma.routeTemplate.create({
    data: {
      organizationId,
      name: `${TAG} ${RUN} Ruta R1 (cliente con contrato)`,
      vehicleId: v3.id,
      driverId: d3.id,
      disposalSiteId: site.id,
      weekdays: allWeekdays,
      startDate: addDays(today, -1),
      stops: {
        create: [
          {
            clientId: c1.id,
            address: 'Calle de pruebas 1',
            wasteTypes: {
              create: [
                {
                  organizationId,
                  wasteTypeId: ordinary.id,
                  declaredQuantity: 1000,
                  measurementUnitId: kg.id,
                },
              ],
            },
          },
        ],
      },
    },
    include: { stops: true },
  });
  await collectedService({
    vehicleId: v3.id,
    driver: d3,
    clientId: c1.id,
    label: routeR1.name ?? 'Ruta R1',
    sourceType: 'FIXED_ROUTE',
    fixedRouteId: routeR1.id,
    fixedRouteStopId: routeR1.stops[0].id,
    discharges: [{ wasteTypeId: ordinary.id, quantity: 1000, unitId: kg.id }],
  });
  await prisma.routeTemplate.create({
    data: {
      organizationId,
      name: `${TAG} ${RUN} Ruta R2 (contrato vencido)`,
      vehicleId: v4.id,
      driverId: d4.id,
      disposalSiteId: site.id,
      weekdays: allWeekdays,
      startDate: addDays(today, -1),
      stops: {
        create: [
          {
            clientId: c3.id,
            address: 'Calle de pruebas 3',
            wasteTypes: {
              create: [{ organizationId, wasteTypeId: ordinary.id }],
            },
          },
        ],
      },
    },
  });

  await collectedService({
    vehicleId: v4.id,
    driver: d4,
    clientId: c1.id,
    label: reqD.folio,
    externalRequestId: reqD.id,
    requestSequence: 1,
    discharges: [{ wasteTypeId: ordinary.id, quantity: 20, unitId: bag.id }],
  });

  for (const [vehicle, driver] of [
    [v1, d1],
    [v2, d2],
    [v3, d3],
    [v4, d4],
  ] as const) {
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
  }

  async function clientDelivery(input: {
    externalRequestId: string | null;
    requestSequence: number | null;
    referenceWasteRequestId: string | null;
    label: string;
    quantity: number;
    unitId: string;
  }) {
    return prisma.tripStop.create({
      data: {
        organizationId,
        sourceType: 'AD_HOC',
        status: 'PROGRAMADO',
        isClientDelivery: true,
        vehicleId: vc1.id,
        clientId: c1.id,
        driverId: dc1.id,
        driverName: dc1.name,
        serviceDate: today,
        pickupTime: '09:00',
        label: input.label,
        externalRequestId: input.externalRequestId,
        requestSequence: input.requestSequence,
        referenceWasteRequestId: input.referenceWasteRequestId,
        wasteTypes: {
          create: [
            {
              organizationId,
              wasteTypeId: ordinary.id,
              declaredQuantity: input.quantity,
              measurementUnitId: input.unitId,
            },
          ],
        },
      },
    });
  }
  await clientDelivery({
    externalRequestId: reqE.id,
    requestSequence: 1,
    referenceWasteRequestId: null,
    label: reqE.folio,
    quantity: 2,
    unitId: ton.id,
  });
  await clientDelivery({
    externalRequestId: null,
    requestSequence: null,
    referenceWasteRequestId: reqE.id,
    label: `Entrega adicional ${reqE.folio}`,
    quantity: 1000,
    unitId: kg.id,
  });

  console.log(
    `Datos de prueba Etapa 2 creados (corrida ${RUN}) en ${org.name}.`,
  );
  if (archived.vehicles + archived.requests + archived.routes > 0) {
    console.log(
      `Corrida anterior archivada: ${archived.vehicles} vehículos, ${archived.requests} solicitudes, ${archived.routes} rutas.`,
    );
  }
  console.table([
    { clave: 'C1', dato: c1.name },
    { clave: 'C2', dato: c2.name },
    { clave: 'C3', dato: c3.name },
    {
      clave: 'A',
      dato: `${reqA.folio} · 10.000 kg (6.000 RESPEL + 4 t ${ordinary.name})`,
    },
    { clave: 'B', dato: `${reqB.folio} · 3.000 kg` },
    { clave: 'D', dato: `${reqD.folio} · 20 bolsas (sin kg)` },
    { clave: 'E', dato: `${reqE.folio} · 5 t, flota del cliente` },
    {
      clave: 'V1',
      dato: `${v1.plate} · A (2.000 kg RESPEL) + B (3.000 kg) en PENDIENTE_INGRESO`,
    },
    {
      clave: 'V2',
      dato: `${v2.plate} · tara 8.000 kg · A (6 t) en PENDIENTE_INGRESO`,
    },
    {
      clave: 'V3',
      dato: `${v3.plate} · A (1.000 kg RESPEL) + ruta R1 (1.000 kg) en PENDIENTE_INGRESO`,
    },
    {
      clave: 'V4',
      dato: `${v4.plate} · D (20 bolsas) en PENDIENTE_INGRESO · ruta R2 fuera de vigencia`,
    },
    {
      clave: 'VC1',
      dato: `${vc1.plate} · E (2 t) + adicional de E (1.000 kg) por registrar llegada`,
    },
    { clave: 'Báscula', dato: `${scale.name} (${scale.code})` },
    {
      clave: 'Hoy',
      dato: `${today.toISOString().slice(0, 10)} (${todayCode})`,
    },
  ]);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
