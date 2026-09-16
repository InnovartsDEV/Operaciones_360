import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import {
  AssignmentNoticeDetails,
  MailPort,
  QuotationReadyDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
} from '../../domain/ports/mail.port';
import {
  escapeHtml,
  renderEmailLayout,
  renderEmailText,
} from '../templates/email-layout';
import { EMAIL_LOGO_DATA_URI } from '../templates/email-logo';

const currencyCOP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

@Injectable()
export class NodemailerMailAdapter implements MailPort, OnModuleInit {
  private readonly logger = new Logger('App - Mail');
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly logoUrl: string;

  constructor(private readonly config: ConfigService) {
    this.from =
      this.config.get<string>('MAIL_FROM') ?? 'no-reply@operations360.local';
    this.logoUrl = EMAIL_LOGO_DATA_URI;
    const smtpSecure = this.config.get<string>('SMTP_SECURE');
    this.transporter = createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      secure: smtpSecure
        ? smtpSecure === 'true'
        : this.config.get<string>('SMTP_PORT') === '465',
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

  async onModuleInit() {
    try {
      await this.transporter.verify();
      this.logger.log('SMTP transporter verified successfully');
    } catch (error) {
      this.logger.error(
        'SMTP transporter verification FAILED — emails will not send',
        error,
      );
    }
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
        from: this.from,
        to,
        subject,
        html,
        text,
      });
      this.logger.log(
        `Sent "${subject}" to ${recipients} (messageId: ${info.messageId}, response: ${info.response})`,
      );
    } catch (error) {
      this.logger.error(`Failed to send email to ${recipients}:`, error);
      throw error;
    }
  }

  async sendVerificationEmail(to: string, url: string) {
    const title = 'Verifica tu correo';
    const cta = { label: 'Verificar correo', url };
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Confirma tu correo haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'orange',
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
    const title = 'Restablece tu contraseña';
    const cta = { label: 'Restablecer contraseña', url };
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Restablece tu contraseña haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'orange',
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
    const title = 'Invitación a organización';
    const cta = { label: 'Aceptar invitación', url };
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Te invitaron a unirte a una organización. Acepta la invitación haciendo click en el siguiente botón:</p>',
        cta,
        accent: 'orange',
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
    const title = `Cliente nuevo pendiente de validación — ${details.folio}`;
    const bodyHtml = `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó bloqueada porque el solicitante no está registrado como cliente.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Valida al cliente y créalo en SIESA. Cuando aparezca, revalida la solicitud desde el tablero de solicitudes para continuar el flujo.</p>`;
    await this.send(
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
          `La solicitud ${details.folio} de ${details.organizationName} quedó bloqueada porque el solicitante no está registrado como cliente.`,
          `Solicitante: ${details.requesterName}`,
          `Documento: ${details.requesterDocumentNumber}`,
          'Valida al cliente y créalo en SIESA. Cuando aparezca, revalida la solicitud desde el tablero de solicitudes para continuar el flujo.',
        ],
      }),
    );
  }

  async sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = `Solicitud retenida por cartera — ${details.folio}`;
    const bodyHtml = `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó retenida porque el cliente presenta cartera pendiente.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Revisa la cartera del cliente y aprueba la continuidad del flujo desde el tablero de solicitudes.</p>`;
    await this.send(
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

  async sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
  ) {
    if (to.length === 0) return;
    const title = `Solicitud pendiente de validación de cartera — ${details.folio}`;
    const bodyHtml = `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó pendiente de validación de cartera porque no fue posible confirmar el estado del cliente en Siesa en el momento de la solicitud.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Esto no significa que el cliente sea nuevo. Verifica manualmente el estado de cartera y revalida la solicitud desde el tablero de solicitudes.</p>`;
    await this.send(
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
    const reference = details.serviceNumber ?? details.label ?? 'programado';
    const title = `Servicio próximo — ${reference}`;
    const timeLine = details.pickupTime ? ` a las ${details.pickupTime}` : '';
    const bodyHtml = `<p>Tienes un servicio programado para el <strong>${details.serviceDate}</strong>${timeLine}.</p>
       <ul>
         <li>Número de servicio: ${details.serviceNumber ?? 'N/A'}</li>
         ${details.label ? `<li>Detalle: ${details.label}</li>` : ''}
       </ul>`;
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'orange',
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
    const title = 'Tu solicitud fue cotizada';
    const cta = { label: 'Crear contraseña', url };
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml:
          '<p>Ya está lista la cotización de tu solicitud. Crea tu contraseña para verla y responder desde tu portal de cliente:</p>',
        cta,
        accent: 'orange',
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

  async sendQuotationReadyEmail(to: string, details: QuotationReadyDetails) {
    const title = `Cotización lista — ${details.folio}`;
    const cta = { label: 'Ver en el portal', url: details.portalUrl };
    const documentsListHtml = details.documents.length
      ? `<ul>${details.documents
          .map((doc) => `<li><a href="${doc.url}">${doc.label}</a></li>`)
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
    const bodyHtml = `<p>La cotización de tu solicitud <strong>${details.folio}</strong> con <strong>${details.organizationName}</strong> ya está lista.</p>
       <p>En tu portal puedes ver la cotización, los anexos de tu solicitud, y aceptar o rechazar la propuesta.</p>
       ${creditStudyHtml}
       ${documentsListHtml ? `<p>Documentos de la organización:</p>${documentsListHtml}` : ''}`;
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        cta,
        accent: 'orange',
        logoUrl: this.logoUrl,
      }),
      renderEmailText({
        title,
        lines: [
          `La cotización de tu solicitud ${details.folio} con ${details.organizationName} ya está lista.`,
          'En tu portal puedes ver la cotización, los anexos de tu solicitud, y aceptar o rechazar la propuesta.',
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
    const reference = details.serviceNumber ?? details.label ?? 'sin folio';
    const priorityLabel =
      details.priority === 'URGENTE' ? 'Urgente' : 'Alta prioridad';
    const title = `${priorityLabel} — servicio ${reference}`;
    const timeLine = details.pickupTime ? ` a las ${details.pickupTime}` : '';
    const bodyHtml = `<p>Se agregó un servicio de <strong>${priorityLabel.toLowerCase()}</strong> a tu ruta para el <strong>${details.serviceDate}</strong>${timeLine}.</p>
       <ul>
         <li>Número de servicio: ${details.serviceNumber ?? 'N/A'}</li>
         ${details.clientName ? `<li>Cliente: ${details.clientName}</li>` : ''}
         ${details.label ? `<li>Detalle: ${details.label}</li>` : ''}
       </ul>`;
    await this.send(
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
    const title = `Cliente rechazó la cotización — ${details.folio}`;
    const bodyHtml = `<p>El cliente <strong>${details.requesterName}</strong> rechazó la cotización de la solicitud <strong>${details.folio}</strong> en <strong>${details.organizationName}</strong>.</p>
       <p>Motivo indicado por el cliente:</p>
       <p>${details.reason}</p>
       <p>Actualiza la solicitud y reenvía una nueva propuesta desde el tablero de solicitudes si aplica.</p>`;
    await this.send(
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
    const title = `Cliente aceptó la cotización — ${details.folio}`;
    const bodyHtml = `<p>El cliente <strong>${escapeHtml(details.requesterName)}</strong> aceptó la cotización de la solicitud <strong>${escapeHtml(details.folio)}</strong> en <strong>${escapeHtml(details.organizationName)}</strong>.</p>
       <p>La solicitud quedó pendiente de programación.</p>`;
    await this.send(
      to,
      title,
      renderEmailLayout({
        title,
        bodyHtml,
        accent: 'orange',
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

  async sendAssignmentNotice(to: string, details: AssignmentNoticeDetails) {
    const kindLabel: Record<AssignmentNoticeDetails['kind'], string> = {
      SERVICIO: 'servicio',
      RUTA_FIJA: 'ruta fija',
      VEHICULO: 'vehículo',
    };
    const changeLabel: Record<AssignmentNoticeDetails['change'], string> = {
      ASIGNACION: 'Nueva asignación',
      REASIGNACION: 'Reasignación',
      DESASIGNACION: 'Desasignación',
    };
    const accent: Record<
      AssignmentNoticeDetails['change'],
      'orange' | 'amber' | 'red'
    > = {
      ASIGNACION: 'orange',
      REASIGNACION: 'amber',
      DESASIGNACION: 'red',
    };
    const title = `${changeLabel[details.change]} — ${kindLabel[details.kind]}`;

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

    const rows: [string, string | null][] = [
      ['Referencia', details.reference ? escapeHtml(details.reference) : null],
      ['Vehículo', vehicleLine],
      ['Fecha', details.serviceDate ? escapeHtml(details.serviceDate) : null],
      ['Hora', details.pickupTime ? escapeHtml(details.pickupTime) : null],
      ['Cliente', details.clientName ? escapeHtml(details.clientName) : null],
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

    await this.send(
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
}
