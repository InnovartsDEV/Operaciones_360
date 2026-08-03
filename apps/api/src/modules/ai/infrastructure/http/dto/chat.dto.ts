import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(8000),
});

const chatSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(50),
});

export class ChatDto extends createZodDto(chatSchema) {}
