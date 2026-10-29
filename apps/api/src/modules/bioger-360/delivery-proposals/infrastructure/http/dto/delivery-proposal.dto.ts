import { createZodDto } from 'nestjs-zod';
import {
  approveDeliveryProposalSchema,
  cancelDeliveryProposalSchema,
  createDeliveryReplacementSchema,
  listDeliveryProposalsQuerySchema,
  proposeRequestDeliverySchema,
  rejectDeliveryProposalSchema,
} from '@repo/shared';

export class ApproveDeliveryProposalDto extends createZodDto(
  approveDeliveryProposalSchema,
) {}

export class RejectDeliveryProposalDto extends createZodDto(
  rejectDeliveryProposalSchema,
) {}

export class CancelDeliveryProposalDto extends createZodDto(
  cancelDeliveryProposalSchema,
) {}

export class CreateDeliveryReplacementDto extends createZodDto(
  createDeliveryReplacementSchema,
) {}

export class ProposeRequestDeliveryDto extends createZodDto(
  proposeRequestDeliverySchema,
) {}

export class ListDeliveryProposalsQueryDto extends createZodDto(
  listDeliveryProposalsQuerySchema,
) {}
