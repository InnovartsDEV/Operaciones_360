import { Module } from '@nestjs/common';
import { MailModule } from '../../mail/mail.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { DeliveryEligibilityService } from './application/delivery-eligibility.service';
import { DeliveryProposalNotifier } from './application/delivery-proposal-notifier.service';
import { DeliveryProposalStore } from './application/delivery-proposal-store.service';

@Module({
  imports: [PrismaModule, MailModule],
  providers: [
    DeliveryProposalStore,
    DeliveryProposalNotifier,
    DeliveryEligibilityService,
  ],
  exports: [
    DeliveryProposalStore,
    DeliveryProposalNotifier,
    DeliveryEligibilityService,
  ],
})
export class DeliveryProposalsCoreModule {}
