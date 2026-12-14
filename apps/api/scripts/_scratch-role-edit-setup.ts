import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import type { ConfigService } from '@nestjs/config';
import type { MailPort } from '../src/modules/platform/mail/domain/ports/mail.port';
import { createAuth } from '../src/lib/Auth';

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
  const pool = new Pool({ connectionString: process.env.DATABASE_URL as string });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const auth = createAuth(prisma, noopMailer, config);

  const org = await prisma.organization.findUniqueOrThrow({ where: { slug: 'bioger' } });

  const email = 'test.editor@bioger.com';
  const password = 'TestRole#2026';
  const roleName = 'editor_solicitudes_test';
  const permission = { wasteRequest: ['read', 'update'] };

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const { user: created } = await auth.api.createUser({
      body: { email, password, name: 'Editor de Prueba', data: { emailVerified: true, status: true } },
    });
    user = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
    console.log(`Usuario creado: ${email} / ${password}`);
  } else {
    console.log(`Usuario ya existe: ${email}`);
  }

  const existingRole = await prisma.organizationRole.findFirst({
    where: { organizationId: org.id, role: roleName },
  });
  if (existingRole) {
    await prisma.organizationRole.update({
      where: { id: existingRole.id },
      data: { permission: JSON.stringify(permission), active: true },
    });
  } else {
    await prisma.organizationRole.create({
      data: { organizationId: org.id, role: roleName, permission: JSON.stringify(permission), active: true },
    });
  }
  console.log(`Rol "${roleName}" con permisos: ${JSON.stringify(permission)}`);

  const member = await prisma.member.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: user.id } },
    update: { role: roleName },
    create: { organizationId: org.id, userId: user.id, role: roleName, createdAt: new Date() },
  });
  console.log(`Miembro: ${member.id} en org ${org.name} con rol "${roleName}"`);

  console.log(`\nCredenciales:\n  email: ${email}\n  password: ${password}\n  organizacion: ${org.name}\n  rol custom: ${roleName}\n  permisos: wasteRequest -> read, update (nada mas: sin delete, decideCartera, assignMember, validateClient, export, create; sin acceso a ningun otro recurso del panel admin)`);

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
