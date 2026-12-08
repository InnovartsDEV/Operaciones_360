import { createZodDto } from 'nestjs-zod';
import { adjustAllocationSchema } from '@repo/shared';

export class AdjustAllocationDto extends createZodDto(adjustAllocationSchema) {}
