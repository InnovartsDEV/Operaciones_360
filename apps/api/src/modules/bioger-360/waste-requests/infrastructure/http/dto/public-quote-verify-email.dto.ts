import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class PublicQuoteVerifyEmailDto extends createZodDto(
  z.object({
    confirmedEmail: z.string().trim().toLowerCase().email(),
  }),
) {}
