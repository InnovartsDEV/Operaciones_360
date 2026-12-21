import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { formatVatRate } from '@repo/shared';
import {
  AssignmentNoticeDetails,
  CollectionRecordedDetails,
  MailPort,
  QuotationReadyBreakdown,
  QuotationReadyDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WorkflowNoticeDetails,
  WasteRequestCarteraRetainedAlertDetails,
  ClientDeliveryScheduledAlertDetails,
  DeliveryProposalDecisionDetails,
  DeliveryProposalStaffAlertDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestNewClientVerificationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
  WasteRequestProgressNoticeDetails,
} from '../../domain/ports/mail.port';
import {
  escapeHtml,
  renderEmailLayout,
  renderEmailText,
} from '../templates/email-layout';
import { sanitizeEmailHtml } from '../templates/sanitize-email-html';
import { getMailSubject } from '../templates/mail-subject';
import {
  currentBrandName,
  currentMailBrand,
  formatFrom,
} from '../templates/mail-brand';

const LOGO_CID = 'logo';

function quotationBreakdownLines(
  breakdown: QuotationReadyBreakdown,
): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];
  for (const item of breakdown.items) {
    if (item.lineValue === null) continue;
    const treatment = item.treatmentName ? ` (${item.treatmentName})` : '';
    lines.push({
      label: `Disposición: ${item.wasteTypeName}${treatment} — ${item.quantity} ${item.unitName}`,
      value: currencyCOP.format(item.lineValue),
    });
  }
  if (breakdown.disposalSubtotal !== null) {
    lines.push({
      label: 'Subtotal disposición',
      value: currencyCOP.format(breakdown.disposalSubtotal),
    });
  }
  if (breakdown.transportValue !== null) {
    const trips =
      breakdown.tripsCount !== null ? ` (${breakdown.tripsCount} viajes)` : '';
    lines.push({
      label: `Transporte${trips}`,
      value: currencyCOP.format(breakdown.transportValue),
    });
  }
  if (breakdown.total !== null) {
    lines.push({
      label: 'Total tarifas',
      value: currencyCOP.format(breakdown.total),
    });
  }
  if (breakdown.adjustment != null && breakdown.adjustment !== 0) {
    lines.push({
      label: 'Ajuste comercial',
      value: currencyCOP.format(breakdown.adjustment),
    });
  }
  if (
    breakdown.quotedValue !== null &&
    breakdown.quotedValue !== breakdown.total
  ) {
    lines.push({
      label: 'Valor cotizado',
      value: currencyCOP.format(breakdown.quotedValue),
    });
  }
  if (breakdown.vatValue != null && breakdown.vatValue > 0) {
    lines.push({
      label:
        breakdown.vatRate != null
          ? `IVA (${formatVatRate(breakdown.vatRate)}%)`
          : 'IVA',
      value: currencyCOP.format(breakdown.vatValue),
    });
    if (breakdown.totalWithVat != null) {
      lines.push({
        label: 'Total con IVA',
        value: currencyCOP.format(breakdown.totalWithVat),
      });
    }
  }
  return lines;
}

const collectionDateTime = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  dateStyle: 'long',
  timeStyle: 'short',
});

const collectionQuantity = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});

const currencyCOP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

function toAddressList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) =>
    typeof entry === 'string'
      ? entry
      : ((entry as { address?: string }).address ?? String(entry)),
  );
}

@Injectable()
export class NodemailerMailAdapter implements MailPort, OnModuleInit {
  private readonly logger = new Logger('App - Mail');
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly logoBuffer: Buffer;

  constructor(private readonly config: ConfigService) {
    this.from =
      this.config.get<string>('MAIL_FROM') ?? 'no-reply@operations360.local';
    this.logoBuffer = readFileSync(join(__dirname, '../assets/logo.png'));
    const smtpSecure = this.config.get<string>('SMTP_SECURE');
    this.transporter = createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      secure: smtpSecure
        ? smtpSecure === 'true'
        : String(this.config.get<number>('SMTP_PORT')) === '465',
      auth: {
        user: this.config.get<string>('SMTP_USER'),
        pass: this.config.get<string>('SMTP_PASS'),
      },
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
  }

  onModuleInit() {
    void this.transporter
      .verify()
      .then(() => {
        this.logger.log('SMTP transporter verified successfully');
      })
      .catch((error) => {
        this.logger.error(
          'SMTP transporter verification FAILED — emails will not send',
          error,
        );
      });
  }

  private get logoUrl(): string {
    const brand = currentMailBrand();
    if (!brand) return `cid:${LOGO_CID}`;
    if (!brand.logo) return '';
    return brand.logo.kind === 'url' ? brand.logo.url : `cid:${LOGO_CID}`;
  }

  private logoAttachments() {
    const brand = currentMailBrand();
    if (!brand) {
      return [
        { filename: 'logo.png', content: this.logoBuffer, cid: LOGO_CID },
      ];
    }
    if (brand.logo?.kind !== 'inline') return [];
    return [
      {
        filename: `logo.${brand.logo.extension}`,
        content: brand.logo.content,
        contentType: brand.logo.contentType,
        cid: LOGO_CID,
      },
    ];
  }

  private async send(
    to: string | string[],
    subject: string,
    html: string,
    text: string,
  ) {
    const recipients = Array.isArray(to) ? to.join(', ') : to;
    try {
      const info = await this.transporter.sendMail({
        from: formatFrom(this.from, currentBrandName()),
        to,
        subject,
        html,
        text,
        attachments: this.logoAttachments(),
      });
      this.logger.log(
        `Sent "${subject}" to ${recipients} (messageId: ${info.messageId}, response: ${info.response})`,
      );
      return {
        messageId: info.messageId ?? null,
        accepted: toAddressList(info.accepted),
        rejected: toAddressList(info.rejected),
      };
    } catch (error) {
      this.logger.error(`Failed to send email to ${recipients}:`, error);
      throw error;
    }
  }

  async sendVerificationEmail(to: string, url: string) {
    const title = getMailSubject({ type: 'sendVerificationEmail', to, url });
    const cta = { label: 'Verificar correo', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Confirma tu correo haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: ['Confirma tu correo con el siguiente enlace:'],
        cta,
      }),
    );
  }

  async sendResetPassword(to: string, url: string) {
    const title = getMailSubject({ type: 'sendResetPassword', to, url });
    const cta = { label: 'Restablecer contraseña', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Restablece tu contraseña haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: ['Restablece tu contraseña con el siguiente enlace:'],
        cta,
      }),
    );
  }

  async sendInvitationEmail(to: string, url: string) {
    const title = getMailSubject({ type: 'sendInvitationEmail', to, url });
    const cta = { label: 'Aceptar invitación', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Te invitaron a unirte a una organización. Acepta la invitación haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          'Te invitaron a unirte a una organización. Acepta la invitación con el siguiente enlace:',
        ],
        cta,
      }),
    );
  }

  async sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestClientValidationAlert',
      to,
      details,
    });
    const bodyHtml = `<p>La solicitud <strong>${escapeHtml(details.folio)}</strong> de <strong>${escapeHtml(details.organizationName)}</strong> quedó pendiente de creación en SIESA: el cliente nuevo aceptó la cotización.</p>
       <ul>
         <li>Solicitante: ${escapeHtml(details.requesterName)}</li>
         <li>Documento: ${escapeHtml(details.requesterDocumentNumber)}</li>
       </ul>
       <p>Valida al cliente y créalo en SIESA. Cuando la sincronización de clientes lo encuentre, la solicitud pasará a pendiente de programación.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'amber',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `La solicitud ${details.folio} de ${details.organizationName} quedó pendiente de creación en SIESA: el cliente nuevo aceptó la cotización.`,
          `Solicitante: ${details.requesterName}`,
          `Documento: ${details.requesterDocumentNumber}`,
          'Valida al cliente y créalo en SIESA. Cuando la sincronización de clientes lo encuentre, la solicitud pasará a pendiente de programación.',
        ],
      }),
    );
  }

  async sendWasteRequestNewClientVerificationAlert(
    to: string[],
    details: WasteRequestNewClientVerificationAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestNewClientVerificationAlert',
      to,
      details,
    });
    const bodyHtml = `<p>Un cliente nuevo creó la solicitud <strong>${escapeHtml(details.folio)}</strong> en <strong>${escapeHtml(details.organizationName)}</strong>. Quedó bloqueada hasta que un comercial la verifique.</p>
       <ul>
         <li>Solicitante: ${escapeHtml(details.requesterName)}</li>
         <li>Documento: ${escapeHtml(details.requesterDocumentNumber)}</li>
       </ul>
       <p>Revisa los datos y documentos y, si todo está en orden, muévela a pendiente de cotización.</p>`;
    const cta = { label: 'Ver solicitudes', url: details.requestsUrl };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'amber',
        logoUrl: this.logoUrl,
        cta,
      }),
      renderEmailText({
        title,
        lines: [
          `Un cliente nuevo creó la solicitud ${details.folio} en ${details.organizationName}. Quedó bloqueada hasta que un comercial la verifique.`,
          `Solicitante: ${details.requesterName}`,
          `Documento: ${details.requesterDocumentNumber}`,
          'Revisa los datos y documentos y, si todo está en orden, muévela a pendiente de cotización.',
        ],
        cta,
      }),
    );
  }

  async sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestCarteraRetainedAlert',
      to,
      details,
    });
    const bodyHtml = `<p>La solicitud <strong>${escapeHtml(details.folio)}</strong> de <strong>${escapeHtml(details.organizationName)}</strong> quedó retenida porque el cliente presenta cartera pendiente.</p>
       <ul>
         <li>Solicitante: ${escapeHtml(details.requesterName)}</li>
         <li>Documento: ${escapeHtml(details.requesterDocumentNumber)}</li>
       </ul>
       <p>Revisa la cartera del cliente y aprueba la continuidad del flujo desde el tablero de solicitudes.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'amber',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `La solicitud ${details.folio} de ${details.organizationName} quedó retenida porque el cliente presenta cartera pendiente.`,
          `Solicitante: ${details.requesterName}`,
          `Documento: ${details.requesterDocumentNumber}`,
          'Revisa la cartera del cliente y aprueba la continuidad del flujo desde el tablero de solicitudes.',
        ],
      }),
    );
  }

  async sendWasteRequestProgressNotice(
    to: string[],
    details: WasteRequestProgressNoticeDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestProgressNotice',
      to,
      details,
    });
    const kg = (value: number | null) =>
      value === null ? 'sin dato' : `${collectionQuantity.format(value)} kg`;
    const intro: Record<WasteRequestProgressNoticeDetails['notice'], string> = {
      CLOSE_SUGGESTED: `La solicitud ${details.folio} de ${details.clientName} ya llevó lo solicitado (tolerancia ${collectionQuantity.format(details.tolerancePercent)} %). Puedes cerrarla.`,
      OVERAGE: `La solicitud ${details.folio} de ${details.clientName} superó la cantidad solicitada.`,
      SHORTFALL: `Todos los vehículos de la solicitud ${details.folio} de ${details.clientName} ya se pesaron y todavía falta peso. Programa otro vehículo o ciérrala con motivo.`,
      ALL_WEIGHED: `Todos los vehículos de la solicitud ${details.folio} de ${details.clientName} ya se pesaron. Revisa el avance y ciérrala.`,
    };
    if (details.measuredBy === 'DRIVER') {
      intro.SHORTFALL = `Todos los servicios de la solicitud ${details.folio} de ${details.clientName} ya se completaron y todavía falta cantidad. Programa otro servicio o ciérrala con motivo.`;
      intro.ALL_WEIGHED = `Todos los servicios de la solicitud ${details.folio} de ${details.clientName} ya se completaron. Revisa el avance y ciérrala.`;
    }
    const lines = [
      intro[details.notice],
      `Solicitado: ${kg(details.requestedKg)}`,
      `Llevado: ${kg(details.deliveredKg)}`,
      ...(details.overageKg ? [`Excedente: ${kg(details.overageKg)}`] : []),
      ...(details.shortfallKg ? [`Faltante: ${kg(details.shortfallKg)}`] : []),
    ];
    const cta = { label: 'Ver solicitud', url: details.requestUrl };
    const [first, ...rest] = lines;
    const bodyHtml = `<p>${escapeHtml(first)}</p>
       <ul>${rest.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
       <p>Organización: ${escapeHtml(details.organizationName)}</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: details.notice === 'SHORTFALL' ? 'amber' : 'green',
        logoUrl: this.logoUrl,
        cta,
      }),
      renderEmailText({
        title,
        lines: [...lines, `Organización: ${details.organizationName}`],
        cta,
      }),
    );
  }

  async sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestPendingSiesaValidationAlert',
      to,
      details,
    });
    const bodyHtml = `<p>La solicitud <strong>${escapeHtml(details.folio)}</strong> de <strong>${escapeHtml(details.organizationName)}</strong> quedó pendiente de validación de cartera porque no fue posible confirmar el estado del cliente en Siesa en el momento de la solicitud.</p>
       <ul>
         <li>Solicitante: ${escapeHtml(details.requesterName)}</li>
         <li>Documento: ${escapeHtml(details.requesterDocumentNumber)}</li>
       </ul>
       <p>Esto no significa que el cliente sea nuevo. Verifica manualmente el estado de cartera y revalida la solicitud desde el tablero de solicitudes.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'amber',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `La solicitud ${details.folio} de ${details.organizationName} quedó pendiente de validación de cartera porque no fue posible confirmar el estado del cliente en Siesa en el momento de la solicitud.`,
          `Solicitante: ${details.requesterName}`,
          `Documento: ${details.requesterDocumentNumber}`,
          'Esto no significa que el cliente sea nuevo. Verifica manualmente el estado de cartera y revalida la solicitud desde el tablero de solicitudes.',
        ],
      }),
    );
  }

  async sendUpcomingServiceReminder(
    to: string,
    details: UpcomingServiceReminderDetails,
  ) {
    const title = getMailSubject({
      type: 'sendUpcomingServiceReminder',
      to,
      details,
    });
    const timeLine = details.pickupTime ? ` a las ${details.pickupTime}` : '';
    const bodyHtml = `<p>Tienes un servicio programado para el <strong>${escapeHtml(details.serviceDate)}</strong>${escapeHtml(timeLine)}.</p>
       <ul>
         <li>Número de servicio: ${escapeHtml(details.serviceNumber ?? 'N/A')}</li>
         ${details.label ? `<li>Detalle: ${escapeHtml(details.label)}</li>` : ''}
       </ul>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `Tienes un servicio programado para el ${details.serviceDate}${timeLine}.`,
          `Número de servicio: ${details.serviceNumber ?? 'N/A'}`,
          ...(details.label ? [`Detalle: ${details.label}`] : []),
        ],
      }),
    );
  }

  async sendClientPortalInvitation(to: string, url: string) {
    const title = getMailSubject({
      type: 'sendClientPortalInvitation',
      to,
      url,
    });
    const cta = { label: 'Crear contraseña', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Ya está lista la cotización de tu solicitud. Crea tu contraseña para verla y responder desde tu portal de cliente:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          'Ya está lista la cotización de tu solicitud. Crea tu contraseña con el siguiente enlace:',
        ],
        cta,
      }),
    );
  }

  async sendClientPortalAccessGranted(to: string, url: string) {
    const title = getMailSubject({
      type: 'sendClientPortalAccessGranted',
      to,
      url,
    });
    const cta = { label: 'Crear contraseña', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Te habilitamos acceso a tu portal de cliente. Crea tu contraseña para entrar:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          'Te habilitamos acceso a tu portal de cliente. Crea tu contraseña con el siguiente enlace:',
        ],
        cta,
      }),
    );
  }

  async sendDriverPortalInvitation(to: string, url: string) {
    const title = getMailSubject({
      type: 'sendDriverPortalInvitation',
      to,
      url,
    });
    const cta = { label: 'Crear contraseña', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Te habilitamos acceso a la app de conductores. Crea tu contraseña para consultar tus servicios y tu desempeño del día:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          'Te habilitamos acceso a la app de conductores. Crea tu contraseña con el siguiente enlace:',
        ],
        cta,
      }),
    );
  }

  async sendClientPasswordReset(to: string, url: string) {
    const title = getMailSubject({ type: 'sendClientPasswordReset', to, url });
    const cta = { label: 'Restablecer contraseña', url };
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Restablece tu contraseña del portal de cliente haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          'Restablece tu contraseña del portal de cliente con el siguiente enlace:',
        ],
        cta,
      }),
    );
  }

  async sendQuotationReadyEmail(to: string, details: QuotationReadyDetails) {
    const title = getMailSubject({
      type: 'sendQuotationReadyEmail',
      to,
      details,
    });
    const cta = { label: 'Ver en el portal', url: details.portalUrl };
    const documentsListHtml = details.documents.length
      ? `<ul>${details.documents
          .map(
            (doc) =>
              `<li><a href="${escapeHtml(doc.url)}">${escapeHtml(doc.label)}</a></li>`,
          )
          .join('')}</ul>`
      : '';
    const creditStudy = details.creditStudy ?? null;
    const creditStudyHtml = !creditStudy
      ? ''
      : creditStudy.status === 'APROBADO'
        ? `<p><strong>Estudio de crédito aprobado.</strong>${
            creditStudy.creditLimit != null
              ? ` Tu cupo aprobado es de ${currencyCOP.format(creditStudy.creditLimit)}.`
              : ''
          }</p>`
        : `<p><strong>Estudio de crédito rechazado.</strong> El servicio queda a pago anticipado.</p>
           ${creditStudy.reason ? `<p>Motivo: ${escapeHtml(creditStudy.reason)}</p>` : ''}`;
    const breakdown = details.breakdown ?? null;
    const breakdownLines = breakdown ? quotationBreakdownLines(breakdown) : [];
    const breakdownHtml = breakdownLines.length
      ? `<table style="width:100%;border-collapse:collapse">${breakdownLines
          .map(
            (line) =>
              `<tr><td style="padding:4px 0">${escapeHtml(line.label)}</td><td style="padding:4px 0;text-align:right;white-space:nowrap">${escapeHtml(line.value)}</td></tr>`,
          )
          .join('')}</table>`
      : '';
    const bodyHtml = `<p>La cotización de tu solicitud <strong>${escapeHtml(details.folio)}</strong> con <strong>${escapeHtml(details.organizationName)}</strong> ya está lista.</p>
       <p>En tu portal puedes ver la cotización, los anexos de tu solicitud, y aceptar o rechazar la propuesta.</p>
       ${breakdownHtml}
       ${creditStudyHtml}
       ${documentsListHtml ? `<p>Documentos de la organización:</p>${documentsListHtml}` : ''}`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `La cotización de tu solicitud ${details.folio} con ${details.organizationName} ya está lista.`,
          'En tu portal puedes ver la cotización, los anexos de tu solicitud, y aceptar o rechazar la propuesta.',
          ...breakdownLines.map((line) => `${line.label}: ${line.value}`),
          ...(creditStudy
            ? creditStudy.status === 'APROBADO'
              ? [
                  `Estudio de crédito aprobado.${
                    creditStudy.creditLimit != null
                      ? ` Tu cupo aprobado es de ${currencyCOP.format(creditStudy.creditLimit)}.`
                      : ''
                  }`,
                ]
              : [
                  'Estudio de crédito rechazado. El servicio queda a pago anticipado.',
                  ...(creditStudy.reason
                    ? [`Motivo: ${creditStudy.reason}`]
                    : []),
                ]
            : []),
          ...details.documents.map((doc) => `${doc.label}: ${doc.url}`),
        ],
        cta,
      }),
    );
  }

  async sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
  ) {
    const priorityLabel =
      details.priority === 'URGENTE' ? 'Urgente' : 'Alta prioridad';
    const title = getMailSubject({
      type: 'sendUrgentServiceCrewAlert',
      to,
      details,
    });
    const timeLine = details.pickupTime ? ` a las ${details.pickupTime}` : '';
    const bodyHtml = `<p>Se agregó un servicio de <strong>${escapeHtml(priorityLabel.toLowerCase())}</strong> a tu ruta para el <strong>${escapeHtml(details.serviceDate)}</strong>${escapeHtml(timeLine)}.</p>
       <ul>
         <li>Número de servicio: ${escapeHtml(details.serviceNumber ?? 'N/A')}</li>
         ${details.clientName ? `<li>Cliente: ${escapeHtml(details.clientName)}</li>` : ''}
         ${details.label ? `<li>Detalle: ${escapeHtml(details.label)}</li>` : ''}
       </ul>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'red',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `Se agregó un servicio de ${priorityLabel.toLowerCase()} a tu ruta para el ${details.serviceDate}${timeLine}.`,
          `Número de servicio: ${details.serviceNumber ?? 'N/A'}`,
          ...(details.clientName ? [`Cliente: ${details.clientName}`] : []),
          ...(details.label ? [`Detalle: ${details.label}`] : []),
        ],
      }),
    );
  }

  async sendWasteRequestClientRejectionAlert(
    to: string[],
    details: WasteRequestClientRejectionAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestClientRejectionAlert',
      to,
      details,
    });
    const bodyHtml = `<p>El cliente <strong>${escapeHtml(details.requesterName)}</strong> rechazó la cotización de la solicitud <strong>${escapeHtml(details.folio)}</strong> en <strong>${escapeHtml(details.organizationName)}</strong>.</p>
       <p>Motivo indicado por el cliente:</p>
       <p>${escapeHtml(details.reason)}</p>
       <p>Actualiza la solicitud y reenvía una nueva propuesta desde el tablero de solicitudes si aplica.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'amber',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `El cliente ${details.requesterName} rechazó la cotización de la solicitud ${details.folio} en ${details.organizationName}.`,
          `Motivo: ${details.reason}`,
          'Actualiza la solicitud y reenvía una nueva propuesta desde el tablero de solicitudes si aplica.',
        ],
      }),
    );
  }

  async sendWasteRequestClientAcceptanceAlert(
    to: string[],
    details: WasteRequestClientAcceptanceAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendWasteRequestClientAcceptanceAlert',
      to,
      details,
    });
    const bodyHtml = `<p>El cliente <strong>${escapeHtml(details.requesterName)}</strong> aceptó la cotización de la solicitud <strong>${escapeHtml(details.folio)}</strong> en <strong>${escapeHtml(details.organizationName)}</strong>.</p>
       <p>La solicitud quedó pendiente de programación.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `El cliente ${details.requesterName} aceptó la cotización de la solicitud ${details.folio} en ${details.organizationName}.`,
          'La solicitud quedó pendiente de programación.',
        ],
      }),
    );
  }

  async sendClientDeliveryScheduledAlert(
    to: string[],
    details: ClientDeliveryScheduledAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendClientDeliveryScheduledAlert',
      to,
      details,
    });
    const kindLabel =
      details.kind === 'ADICIONAL'
        ? 'Entrega adicional'
        : 'Entregas recurrentes';
    const wasteLines = details.wastes.map(
      (waste) =>
        `${waste.wasteTypeName}: ${waste.quantity}${waste.unitName ? ` ${waste.unitName}` : ''}`,
    );
    const bodyHtml = `<p>El cliente <strong>${escapeHtml(details.clientName)}</strong> programó una entrega en <strong>${escapeHtml(details.organizationName)}</strong>.</p>
       <ul>
         <li>Tipo: ${escapeHtml(kindLabel)}</li>
         <li>Solicitud de referencia: ${escapeHtml(details.referenceFolio)}</li>
         <li>Fecha: ${escapeHtml(details.schedule)}</li>
         <li>Hora: ${escapeHtml(details.pickupTime)}</li>
         <li>Vehículo: ${escapeHtml(details.vehiclePlate)}</li>
         <li>Conductor: ${escapeHtml(details.driverName)}</li>
       </ul>
       <p>Residuos:</p>
       <ul>${wasteLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `El cliente ${details.clientName} programó una entrega en ${details.organizationName}.`,
          `Tipo: ${kindLabel}`,
          `Solicitud de referencia: ${details.referenceFolio}`,
          `Fecha: ${details.schedule}`,
          `Hora: ${details.pickupTime}`,
          `Vehículo: ${details.vehiclePlate}`,
          `Conductor: ${details.driverName}`,
          ...wasteLines.map((line) => `Residuo – ${line}`),
        ],
      }),
    );
  }

  async sendDeliveryProposalStaffAlert(
    to: string[],
    details: DeliveryProposalStaffAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = getMailSubject({
      type: 'sendDeliveryProposalStaffAlert',
      to,
      details,
    });
    const intro: Record<DeliveryProposalStaffAlertDetails['event'], string> = {
      NUEVA: 'envió una programación de entrega que requiere tu aprobación',
      REEMPLAZO:
        'solicitó un cambio sobre una entrega aprobada que requiere tu aprobación',
      CANCELADA: 'canceló una programación de entrega pendiente',
      RUTA_PAUSADA: 'pausó sus entregas recurrentes',
      RUTA_REANUDADA: 'reanudó sus entregas recurrentes',
      RUTA_TERMINADA: 'terminó sus entregas recurrentes',
    };
    const rows = [
      ['Tipo', details.kindLabel],
      ['Solicitud de entrega', details.proposalFolio],
      ['Solicitud de referencia', details.referenceFolio],
      ['Fecha', details.schedule],
      ['Hora', details.pickupTime],
      ['Vehículo', details.vehiclePlate],
      ['Conductor', details.driverName],
      ['Motivo', details.reason],
    ].filter((row): row is [string, string] => !!row[1]);
    const wasteLines = details.wastes.map(
      (waste) =>
        `${waste.wasteTypeName}${waste.quantity !== null ? `: ${waste.quantity}${waste.unitName ? ` ${waste.unitName}` : ''}` : ''}`,
    );
    const bodyHtml = `<p>El cliente <strong>${escapeHtml(details.clientName)}</strong> ${escapeHtml(intro[details.event])} en <strong>${escapeHtml(details.organizationName)}</strong>.</p>
       <ul>${rows.map(([label, value]) => `<li>${escapeHtml(label)}: ${escapeHtml(value)}</li>`).join('')}</ul>
       ${wasteLines.length > 0 ? `<p>Residuos:</p><ul>${wasteLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` : ''}
       ${details.reviewUrl ? `<p><a href="${escapeHtml(details.reviewUrl)}">Revisar programaciones por aprobar</a></p>` : ''}`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent:
          details.event === 'CANCELADA' || details.event === 'RUTA_TERMINADA'
            ? 'amber'
            : 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `El cliente ${details.clientName} ${intro[details.event]} en ${details.organizationName}.`,
          ...rows.map(([label, value]) => `${label}: ${value}`),
          ...wasteLines.map((line) => `Residuo – ${line}`),
          ...(details.reviewUrl ? [`Revisar: ${details.reviewUrl}`] : []),
        ],
      }),
    );
  }

  async sendDeliveryProposalDecision(
    to: string,
    details: DeliveryProposalDecisionDetails,
  ) {
    const title = getMailSubject({
      type: 'sendDeliveryProposalDecision',
      to,
      details,
    });
    const approved = details.decision === 'APROBADA';
    const greeting = details.clientName
      ? `Hola ${details.clientName},`
      : 'Hola,';
    const summary = approved
      ? details.adjusted
        ? 'Aprobamos tu solicitud de entrega con algunos cambios. Estos son los datos confirmados:'
        : 'Aprobamos tu solicitud de entrega. Estos son los datos confirmados:'
      : 'No aprobamos tu solicitud de entrega.';
    const rows = [
      ['Programación', details.proposalFolio],
      ['Tipo', details.kindLabel],
      ['Solicitud', details.referenceFolio],
      ['Fecha', details.schedule],
      ['Hora', details.pickupTime],
      ['Vehículo', details.vehiclePlate],
      ['Conductor', details.driverName],
      ['Motivo', approved ? null : details.reason],
    ].filter((row): row is [string, string] => !!row[1]);
    const bodyHtml = `<p>${escapeHtml(greeting)}</p>
       <p>${escapeHtml(summary)}</p>
       <ul>${rows.map(([label, value]) => `<li>${escapeHtml(label)}: ${escapeHtml(value)}</li>`).join('')}</ul>
       ${approved ? '' : '<p>Puedes enviar una nueva solicitud de entrega desde el portal.</p>'}
       <p><a href="${escapeHtml(details.portalUrl)}">Ver en el portal</a></p>`;
    return this.send(
      [to],
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: approved ? 'green' : 'red',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          greeting,
          summary,
          ...rows.map(([label, value]) => `${label}: ${value}`),
          ...(approved
            ? []
            : ['Puedes enviar una nueva programación desde el portal.']),
          `Portal: ${details.portalUrl}`,
        ],
      }),
    );
  }

  async sendAssignmentNotice(to: string, details: AssignmentNoticeDetails) {
    const kindLabel: Record<AssignmentNoticeDetails['kind'], string> = {
      SERVICIO: 'servicio',
      RUTA_FIJA: 'ruta fija',
      VEHICULO: 'vehículo',
    };
    const changeLabel: Record<AssignmentNoticeDetails['change'], string> = {
      ASIGNACION: 'Nueva asignación',
      REASIGNACION: 'Reasignación',
      MODIFICACION: 'Modificación',
      DESASIGNACION: 'Desasignación',
    };
    const accent: Record<
      AssignmentNoticeDetails['change'],
      'green' | 'amber' | 'red'
    > = {
      ASIGNACION: 'green',
      REASIGNACION: 'amber',
      MODIFICACION: 'amber',
      DESASIGNACION: 'red',
    };
    const title = getMailSubject({ type: 'sendAssignmentNotice', to, details });

    const vehicleLine = details.vehiclePlate
      ? details.previousVehiclePlate
        ? `${escapeHtml(details.vehiclePlate)} (antes: ${escapeHtml(details.previousVehiclePlate)})`
        : escapeHtml(details.vehiclePlate)
      : null;
    const crewLine = details.crew.length
      ? details.crew
          .map((member) =>
            member.role
              ? `${escapeHtml(member.name)} (${escapeHtml(member.role)})`
              : escapeHtml(member.name),
          )
          .join(', ')
      : null;

    const wasteTypeNames =
      details.kind === 'SERVICIO' &&
      (details.change === 'ASIGNACION' || details.change === 'MODIFICACION')
        ? (details.wasteTypeNames ?? [])
        : [];

    const rows: [string, string | null][] = [
      ['Referencia', details.reference ? escapeHtml(details.reference) : null],
      ['Vehículo', vehicleLine],
      ['Fecha', details.serviceDate ? escapeHtml(details.serviceDate) : null],
      ['Hora', details.pickupTime ? escapeHtml(details.pickupTime) : null],
      ['Cliente', details.clientName ? escapeHtml(details.clientName) : null],
      [
        'Residuo(s)',
        wasteTypeNames.length
          ? wasteTypeNames.map(escapeHtml).join(', ')
          : null,
      ],
      [
        'Días',
        details.weekdays?.length
          ? details.weekdays.map(escapeHtml).join(', ')
          : null,
      ],
      ['Conductor', details.driverName ? escapeHtml(details.driverName) : null],
      ['Tripulación', crewLine],
      ['Motivo', details.reason ? escapeHtml(details.reason) : null],
    ];
    const rowsHtml = rows
      .filter(([, value]) => value !== null)
      .map(([label, value]) => `<li><strong>${label}:</strong> ${value}</li>`)
      .join('');

    const greeting = details.recipientRole
      ? `Hola ${escapeHtml(details.recipientName)} (${escapeHtml(details.recipientRole)})`
      : `Hola ${escapeHtml(details.recipientName)}`;
    const bodyHtml = `<p>${greeting}, se registró ${changeLabel[details.change].toLowerCase()} de ${kindLabel[details.kind]} que te involucra.</p>
       <ul>${rowsHtml}</ul>`;

    const textLines = rows
      .filter(([, value]) => value !== null)
      .map(([label, value]) => `${label}: ${value}`);

    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: accent[details.change],
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `${greeting}, se registró ${changeLabel[details.change].toLowerCase()} de ${kindLabel[details.kind]} que te involucra.`,
          ...textLines,
        ],
      }),
    );
  }

  async sendCollectionRecordedEmail(
    to: string,
    details: CollectionRecordedDetails,
  ) {
    const title = getMailSubject({
      type: 'sendCollectionRecordedEmail',
      to,
      details,
    });
    const wasteEnabled = details.wasteEnabled !== false;
    const cta = { label: 'Ver reporte', url: details.portalUrl };
    const recordedAt = collectionDateTime.format(new Date(details.recordedAt));
    const greeting = details.clientName
      ? `Hola, ${details.clientName}.`
      : 'Hola.';
    const rows = details.discharges.map((discharge) => ({
      wasteTypeName: discharge.wasteTypeName,
      disposalCellName: discharge.disposalCellName ?? '—',
      quantity: `${collectionQuantity.format(discharge.quantity)}${discharge.unitName ? ` ${discharge.unitName}` : ''}`,
    }));
    const cell =
      'padding:6px 8px;border-bottom:1px solid #e4e4e7;text-align:left';
    const productLabel = wasteEnabled ? 'Tipo de residuo' : 'Producto';
    const tableHtml = rows.length
      ? `<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="${cell}">${productLabel}</th>${wasteEnabled ? `<th style="${cell}">Celda de disposición</th>` : ''}<th style="${cell};text-align:right">Cantidad</th></tr></thead><tbody>${rows
          .map(
            (row) =>
              `<tr><td style="${cell}">${escapeHtml(row.wasteTypeName)}</td>${wasteEnabled ? `<td style="${cell}">${escapeHtml(row.disposalCellName)}</td>` : ''}<td style="${cell};text-align:right;white-space:nowrap">${escapeHtml(row.quantity)}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '';
    const intro = wasteEnabled
      ? 'Registramos la recolección de tu servicio.'
      : 'Registramos la prestación de tu servicio.';
    const dateLabel = wasteEnabled
      ? 'Fecha y hora de recolección'
      : 'Fecha y hora del servicio';
    const documentLabel =
      details.documentLabel === undefined
        ? 'Número de manifiesto'
        : details.documentLabel;
    const documentHtml =
      documentLabel === null
        ? ''
        : `<li>${escapeHtml(documentLabel)}: ${escapeHtml(details.manifestNumber ?? 'N/A')}</li>`;
    const documentText =
      documentLabel === null
        ? []
        : [`${documentLabel}: ${details.manifestNumber ?? 'N/A'}`];
    const bodyHtml = `<p>${escapeHtml(greeting)} ${escapeHtml(intro)}</p>
       <ul>
         <li>Número de servicio: ${escapeHtml(details.serviceNumber ?? 'N/A')}</li>
         ${details.folio ? `<li>Solicitud: ${escapeHtml(details.folio)}</li>` : ''}
         <li>${escapeHtml(dateLabel)}: ${escapeHtml(recordedAt)}</li>
         ${documentHtml}
       </ul>
       ${tableHtml}
       <p>Consulta el reporte completo y las evidencias fotográficas en tu portal de cliente.</p>`;
    return this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        cta,
        accent: 'green',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `${greeting} ${intro}`,
          `Número de servicio: ${details.serviceNumber ?? 'N/A'}`,
          ...(details.folio ? [`Solicitud: ${details.folio}`] : []),
          `${dateLabel}: ${recordedAt}`,
          ...documentText,
          ...rows.map((row) =>
            wasteEnabled
              ? `${row.wasteTypeName} · Celda de disposición: ${row.disposalCellName} · ${row.quantity}`
              : `${row.wasteTypeName} · ${row.quantity}`,
          ),
          'Consulta el reporte completo en tu portal de cliente:',
        ],
        cta,
      }),
    );
  }

  async sendWorkflowNotice(to: string[], details: WorkflowNoticeDetails) {
    const paragraphs = details.body
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean);
    const customHtml = details.html ? sanitizeEmailHtml(details.html) : '';
    const html = customHtml
      ? customHtml
      : renderEmailLayout({
          title: details.subject,
          bodyHtml: paragraphs
            .map(
              (block) =>
                `<p>${block.split('\n').map(escapeHtml).join('<br>')}</p>`,
            )
            .join(''),
          accent: 'green',
          logoUrl: this.logoUrl,
        });
    return this.send(
      to,
      details.subject,
      html,
      renderEmailText({ title: details.subject, lines: paragraphs }),
    );
  }
}
