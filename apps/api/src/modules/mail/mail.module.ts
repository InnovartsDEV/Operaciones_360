import { Module } from '@nestjs/common';
import { MAIL_PORT } from './domain/ports/mail.port';
import { NodemailerMailAdapter } from './infrastructure/adapters/nodemailer-mail.adapter';

@Module({
  providers: [{ provide: MAIL_PORT, useClass: NodemailerMailAdapter }],
  exports: [MAIL_PORT],
})
export class MailModule {}
