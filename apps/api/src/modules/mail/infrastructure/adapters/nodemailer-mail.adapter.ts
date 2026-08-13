import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import {
  MailPort,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
} from '../../domain/ports/mail.port';

@Injectable()
export class NodemailerMailAdapter implements MailPort {
  private readonly logger = new Logger('App - Mail');
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    this.from =
      this.config.get<string>('MAIL_FROM') ?? 'no-reply@operations360.local';
    this.transporter = createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      secure: this.config.get<string>('SMTP_PORT') === '465',
      auth: {
        user: this.config.get<string>('SMTP_USER'),
        pass: this.config.get<string>('SMTP_PASS'),
      },
    });
  }

  private async send(to: string | string[], subject: string, html: string) {
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, html });
    } catch (error) {
      const recipients = Array.isArray(to) ? to.join(', ') : to;
      this.logger.error(`Failed to send email to ${recipients}:`, error);
      throw error;
    }
  }

  async sendVerificationEmail(to: string, url: string) {
    await this.send(
      to,
      'Verifica tu correo',
      `<p>Confirma tu correo haciendo click en el siguiente enlace:</p><p><a href="${url}">${url}</a></p>`,
    );
  }

  async sendResetPassword(to: string, url: string) {
    await this.send(
      to,
      'Restablece tu contraseña',
      `<p>Restablece tu contraseña haciendo click en el siguiente enlace:</p><p><a href="${url}">${url}</a></p>`,
    );
  }

  async sendInvitationEmail(to: string, url: string) {
    await this.send(
      to,
      'Invitación a organización',
      `<p>Te invitaron a unirte a una organización. Acepta la invitación haciendo click en el siguiente enlace:</p><p><a href="${url}">${url}</a></p>`,
    );
  }

  async sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
  ) {
    if (to.length === 0) return;
    await this.send(
      to,
      `Cliente nuevo pendiente de validación — ${details.folio}`,
      `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó bloqueada porque el solicitante no está registrado como cliente.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Valida al cliente y créalo en SIESA. Cuando aparezca, revalida la solicitud desde el tablero de solicitudes para continuar el flujo.</p>`,
    );
  }

  async sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
  ) {
    if (to.length === 0) return;
    await this.send(
      to,
      `Solicitud retenida por cartera — ${details.folio}`,
      `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó retenida porque el cliente presenta cartera pendiente.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Revisa la cartera del cliente y aprueba la continuidad del flujo desde el tablero de solicitudes.</p>`,
    );
  }

  async sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
  ) {
    if (to.length === 0) return;
    await this.send(
      to,
      `Solicitud pendiente de validación de cartera — ${details.folio}`,
      `<p>La solicitud <strong>${details.folio}</strong> de <strong>${details.organizationName}</strong> quedó pendiente de validación de cartera porque no fue posible confirmar el estado del cliente en Siesa en el momento de la solicitud.</p>
       <ul>
         <li>Solicitante: ${details.requesterName}</li>
         <li>Documento: ${details.requesterDocumentNumber}</li>
       </ul>
       <p>Esto no significa que el cliente sea nuevo. Verifica manualmente el estado de cartera y revalida la solicitud desde el tablero de solicitudes.</p>`,
    );
  }

  async sendClientPortalInvitation(to: string, url: string) {
    await this.send(
      to,
      'Tu solicitud fue cotizada',
      `<p>Ya está lista la cotización de tu solicitud. Crea tu contraseña para verla y responder desde tu portal de cliente:</p><p><a href="${url}">${url}</a></p>`,
    );
  }
}
