import type { AiTool, ChatMessage, LLmStreamEvent } from '../models/chat.types';

export const LLM_PORT = Symbol('LLM_PORT');

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;

export interface LLmPort {
  streamChat(params: {
    messages: ChatMessage[];
    tools: AiTool[];
    executeTool: ToolExecutor;
  }): AsyncGenerator<LLmStreamEvent>;
}
