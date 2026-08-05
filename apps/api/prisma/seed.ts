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

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
