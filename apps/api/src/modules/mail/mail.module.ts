import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MAIL_QUEUE } from './domain/mail-job';
import { MAIL_PORT } from './domain/ports/mail.port';
import { MailQueueAdapter } from './infrastructure/adapters/mail-queue.adapter';
import { NodemailerMailAdapter } from './infrastructure/adapters/nodemailer-mail.adapter';
import { MailProcessor } from './infrastructure/processors/mail.processor';

@Module({
  imports: [BullModule.registerQueue({ name: MAIL_QUEUE })],
  providers: [
    NodemailerMailAdapter,
    MailProcessor,
    { provide: MAIL_PORT, useClass: MailQueueAdapter },
  ],
  exports: [MAIL_PORT],
})
export class MailModule {}
