import { createZodDto } from 'nestjs-zod';
import { createClientSchema } from '@repo/shared';

export class CreateClientDto extends createZodDto(createClientSchema) {}
