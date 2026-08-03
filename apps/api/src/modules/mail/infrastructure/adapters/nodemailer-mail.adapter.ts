import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { MailPort } from '../../domain/ports/mail.port';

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

  private async send(to: string, subject: string, html: string) {
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, html });
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error);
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
}
