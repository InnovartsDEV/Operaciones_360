import { createZodDto } from 'nestjs-zod';
import { clientRespondWasteRequestSchema } from '@repo/shared';

export class ClientRespondDto extends createZodDto(
  clientRespondWasteRequestSchema,
) {}
