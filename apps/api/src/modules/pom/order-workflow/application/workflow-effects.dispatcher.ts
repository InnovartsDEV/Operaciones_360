import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { WorkflowEmailRecipients } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  MAIL_PORT,
  type MailPort,
} from '../../../platform/mail/domain/ports/mail.port';
import { WorkflowDefinitionReader } from '../infrastructure/workflow-definition.reader';
import {
  effectRecipients,
  effectVariables,
  memberRoles,
  renderEffectMail,
} from '../domain/workflow-effect-mail';

const BATCH = 20;
const MAX_ATTEMPTS = 5;

type EffectParams = {
  to?: WorkflowEmailRecipients;
  subject?: string;
  body?: string;
  bodyHtml?: string;
  htmlEnabled?: boolean;
};

@Injectable()
export class WorkflowEffectsDispatcher {
  private readonly logger = new Logger('App - WorkflowEffects');
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly definitions: WorkflowDefinitionReader,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
  ) {}

  @Interval('workflow-effects', 5000)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.dispatchDue();
    } catch (error) {
      this.logger.error(
        'No se pudo revisar la bandeja de correos del flujo',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  async dispatchDue(): Promise<number> {
    const claimed = await this.prisma.$queryRaw<
      { id: string; attempts: number }[]
    >`
      UPDATE "workflow_effect_outbox"
      SET "attempts" = "attempts" + 1,
          "next_attempt_at" = now() + make_interval(mins => power(2, "attempts")::int)
      WHERE "id" IN (
        SELECT "id" FROM "workflow_effect_outbox"
        WHERE "status" = 'PENDING' AND "next_attempt_at" <= now()
        ORDER BY "created_at"
        LIMIT ${BATCH}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING "id", "attempts"`;
    for (const row of claimed) {
      await this.dispatch(row.id, row.attempts);
    }
    return claimed.length;
  }

  private async dispatch(id: string, attempts: number): Promise<void> {
    try {
      const entry = await this.prisma.workflowEffectOutbox.findUniqueOrThrow({
        where: { id },
        include: {
          organization: { select: { name: true } },
          statusChange: true,
          order: {
            select: {
              folio: true,
              clientId: true,
              client: {
                select: { name: true, email: true, billingEmail: true },
              },
              assignedMember: {
                select: { user: { select: { email: true, name: true } } },
              },
            },
          },
        },
      });
      const params = (entry.params ?? {}) as EffectParams;
      const to = params.to ?? {};
      const members =
        (to.roles?.length ?? 0) > 0
          ? await this.prisma.member.findMany({
              where: { organizationId: entry.organizationId },
              select: { role: true, user: { select: { email: true } } },
            })
          : [];
      const recipients = effectRecipients(to, {
        clientEmail:
          entry.order.client.billingEmail ?? entry.order.client.email,
        assigneeEmail: entry.order.assignedMember?.user.email ?? null,
        membersByRole: members.map((member) => ({
          email: member.user.email,
          roles: memberRoles(member.role),
        })),
      });
      if (recipients.length === 0) {
        await this.prisma.workflowEffectOutbox.update({
          where: { id },
          data: {
            status: 'SKIPPED',
            lastError: 'Sin destinatarios con correo',
          },
        });
        return;
      }
      const definition = await this.definitions.forVersion(
        entry.organizationId,
        entry.statusChange.workflowVersionId,
      );
      const mail = renderEffectMail(
        {
          subject: params.subject ?? '',
          body: params.body ?? '',
          bodyHtml: params.bodyHtml,
          htmlEnabled: params.htmlEnabled,
        },
        effectVariables(definition, {
          folio: entry.order.folio,
          clientName: entry.order.client.name,
          organizationName: entry.organization.name,
          assigneeName: entry.order.assignedMember?.user.name ?? null,
          from: entry.statusChange.fromStatus,
          to: entry.statusChange.toStatus,
          action: entry.statusChange.action,
          reason: entry.statusChange.reason,
        }),
      );
      await this.mailer.sendWorkflowNotice(recipients, mail, {
        organizationId: entry.organizationId,
        clientId: entry.order.clientId,
      });
      await this.prisma.workflowEffectOutbox.update({
        where: { id },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          recipients,
          lastError: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Correo del flujo ${id} sin enviar (intento ${attempts}): ${message}`,
      );
      await this.prisma.workflowEffectOutbox.update({
        where: { id },
        data: {
          lastError: message.slice(0, 500),
          ...(attempts >= MAX_ATTEMPTS ? { status: 'FAILED' } : {}),
        },
      });
    }
  }
}
