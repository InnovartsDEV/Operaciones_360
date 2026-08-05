import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import type { ConfigService } from '@nestjs/config';
import type { MailPort } from '../src/modules/mail/domain/ports/mail.port';
import { createAuth } from '../src/lib/Auth';

const SUPERADMIN_EMAIL = 'superadmin@bioger.com';
const SUPERADMIN_PASSWORD = 'Bioger#2026';
const SUPERADMIN_NAME = 'Super Administrador';
const ORG_NAME = 'BIOGER';
const ORG_SLUG = 'bioger';

type SystemParameterTypeSeed = {
  code: string;
  name: string;
  attributeDefinitions: {
    name: string;
    label: string;
    type: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'SELECT';
    required: boolean;
    displayOrder: number;
  }[];
};

const SYSTEM_PARAMETER_TYPES: SystemParameterTypeSeed[] = [
  { code: 'TIPO_RESIDUO', name: 'Tipo de Residuo', attributeDefinitions: [] },
  {
    code: 'UNIDAD_MEDIDA',
    name: 'Unidad de Medida',
    attributeDefinitions: [
      {
        name: 'factor_conversion',
        label: 'Factor de conversión',
        type: 'NUMBER',
        required: false,
        displayOrder: 0,
      },
    ],
  },
  { code: 'MOTIVO_RECHAZO', name: 'Motivo de Rechazo', attributeDefinitions: [] },
  {
    code: 'TIPO_VEHICULO',
    name: 'Tipo de Vehículo',
    attributeDefinitions: [
      {
        name: 'capacidad_maxima',
        label: 'Capacidad máxima',
        type: 'NUMBER',
        required: true,
        displayOrder: 0,
      },
    ],
  },
  // Catálogos del formulario de solicitud de recolección (CU-01, bioger-360).
  { code: 'TIPO_DOCUMENTO', name: 'Tipo de Documento', attributeDefinitions: [] },
  {
    code: 'FRECUENCIA_RECOLECCION',
    name: 'Frecuencia de Recolección',
    attributeDefinitions: [],
  },
  // RN-08: lista de documentos obligatorios para clientes nuevos, editable
  // por comercial sin desplegar. Provisional al alta: RUT, Cámara de
  // Comercio, cédula del representante legal, certificación bancaria.
  { code: 'DOCUMENTO_REQUERIDO', name: 'Documento Requerido (cliente nuevo)', attributeDefinitions: [] },
];

const DOCUMENTO_REQUERIDO_DEFAULTS = [
  { code: 'RUT', name: 'RUT actualizado' },
  { code: 'CAMARA_COMERCIO', name: 'Cámara de Comercio (vigencia no mayor a 30 días)' },
  { code: 'CEDULA_REP_LEGAL', name: 'Cédula del representante legal' },
  { code: 'CERTIFICACION_BANCARIA', name: 'Certificación bancaria' },
];

const noopMailer: MailPort = {
  async sendVerificationEmail() {},
  async sendResetPassword() {},
  async sendInvitationEmail() {},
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
      body: { name: ORG_NAME, slug: ORG_SLUG, userId: superadmin.id },
    });
    console.log(`Organización creada: ${ORG_NAME}`);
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
          organizationId: null,
          isSystem: true,
          attributeDefinitions: { create: type.attributeDefinitions },
        },
      });
      console.log(`Tipo de parámetro de sistema creado: ${type.code}`);
    } else {
      console.log(`Tipo de parámetro de sistema ya existe: ${type.code}, se omite`);
    }
  }

  const seededOrg = await prisma.organization.findUniqueOrThrow({
    where: { slug: ORG_SLUG },
  });
  const documentoRequeridoType = await prisma.parameterType.findFirstOrThrow({
    where: { code: 'DOCUMENTO_REQUERIDO', isSystem: true, organizationId: null },
  });
  for (const doc of DOCUMENTO_REQUERIDO_DEFAULTS) {
    const existing = await prisma.parameter.findFirst({
      where: {
        parameterTypeId: documentoRequeridoType.id,
        organizationId: seededOrg.id,
        code: doc.code,
      },
    });
    if (!existing) {
      await prisma.parameter.create({
        data: {
          parameterTypeId: documentoRequeridoType.id,
          organizationId: seededOrg.id,
          code: doc.code,
          name: doc.name,
          active: true,
        },
      });
      console.log(`Documento requerido (RN-08) creado: ${doc.code}`);
    } else {
      console.log(`Documento requerido (RN-08) ya existe: ${doc.code}, se omite`);
    }
  }

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
