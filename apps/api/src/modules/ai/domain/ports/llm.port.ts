import type { AiTool, ChatMessage, LLmStreamEvent } from '../models/chat.types';

export const LLM_PORT = Symbol('LLM_PORT');

// Runs a tool handler by name. The adapter owns the tool-calling loop
// (translating to/from its own wire format) and calls this back to execute.
export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<unknown>;

// Port for the LLM provider — the only seam that knows about a specific SDK.
// Swapping OpenAI for Anthropic/Gemini/Ollama = a new adapter implementing
// this interface; the AiService and the tools stay untouched.
export interface LLmPort {
  streamChat(params: {
    messages: ChatMessage[];
    tools: AiTool[];
    executeTool: ToolExecutor;
  }): AsyncGenerator<LLmStreamEvent>;
}
