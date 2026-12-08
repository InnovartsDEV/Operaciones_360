import { createZodDto } from 'nestjs-zod';
import { clientPortalRegisterSchema } from '@repo/shared';

export class ClientPortalRegisterDto extends createZodDto(
  clientPortalRegisterSchema,
) {}
