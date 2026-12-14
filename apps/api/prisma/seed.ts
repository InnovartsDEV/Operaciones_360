import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import type { ConfigService } from '@nestjs/config';
import type { MailPort } from '../src/modules/platform/mail/domain/ports/mail.port';
import { createAuth } from '../src/lib/Auth';
import {
  CUANDO,
  CUANDO_OPTIONS,
  DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
  DOCUMENT_CATALOG_CODES,
  DONDE_SE_VE_OPTIONS,
  normalizeDocumentNumber,
  type SelectOption,
} from '@repo/shared';
import { TIPO_RESIDUO_DEFAULTS } from './seed-data/tipo-residuo';
import { TIPO_VEHICULO_DEFAULTS } from './seed-data/tipo-vehiculo';
import { CELDA_TRATAMIENTO_DEFAULTS } from './seed-data/celda-tratamiento';
import { TIPO_RESIDUO_CELDA_DEFAULTS } from './seed-data/tipo-residuo-celda';
import { ensureStandardMeasurementUnits } from '../src/lib/measurement-units';

const SUPERADMIN_EMAIL = 'superadmin@bioger.com';
const SUPERADMIN_PASSWORD = 'Bioger#2026';
const SUPERADMIN_NAME = 'Super Administrador';
const ORG_NAME = 'BIOGER';
const ORG_SLUG = 'bioger';
const ORG_NIT = process.env.SEED_ORG_NIT ?? '900000000-0';

type SystemParameterTypeSeed = {
  code: string;
  name: string;
  description?: string;
  attributeDefinitions: {
    name: string;
    label: string;
    type: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'SELECT' | 'FILE';
    required: boolean;
    displayOrder: number;
    options?: SelectOption[];
  }[];
};

const SYSTEM_PARAMETER_TYPES: SystemParameterTypeSeed[] = [
  {
    code: 'UNIDAD_MEDIDA',
    name: 'Unidad de Medida',
    attributeDefinitions: [
      {
        name: 'factor_conversion',
        label: 'Factor de conversión',
        type: 'NUMBER',
        required: true,
        displayOrder: 0,
      },
    ],
  },
  {
    code: 'MOTIVO_RECHAZO',
    name: 'Motivo de Rechazo',
    attributeDefinitions: [],
  },
  {
    code: 'TIPO_VEHICULO',
    name: 'Tipo de Vehículo',
    attributeDefinitions: [],
  },
  {
    code: 'TIPO_DOCUMENTO',
    name: 'Tipo de Documento',
    attributeDefinitions: [],
  },
  {
    code: 'FRECUENCIA_RECOLECCION',
    name: 'Frecuencia de Recolección',
    attributeDefinitions: [],
  },
  {
    code: DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
    name: 'Origen del Residuo',
    description:
      'Corriente u origen del residuo que el operador de báscula registra por cliente y residuo al ingreso al sitio de disposición.',
    attributeDefinitions: [],
  },
  {
    code: DOCUMENT_CATALOG_CODES.clientDocument,
    name: 'Documentos que pide al cliente',
    description:
      'Documentos que el cliente sube: al solicitar el servicio, al autorizar la cotización, o que carga el personal internamente.',
    attributeDefinitions: [
      {
        name: 'cuando',
        label: '¿Cuándo se pide?',
        type: 'SELECT',
        required: true,
        displayOrder: 0,
        options: CUANDO_OPTIONS,
      },
      {
        name: 'maxFiles',
        label: 'Máximo de archivos permitidos',
        type: 'NUMBER',
        required: false,
        displayOrder: 1,
      },
      {
        name: 'url',
        label: 'Archivo para descargar y firmar (opcional)',
        type: 'FILE',
        required: false,
        displayOrder: 2,
      },
    ],
  },
  {
    code: DOCUMENT_CATALOG_CODES.deliverableDocument,
    name: 'Documentos que entrega al cliente',
    description:
      'Documentos que la empresa entrega al cliente: formatos descargables, política de datos, anexos de la cotización o documentos por solicitud (ej. contrato).',
    attributeDefinitions: [
      {
        name: 'dondeSeVe',
        label: '¿Dónde se ve?',
        type: 'SELECT',
        required: true,
        displayOrder: 0,
        options: DONDE_SE_VE_OPTIONS,
      },
      {
        name: 'url',
        label: 'Archivo',
        type: 'FILE',
        required: false,
        displayOrder: 1,
      },
      {
        name: 'maxFiles',
        label: 'Máximo de archivos permitidos',
        type: 'NUMBER',
        required: false,
        displayOrder: 2,
      },
    ],
  },
];

const DOCUMENTO_REQUERIDO_DEFAULTS = [
  {
    code: 'RUT',
    name: 'RUT actualizado',
    attributes: { cuando: CUANDO.SOLICITUD_OBLIGATORIO },
  },
  {
    code: 'CAMARA_COMERCIO',
    name: 'Cámara de Comercio (vigencia no mayor a 30 días)',
    attributes: { cuando: CUANDO.SOLICITUD_OBLIGATORIO },
  },
  {
    code: 'CEDULA_REP_LEGAL',
    name: 'Cédula del representante legal',
    attributes: { cuando: CUANDO.SOLICITUD_OBLIGATORIO },
  },
  {
    code: 'CERTIFICACION_BANCARIA',
    name: 'Certificación bancaria',
    attributes: { cuando: CUANDO.SOLICITUD_OBLIGATORIO },
  },
  {
    code: 'COTIZACION',
    name: 'Documento de cotización',
    attributes: { cuando: CUANDO.INTERNO, maxFiles: 3 },
  },
  {
    code: 'SOPORTE',
    name: 'Documento de soporte',
    attributes: { cuando: CUANDO.AMBOS_OPCIONAL },
  },
  {
    code: 'POLITICA_TRATAMIENTO_DATOS',
    name: 'Política de tratamiento de datos',
    attributes: { cuando: CUANDO.AMBOS_OPCIONAL },
  },
  {
    code: 'AUTORIZACION_DATACREDITO',
    name: 'Autorización para consulta en Datacrédito',
    attributes: { cuando: CUANDO.AMBOS_OPCIONAL },
  },
];

const TIPO_DOCUMENTO_DEFAULTS = [
  { code: 'NIT', name: 'NIT' },
  { code: 'CC', name: 'Cédula de ciudadanía' },
  { code: 'CE', name: 'Cédula de extranjería' },
  { code: 'PP', name: 'Pasaporte' },
  { code: 'TI', name: 'Tarjeta de identidad' },
];

const ORIGEN_RESIDUO_DEFAULTS = [
  { code: 'INDUSTRIAL', name: 'Industrial' },
  { code: 'HOSPITALARIO', name: 'Hospitalario y similar' },
  { code: 'COMERCIAL', name: 'Comercial' },
  { code: 'INSTITUCIONAL', name: 'Institucional' },
  { code: 'DOMICILIARIO', name: 'Domiciliario' },
  { code: 'AGROPECUARIO', name: 'Agropecuario' },
  { code: 'CONSTRUCCION_DEMOLICION', name: 'Construcción y demolición' },
];

const noopMailer: MailPort = {
  async sendVerificationEmail() {},
  async sendResetPassword() {},
  async sendInvitationEmail() {},
  async sendWasteRequestClientValidationAlert() {},
  async sendWasteRequestNewClientVerificationAlert() {},
  async sendWasteRequestCarteraRetainedAlert() {},
  async sendWasteRequestProgressNotice() {},
  async sendWasteRequestPendingSiesaValidationAlert() {},
  async sendClientPortalInvitation() {},
  async sendClientPortalAccessGranted() {},
  async sendClientPasswordReset() {},
  async sendDriverPortalInvitation() {},
  async sendUpcomingServiceReminder() {},
  async sendQuotationReadyEmail() {},
  async sendWasteRequestClientRejectionAlert() {},
  async sendWasteRequestClientAcceptanceAlert() {},
  async sendClientDeliveryScheduledAlert() {},
  async sendUrgentServiceCrewAlert() {},
  async sendAssignmentNotice() {},
  async sendCollectionRecordedEmail() {},
  async sendWorkflowNotice() {},
  async sendDeliveryProposalStaffAlert() {},
  async sendDeliveryProposalDecision() {},
};

const config = {
  get: (key: string) => process.env[key],
} as unknown as ConfigService;

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL as string,
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const auth = createAuth(prisma, noopMailer, config);

  let superadmin = await prisma.user.findUnique({
    where: { email: SUPERADMIN_EMAIL },
  });
  if (!superadmin) {
    const { user } = await auth.api.createUser({
      body: {
        email: SUPERADMIN_EMAIL,
        password: SUPERADMIN_PASSWORD,
        name: SUPERADMIN_NAME,
        role: 'superadmin',
        data: { emailVerified: true },
      },
    });
    superadmin = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    console.log(`Superadmin creado: ${SUPERADMIN_EMAIL}`);
  } else {
    console.log(`Superadmin ya existe: ${SUPERADMIN_EMAIL}, se omite`);
  }

  const org = await prisma.organization.findUnique({
    where: { slug: ORG_SLUG },
  });
  if (!org) {
    await auth.api.createOrganization({
      body: {
        name: ORG_NAME,
        slug: ORG_SLUG,
        nit: ORG_NIT,
        userId: superadmin.id,
      },
    });
    console.log(`Organización creada: ${ORG_NAME}`);
  } else if (!org.nit && process.env.SEED_ORG_NIT) {
    await prisma.organization.update({
      where: { id: org.id },
      data: { nit: normalizeDocumentNumber(ORG_NIT) },
    });
    console.log(`NIT asignado a la organización: ${ORG_NAME}`);
  } else {
    console.log(`Organización ya existe: ${ORG_NAME}, se omite`);
  }

  for (const type of SYSTEM_PARAMETER_TYPES) {
    const existing = await prisma.parameterType.findFirst({
      where: { code: type.code, isSystem: true, organizationId: null },
    });
    if (!existing) {
      await prisma.parameterType.create({
        data: {
          code: type.code,
          name: type.name,
          description: type.description ?? null,
          organizationId: null,
          isSystem: true,
          attributeDefinitions: {
            create: type.attributeDefinitions.map((def) => ({
              ...def,
              options: def.options as Prisma.InputJsonValue | undefined,
            })),
          },
        },
      });
      console.log(`Tipo de parámetro de sistema creado: ${type.code}`);
    } else {
      console.log(
        `Tipo de parámetro de sistema ya existe: ${type.code}, se omite`,
      );
      for (const def of type.attributeDefinitions) {
        const existingAttr = await prisma.parameterTypeAttribute.findFirst({
          where: { parameterTypeId: existing.id, name: def.name },
        });
        if (!existingAttr) {
          await prisma.parameterTypeAttribute.create({
            data: {
              parameterTypeId: existing.id,
              ...def,
              options: def.options as Prisma.InputJsonValue | undefined,
            },
          });
          console.log(`  Atributo agregado a ${type.code}: ${def.name}`);
        } else if (
          existingAttr.label !== def.label ||
          existingAttr.type !== def.type ||
          existingAttr.required !== def.required
        ) {
          await prisma.parameterTypeAttribute.update({
            where: { id: existingAttr.id },
            data: {
              label: def.label,
              type: def.type,
              required: def.required,
            },
          });
          console.log(`  Atributo actualizado en ${type.code}: ${def.name}`);
        }
      }
    }
  }

  const seededOrg = await prisma.organization.findUniqueOrThrow({
    where: { slug: ORG_SLUG },
  });
  async function seedOrgParameters(
    typeCode: string,
    defaults: {
      code: string;
      name: string;
      description?: string;
      attributes?: Record<string, unknown>;
    }[],
    label: string,
  ) {
    const type = await prisma.parameterType.findFirstOrThrow({
      where: { code: typeCode, isSystem: true, organizationId: null },
    });
    for (const item of defaults) {
      const existing = await prisma.parameter.findFirst({
        where: {
          parameterTypeId: type.id,
          organizationId: seededOrg.id,
          code: item.code,
        },
      });
      if (!existing) {
        await prisma.parameter.create({
          data: {
            parameterTypeId: type.id,
            organizationId: seededOrg.id,
            code: item.code,
            name: item.name,
            description: item.description ?? null,
            active: true,
            attributes: (item.attributes ?? {}) as Prisma.InputJsonValue,
          },
        });
        console.log(`${label} creado: ${item.code}`);
      } else {
        console.log(`${label} ya existe: ${item.code}, se omite`);
      }
    }
  }

  await seedOrgParameters(
    DOCUMENT_CATALOG_CODES.clientDocument,
    DOCUMENTO_REQUERIDO_DEFAULTS,
    'Documento requerido (RN-08)',
  );
  await seedOrgParameters(
    'TIPO_DOCUMENTO',
    TIPO_DOCUMENTO_DEFAULTS,
    'Tipo de documento',
  );
  for (const item of TIPO_RESIDUO_DEFAULTS) {
    const existing = await prisma.itemType.findFirst({
      where: { organizationId: seededOrg.id, code: item.code, deletedAt: null },
    });
    if (existing) {
      console.log(`Tipo de residuo ya existe: ${item.code}, se omite`);
      continue;
    }
    const respel = item.attributes.codigo_respel;
    const codigoRespel =
      typeof respel === 'string' && respel.trim() !== '' ? respel.trim() : null;
    await prisma.itemType.create({
      data: {
        organizationId: seededOrg.id,
        code: item.code,
        name: item.name,
        description: item.description ?? null,
        wasteProfile: {
          create: {
            respelCode: codigoRespel,
            hazardous:
              item.attributes.peligroso === true || codigoRespel !== null,
            ordinary: item.attributes.ordinario === true,
          },
        },
      },
    });
    console.log(`Tipo de residuo creado: ${item.code}`);
  }
  for (const item of CELDA_TRATAMIENTO_DEFAULTS) {
    const existingSite = await prisma.location.findFirst({
      where: { organizationId: seededOrg.id, code: item.code, deletedAt: null },
    });
    if (existingSite) {
      console.log(`Celda de disposición ya existe: ${item.code}, se omite`);
    } else {
      await prisma.location.create({
        data: {
          organizationId: seededOrg.id,
          code: item.code,
          name: item.name,
        },
      });
      console.log(`Celda de disposición creada: ${item.code}`);
    }
    const existingTreatment = await prisma.wasteTreatment.findFirst({
      where: { organizationId: seededOrg.id, code: item.code, deletedAt: null },
    });
    if (existingTreatment) {
      console.log(`Tratamiento ya existe: ${item.code}, se omite`);
    } else {
      await prisma.wasteTreatment.create({
        data: {
          organizationId: seededOrg.id,
          code: item.code,
          name: item.name,
        },
      });
      console.log(`Tratamiento creado: ${item.code}`);
    }
  }
  const celdaCodes = CELDA_TRATAMIENTO_DEFAULTS.map((item) => item.code);
  const [seededSites, seededTreatments, seededWasteTypes] = await Promise.all([
    prisma.location.findMany({
      where: {
        organizationId: seededOrg.id,
        code: { in: celdaCodes },
        deletedAt: null,
      },
      select: { id: true, code: true },
    }),
    prisma.wasteTreatment.findMany({
      where: {
        organizationId: seededOrg.id,
        code: { in: celdaCodes },
        deletedAt: null,
      },
      select: { id: true, code: true },
    }),
    prisma.itemType.findMany({
      where: {
        organizationId: seededOrg.id,
        code: { in: Object.keys(TIPO_RESIDUO_CELDA_DEFAULTS) },
        deletedAt: null,
      },
      select: { id: true, code: true },
    }),
  ]);
  const siteByCode = new Map(seededSites.map((site) => [site.code, site.id]));
  const treatmentByCode = new Map(seededTreatments.map((t) => [t.code, t.id]));
  let linkedWasteTypes = 0;
  for (const wasteType of seededWasteTypes) {
    const celdaCode = TIPO_RESIDUO_CELDA_DEFAULTS[wasteType.code];
    const tratamientoId = treatmentByCode.get(celdaCode);
    const disposalSiteId = siteByCode.get(celdaCode);
    if (!tratamientoId || !disposalSiteId) {
      console.log(
        `Celda/tratamiento no encontrado para ${wasteType.code}: ${celdaCode}`,
      );
      continue;
    }
    await prisma.wasteTreatmentRule.upsert({
      where: {
        tratamientoId_wasteTypeId: { tratamientoId, wasteTypeId: wasteType.id },
      },
      create: { tratamientoId, wasteTypeId: wasteType.id, disposalSiteId },
      update: { disposalSiteId },
    });
    linkedWasteTypes++;
  }
  console.log(
    `Tipos de residuo vinculados a tratamiento y celda: ${linkedWasteTypes}`,
  );
  await seedOrgParameters(
    DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
    ORIGEN_RESIDUO_DEFAULTS,
    'Origen del residuo',
  );

  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true },
  });
  for (const organization of organizations) {
    const units = await ensureStandardMeasurementUnits(prisma, organization.id);
    console.log(
      `Unidades de medida en ${organization.name}: ${units.created} creadas, ${units.updated} actualizadas`,
    );
    if (units.deactivated.length > 0) {
      console.log(
        `  Desactivadas (revisar remapeo): ${units.deactivated.join(', ')}`,
      );
    }
    const kgUnit = await prisma.parameter.findFirst({
      where: {
        organizationId: organization.id,
        code: 'KG',
        deletedAt: null,
        parameterType: { code: 'UNIDAD_MEDIDA' },
      },
      select: { id: true },
    });
    if (kgUnit) {
      const filled = await prisma.itemType.updateMany({
        where: {
          organizationId: organization.id,
          defaultMeasurementUnitId: null,
        },
        data: { defaultMeasurementUnitId: kgUnit.id },
      });
      console.log(
        `Tipos de residuo con KG por defecto en ${organization.name}: ${filled.count}`,
      );
    }
  }

  const vehicleTypeParameterType = await prisma.parameterType.findFirstOrThrow({
    where: { code: 'TIPO_VEHICULO', isSystem: true, organizationId: null },
  });
  for (const item of TIPO_VEHICULO_DEFAULTS) {
    let vehicleType = await prisma.parameter.findFirst({
      where: {
        parameterTypeId: vehicleTypeParameterType.id,
        organizationId: seededOrg.id,
        code: item.code,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!vehicleType) {
      vehicleType = await prisma.parameter.create({
        data: {
          parameterTypeId: vehicleTypeParameterType.id,
          organizationId: seededOrg.id,
          code: item.code,
          name: item.name,
          active: true,
          attributes: {},
        },
        select: { id: true },
      });
      console.log(`Tipo de vehículo creado: ${item.code}`);
    } else {
      console.log(`Tipo de vehículo ya existe: ${item.code}, se omite`);
    }
    for (const axle of item.axleConfigurations) {
      const existingAxle = await prisma.axleConfiguration.findFirst({
        where: {
          vehicleTypeId: vehicleType.id,
          designacion: axle.designacion,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (existingAxle) continue;
      await prisma.axleConfiguration.create({
        data: {
          organizationId: seededOrg.id,
          vehicleTypeId: vehicleType.id,
          ...axle,
        },
      });
      console.log(
        `  Configuración de ejes creada: ${item.code} ${axle.designacion}`,
      );
    }
  }

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
