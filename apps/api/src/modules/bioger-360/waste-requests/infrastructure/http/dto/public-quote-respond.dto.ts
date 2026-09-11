import { createZodDto } from 'nestjs-zod';
import { publicQuoteRespondSchema } from '@repo/shared';

export class PublicQuoteRespondDto extends createZodDto(
  publicQuoteRespondSchema,
) {}
