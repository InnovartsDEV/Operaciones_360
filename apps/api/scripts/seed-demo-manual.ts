import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { asItemUnit, itemUnitWhere } from '../src/lib/tariff-rows';

const ORG_SLUG = process.env.SEED_ORG_SLUG ?? 'bioger';
const CLIENT_CODE = 'DEMO-MANUAL';
const DEMO_DOMAIN = 'example.com';
const COMERCIAL_EMAIL =
  process.env.DEMO_COMERCIAL_EMAIL ?? `laura.gomez@${DEMO_DOMAIN}`;
const VEHICLE_PLATE = 'BGR360';
const DRIVER_EMAIL = `carlos.rojas@${DEMO_DOMAIN}`;

const pool = new Pool({ connectionString: process.env.DATABASE_URL as string });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function cleanPrevious(organizationId: string) {
  const now = new Date();
  await prisma.client.updateMany({
    where: {
      organizationId,
      OR: [{ document: '901555777-3' }, { email: `compras@${DEMO_DOMAIN}` }],
      deletedAt: { not: null },
    },
    data: {
      document: `DEMO-X${Date.now().toString(36)}`,
      email: null,
      billingEmail: null,
      documentNumber: null,
    },
  });
  const clients = await prisma.client.findMany({
    where: { organizationId, code: CLIENT_CODE, deletedAt: null },
    select: { id: true },
  });
  const clientIds = clients.map((c) => c.id);
  const requests = await prisma.order.findMany({
    where: { organizationId, clientId: { in: clientIds }, deletedAt: null },
    select: { id: true },
  });
  const requestIds = requests.map((r) => r.id);
  const vehicles = await prisma.vehicle.findMany({
    where: { organizationId, plate: VEHICLE_PLATE, deletedAt: null },
    select: { id: true },
  });
  const vehicleIds = vehicles.map((v) => v.id);
  await prisma.weighing.deleteMany({
    where: {
      organizationId,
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
    data: {
      isActive: false,
      deletedAt: now,
      plate: `${VEHICLE_PLATE}-X${Date.now().toString(36)}`,
    },
  });
  await prisma.driver.updateMany({
    where: { organizationId, email: DRIVER_EMAIL, deletedAt: null },
    data: {
      isActive: false,
      deletedAt: now,
      numberDocument: `X${Date.now().toString(36)}`,
      userId: null,
    },
  });
  await prisma.clienteTarifaResiduo.deleteMany({
    where: { clientId: { in: clientIds } },
  });
  await prisma.clienteTarifaVehiculo.deleteMany({
    where: { clientId: { in: clientIds } },
  });
  await prisma.clientPortalAccount.deleteMany({
    where: { clientId: { in: clientIds } },
  });
  await prisma.client.updateMany({
    where: { id: { in: clientIds } },
    data: {
      isActive: false,
      deletedAt: now,
      code: `DEMO-X${Date.now().toString(36)}`,
      document: `DEMO-X${Date.now().toString(36)}`,
      email: null,
      billingEmail: null,
      documentNumber: null,
    },
  });
  return {
    clients: clientIds.length,
    requests: requestIds.length,
    vehicles: vehicleIds.length,
  };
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
  if (!kg) throw new Error('No existe la unidad de medida KG.');
  const links = await prisma.wasteTreatmentRule.findMany({
    where: {
      disposalSiteId: { not: null },
      tratamiento: { organizationId, active: true, deletedAt: null },
      wasteType: { organizationId, active: true, deletedAt: null },
    },
    include: {
      wasteType: { include: { wasteProfile: true } },
      tratamiento: true,
    },
  });
  const existingDemo = await prisma.tariff
    .findFirst({
      where: {
        organizationId,
        name: { startsWith: 'Tarifa demo' },
        ...itemUnitWhere(),
      },
      include: { wasteDimension: true },
    })
    .then((row) => (row ? asItemUnit(row) : null));
  const taken = await prisma.tariff
    .findMany({
      where: { organizationId, ...itemUnitWhere({ measurementUnitId: kg.id }) },
      select: {
        itemTypeId: true,
        measurementUnitId: true,
        name: true,
        wasteDimension: { select: { treatmentId: true } },
      },
    })
    .then((rows) => rows.map(asItemUnit));
  const isFree = (l: { wasteTypeId: string; tratamientoId: string }) =>
    !taken.some(
      (t) =>
        t.wasteTypeId === l.wasteTypeId && t.tratamientoId === l.tratamientoId,
    );
  const reuse = existingDemo
    ? links.find(
        (l) =>
          l.wasteTypeId === existingDemo.wasteTypeId &&
          l.tratamientoId === existingDemo.tratamientoId,
      )
    : undefined;
  const clean = reuse
    ? [reuse]
    : links.filter(
        (l) =>
          isFree(l) &&
          !/prueba|qa|test/i.test(`${l.wasteType.name} ${l.tratamiento.name}`),
      );
  let pick =
    clean.find(
      (l) =>
        !l.wasteType.wasteProfile?.hazardous &&
        /aceite|papel|cart|pl[aá]stic|lodo|org[aá]nic/i.test(l.wasteType.name),
    ) ??
    clean.find((l) => !l.wasteType.wasteProfile?.hazardous) ??
    clean[0];
  if (!pick) {
    const treatment = links.find(
      (l) =>
        l.tratamiento.active && !/prueba|qa|test/i.test(l.tratamiento.name),
    )?.tratamiento;
    const disposalSiteId = links.find((l) => l.disposalSiteId)?.disposalSiteId;
    if (!treatment || !disposalSiteId)
      throw new Error(
        'No hay tratamiento ni celda para crear el catálogo demo.',
      );
    const candidates = await prisma.itemType.findMany({
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        NOT: { wasteProfile: { is: { hazardous: true } } },
        name: { not: { contains: 'PRUEBA' } },
        OR: [
          { name: { contains: 'PLASTIC', mode: 'insensitive' } },
          { name: { contains: 'CARTON', mode: 'insensitive' } },
          { name: { contains: 'PAPEL', mode: 'insensitive' } },
        ],
      },
      take: 20,
    });
    const wasteType = candidates.find(
      (w) =>
        !/qa|test/i.test(w.name) &&
        isFree({ wasteTypeId: w.id, tratamientoId: treatment.id }),
    );
    if (!wasteType)
      throw new Error('No hay residuo no peligroso disponible para la demo.');
    const link = await prisma.wasteTreatmentRule.upsert({
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: treatment.id,
          wasteTypeId: wasteType.id,
        },
      },
      create: {
        tratamientoId: treatment.id,
        wasteTypeId: wasteType.id,
        disposalSiteId,
      },
      update: { disposalSiteId },
      include: {
        wasteType: { include: { wasteProfile: true } },
        tratamiento: true,
      },
    });
    pick = link;
  }
  if (!pick?.disposalSiteId)
    throw new Error('No hay residuo con tratamiento y celda configurados.');
  const axle = await prisma.configuracionEjes.findFirst({
    where: {
      organizationId,
      active: true,
      deletedAt: null,
      pesoMaximoKg: { gte: 8000 },
    },
    orderBy: { pesoMaximoKg: 'asc' },
  });
  if (!axle)
    throw new Error('No hay configuración de ejes activa con peso máximo.');
  return {
    kg,
    wasteType: pick.wasteType,
    treatment: pick.tratamiento,
    disposalSiteId: pick.disposalSiteId,
    axle,
  };
}

async function main() {
  const org = await prisma.organization.findUnique({
    where: { slug: ORG_SLUG },
  });
  if (!org) throw new Error(`No existe la organización ${ORG_SLUG}.`);
  const organizationId = org.id;
  const cleaned = await cleanPrevious(organizationId);
  if (process.argv.includes('--limpiar')) {
    console.log(JSON.stringify({ cleaned }));
    return;
  }
  const catalog = await findCatalog(organizationId);
  const comercial = await prisma.member.findFirst({
    where: { organizationId, user: { email: COMERCIAL_EMAIL } },
  });

  const residuoData = {
    organizationId,
    basis: 'ITEM_UNIT' as const,
    name: `Tarifa demo ${catalog.wasteType.name}`.slice(0, 120),
    itemTypeId: catalog.wasteType.id,
    measurementUnitId: catalog.kg.id,
    value: 850,
    annualIncreasePercent: 5,
    status: 'ACTIVA' as const,
    expiresAt: null,
    deletedAt: null,
  };
  const prevResiduo = await prisma.tariff.findFirst({
    where: {
      organizationId,
      ...itemUnitWhere({
        wasteTypeId: catalog.wasteType.id,
        tratamientoId: catalog.treatment.id,
        measurementUnitId: catalog.kg.id,
      }),
    },
  });
  const tarifaResiduo = prevResiduo
    ? await prisma.tariff.update({
        where: { id: prevResiduo.id },
        data: {
          ...residuoData,
          wasteDimension: { update: { treatmentId: catalog.treatment.id } },
        },
      })
    : await prisma.tariff.create({
        data: {
          ...residuoData,
          wasteDimension: { create: { treatmentId: catalog.treatment.id } },
        },
      });
  const vehiculoData = {
    organizationId,
    basis: 'VEHICLE_TYPE' as const,
    name: 'Tarifa demo transporte',
    vehicleTypeId: catalog.axle.vehicleTypeId,
    value: 450000,
    annualIncreasePercent: 5,
    status: 'ACTIVA' as const,
    expiresAt: null,
    deletedAt: null,
  };
  const prevVehiculo = await prisma.tariff.findFirst({
    where: {
      organizationId,
      basis: 'VEHICLE_TYPE',
      vehicleTypeId: catalog.axle.vehicleTypeId,
    },
  });
  const tarifaVehiculo = prevVehiculo
    ? await prisma.tariff.update({
        where: { id: prevVehiculo.id },
        data: vehiculoData,
      })
    : await prisma.tariff.create({ data: vehiculoData });

  const client = await prisma.client.create({
    data: {
      organizationId,
      code: CLIENT_CODE,
      name: 'Industrias Verdes del Valle S.A.S.',
      document: '901555777-3',
      documentNumber: '901555777',
      siesaVerified: true,
      isActive: true,
      contact: 'Andrea Molina',
      phone: '3157654321',
      email: `compras@${DEMO_DOMAIN}`,
      billingEmail: `facturacion@${DEMO_DOMAIN}`,
      address: 'Calle 15 # 32-40, Zona Industrial Acopi',
      city: 'Yumbo',
      deparment: 'Valle del Cauca',
      country: 'Colombia',
      economicActivity: 'Fabricación de productos plásticos',
      admissionDate: '2026-01-15',
      creditStatus: 'AL DIA',
      daysDelinquent: 0,
      legalRepresentative: 'Jorge Enrique Salazar',
      legalRepresentativeDocument: '16789456',
      legalRepresentativeDocumentPlace: 'Cali',
      idAssignedMember: comercial?.id ?? null,
      wasteProfile: {
        create: {
          validationType: 0,
          environmentalAuthorityNum: 'CVC-2026-0451',
        },
      },
    },
  });
  await prisma.clienteTarifaResiduo.create({
    data: { clientId: client.id, tarifaResiduoId: tarifaResiduo.id },
  });
  await prisma.clienteTarifaVehiculo.create({
    data: { clientId: client.id, tarifaVehiculoId: tarifaVehiculo.id },
  });

  const vehicle = await prisma.vehicle.create({
    data: {
      organizationId,
      plate: VEHICLE_PLATE,
      name: 'Camión recolector 1',
      vehicleTypeId: catalog.axle.vehicleTypeId,
      axleConfigurationId: catalog.axle.id,
      codigoRunt: 'RUNT-889912',
      isActive: true,
      requiresExitWeighing: true,
      tareWeight: 8210,
    },
  });
  const driver = await prisma.driver.create({
    data: {
      organizationId,
      name: 'Carlos Andrés Rojas',
      email: DRIVER_EMAIL,
      phone: '3104567890',
      typeDocument: 'CC',
      numberDocument: '1144567890',
      isActive: true,
    },
  });
  await prisma.vehicleAssignment.create({
    data: {
      organizationId,
      driverId: driver.id,
      vehicleId: vehicle.id,
      isActive: true,
    },
  });

  console.log(
    JSON.stringify({
      cleaned,
      clientId: client.id,
      clientEmail: client.email,
      vehicleId: vehicle.id,
      driverId: driver.id,
      wasteType: catalog.wasteType.name,
      treatment: catalog.treatment.name,
      axle: catalog.axle.designacion,
      comercialLinked: Boolean(comercial),
    }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
