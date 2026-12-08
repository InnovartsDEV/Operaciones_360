import { createZodDto } from 'nestjs-zod';
import { updateClientSchema } from '@repo/shared';

export class UpdateClientDto extends createZodDto(updateClientSchema) {}
