import type { UserSession } from '@thallesp/nestjs-better-auth';

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface AiTool<Args = Record<string, unknown>> {
  name: string;
  description: string;
  parameters: Record<string, unknown> | null;
  execute(args: Args, ctx: AiToolContext): Promise<unknown>;
}

export interface AiToolContext {
  organizationId: string;
  session: UserSession;
  headers: HeadersInit;
}

export interface AiToolCollection {
  all(): AiTool[];
}

export type LLmStreamEvent =
  | { type: 'token'; content: string }
  | { type: 'tool-call'; name: string; args: Record<string, unknown> }
  | { type: 'done' };
