import { createZodDto } from 'nestjs-zod';
import { banUserSchema } from '@repo/shared';

export class BanUserDto extends createZodDto(banUserSchema) {}
