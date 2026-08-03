import type { UserSession } from '@thallesp/nestjs-better-auth';

export type ChatRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

// Tool parameters are plain JSON Schema objects (SDK-agnostic): the OpenAI
// adapter maps them to its function-calling schema, any future provider gets
// the same JSON Schema. The `execute` handler lives in the application layer
// (company-tools), never in the provider adapter.
export interface AiTool<Args = Record<string, unknown>> {
  name: string;
  description: string;
  parameters: Record<string, unknown> | null;
  execute(args: Args, ctx: AiToolContext): Promise<unknown>;
}

// Everything a tool handler needs to stay org-scoped and permission-safe.
// `organizationId` always comes from the session's active organization.
export interface AiToolContext {
  organizationId: string;
  session: UserSession;
  headers: HeadersInit;
}

// Events streamed to the client over SSE.
export type LLmStreamEvent =
  | { type: 'token'; content: string }
  | { type: 'tool-call'; name: string; args: Record<string, unknown> }
  | { type: 'done' };
