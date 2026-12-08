import { createZodDto } from 'nestjs-zod';
import { creditStudyDecisionSchema } from '@repo/shared';

export class RecordCreditStudyDto extends createZodDto(
  creditStudyDecisionSchema,
) {}
