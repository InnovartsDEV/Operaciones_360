import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DELIVERY_PROPOSAL_KIND_LABELS,
  type ClientRecurringDelivery,
  type DeliveryProposal,
} from '@repo/shared';
import {
  MAIL_PORT,
  type DeliveryProposalStaffAlertDetails,
  type MailPort,
} from '../../../platform/mail/domain/ports/mail.port';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { RealtimeEventsService } from '../../../core/realtime/realtime-events.service';

const DECISION_NOTIFICATION_TYPE = 'DELIVERY_PROPOSAL_DECISION';

type StaffEvent = DeliveryProposalStaffAlertDetails['event'];

function joinUnique(values: (string | null)[]): string | null {
  const unique = [
    ...new Set(values.filter((value): value is string => !!value)),
  ];
  return unique.length > 0 ? unique.join(', ') : null;
}

function proposalSchedule(proposal: DeliveryProposal): string {
  if (proposal.kind === 'ENTREGA_RECURRENTE') {
    return `${proposal.recurringWeekdays.join(', ')} · del ${proposal.recurringFrom ?? '—'} al ${proposal.recurringTo ?? '—'}`;
  }
  return joinUnique(proposal.trips.map((trip) => trip.date)) ?? '—';
}

function proposalVehicles(proposal: DeliveryProposal) {
  return {
    pickupTime: joinUnique(proposal.trips.map((trip) => trip.time)),
    vehiclePlate: joinUnique(proposal.trips.map((trip) => trip.vehiclePlate)),
    driverName: joinUnique(proposal.trips.map((trip) => trip.driverName)),
  };
}

function proposalWastes(proposal: DeliveryProposal) {
  const byType = new Map<
    string,
    { wasteTypeName: string; quantity: number | null; unitName: string | null }
  >();
  for (const waste of proposal.trips.flatMap((trip) => trip.wastes)) {
    const current = byType.get(waste.wasteTypeId);
    if (!current) {
      byType.set(waste.wasteTypeId, {
        wasteTypeName: waste.wasteTypeName,
        quantity: waste.quantity,
        unitName: waste.measurementUnitName,
      });
      continue;
    }
    if (
      current.quantity !== null &&
      waste.quantity !== null &&
      current.unitName === waste.measurementUnitName
    ) {
      current.quantity += waste.quantity;
    }
  }
  return [...byType.values()];
}

@Injectable()
export class DeliveryProposalNotifier {
  private readonly logger = new Logger(DeliveryProposalNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(MAIL_PORT) private readonly mailer: MailPort,
    private readonly realtime: RealtimeEventsService,
  ) {}

  async notifyStaff(
    proposal: DeliveryProposal,
    event: StaffEvent,
    reason: string | null = null,
  ): Promise<void> {
    try {
      const organizationId = await this.organizationIdOf(proposal);
      const recipients = await this.staffRecipients(
        organizationId,
        proposal.wasteRequestId,
      );
      if (recipients.length === 0) return;
      await this.mailer.sendDeliveryProposalStaffAlert(
        recipients,
        {
          event,
          clientName: proposal.clientName,
          proposalFolio: proposal.folio,
          referenceFolio: proposal.wasteRequestFolio,
          kindLabel: `${DELIVERY_PROPOSAL_KIND_LABELS[proposal.kind]}${proposal.isReplacement ? ' (cambio)' : ''}`,
          schedule: proposalSchedule(proposal),
          ...proposalVehicles(proposal),
          wastes: proposalWastes(proposal),
          reason,
          reviewUrl:
            event === 'CANCELADA'
              ? null
              : `${this.webUrl()}/delivery-proposals`,
          organizationName: await this.organizationName(organizationId),
        },
        { organizationId, clientId: proposal.clientId },
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar la programación ${proposal.folio}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async notifyRecurringAction(
    organizationId: string,
    clientId: string,
    route: ClientRecurringDelivery,
    action: 'PAUSAR' | 'REANUDAR' | 'TERMINAR',
  ): Promise<void> {
    try {
      const recipients = await this.staffRecipients(
        organizationId,
        route.referenceWasteRequestId,
      );
      if (recipients.length === 0) return;
      const client = await this.prisma.client.findUnique({
        where: { id: clientId },
        select: { name: true },
      });
      const event: StaffEvent =
        action === 'PAUSAR'
          ? 'RUTA_PAUSADA'
          : action === 'REANUDAR'
            ? 'RUTA_REANUDADA'
            : 'RUTA_TERMINADA';
      await this.mailer.sendDeliveryProposalStaffAlert(
        recipients,
        {
          event,
          clientName: client?.name ?? 'Cliente',
          proposalFolio: null,
          referenceFolio: route.referenceFolio ?? '—',
          kindLabel: DELIVERY_PROPOSAL_KIND_LABELS.ENTREGA_RECURRENTE,
          schedule: `${route.weekdays.join(', ')} · del ${route.startDate ?? '—'} al ${route.endDate ?? '—'}`,
          pickupTime: route.time,
          vehiclePlate: route.vehiclePlate,
          driverName: route.driverName,
          wastes: route.wastes.map((waste) => ({
            wasteTypeName: waste.wasteTypeName,
            quantity: waste.quantity,
            unitName: waste.unitName,
          })),
          reason: null,
          reviewUrl: null,
          organizationName: await this.organizationName(organizationId),
        },
        { organizationId, clientId },
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar la acción sobre la ruta ${route.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async notifyClientDecision(proposal: DeliveryProposal): Promise<void> {
    if (proposal.status !== 'APROBADA' && proposal.status !== 'RECHAZADA') {
      return;
    }
    try {
      const organizationId = await this.organizationIdOf(proposal);
      const accounts = await this.prisma.clientPortalAccount.findMany({
        where: { organizationId, clientId: proposal.clientId },
        select: { userId: true, user: { select: { email: true } } },
      });
      if (accounts.length === 0) return;
      const approved = proposal.status === 'APROBADA';
      const vehicles = proposalVehicles(proposal);
      const linkedServiceId =
        proposal.trips.find((trip) => trip.scheduledServiceId)
          ?.scheduledServiceId ?? null;
      const title = approved
        ? proposal.reviewAdjusted
          ? 'Entrega aprobada con cambios'
          : 'Entrega aprobada'
        : 'Entrega no aprobada';
      const schedule = proposalSchedule(proposal);
      await this.prisma.clientPortalNotification.createMany({
        data: accounts.map((account) => ({
          organizationId,
          clientId: proposal.clientId,
          userId: account.userId,
          type: DECISION_NOTIFICATION_TYPE,
          title,
          body: approved
            ? `${proposal.folio} · ${schedule}${vehicles.pickupTime ? ` ${vehicles.pickupTime}` : ''} · ${vehicles.vehiclePlate ?? ''}`
            : `${proposal.folio} · ${proposal.rejectionReason ?? ''}`,
          scheduledServiceId:
            linkedServiceId ?? proposal.replacesScheduledServiceId,
          wasteRequestId: proposal.wasteRequestId,
        })),
      });
      this.realtime.publishClientNotification(
        accounts.map((account) => account.userId),
      );
      const portalUrl =
        proposal.kind === 'ENTREGA_SOLICITUD'
          ? `${this.webUrl()}/portal/${proposal.wasteRequestId}`
          : `${this.webUrl()}/portal/servicios`;
      const organizationName = await this.organizationName(organizationId);
      const recipients = [
        ...new Set(accounts.map((account) => account.user.email)),
      ];
      const results = await Promise.allSettled(
        recipients.map((email) =>
          this.mailer.sendDeliveryProposalDecision(
            email,
            {
              decision: approved ? 'APROBADA' : 'RECHAZADA',
              adjusted: proposal.reviewAdjusted,
              clientName: proposal.clientName,
              proposalFolio: proposal.folio,
              referenceFolio: proposal.wasteRequestFolio,
              kindLabel: DELIVERY_PROPOSAL_KIND_LABELS[proposal.kind],
              schedule,
              ...vehicles,
              reason: proposal.rejectionReason,
              portalUrl,
              organizationName,
            },
            { organizationId, clientId: proposal.clientId },
          ),
        ),
      );
      for (const result of results) {
        if (result.status === 'rejected') {
          this.logger.warn(
            `No se pudo encolar la decisión de ${proposal.folio}: ${String(result.reason)}`,
          );
        }
      }
    } catch (error) {
      this.logger.warn(
        `No se pudo avisar la decisión de ${proposal.folio}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async staffRecipients(
    organizationId: string,
    wasteRequestId: string | null,
  ): Promise<string[]> {
    if (wasteRequestId) {
      const request = await this.prisma.order.findUnique({
        where: { id: wasteRequestId },
        select: {
          assignedMember: { select: { user: { select: { email: true } } } },
        },
      });
      const email = request?.assignedMember?.user.email;
      if (email) return [email];
    }
    const settings = await this.prisma.orderNotificationSettings.findUnique({
      where: { organizationId },
      select: { commercialEmails: true },
    });
    return settings?.commercialEmails ?? [];
  }

  private async organizationIdOf(proposal: DeliveryProposal): Promise<string> {
    const row = await this.prisma.scheduleProposal.findUniqueOrThrow({
      where: { id: proposal.id },
      select: { organizationId: true },
    });
    return row.organizationId;
  }

  private async organizationName(organizationId: string): Promise<string> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    });
    return organization?.name ?? '';
  }

  private webUrl(): string {
    return (
      this.config.get<string>('WEB_URL') ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');
  }
}
