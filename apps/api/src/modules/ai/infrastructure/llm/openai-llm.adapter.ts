import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type {
  AiTool,
  ChatMessage,
  LLmStreamEvent,
} from '../../domain/models/chat.types';
import { type LLmPort, type ToolExecutor } from '../../domain/ports/llm.port';

type OpenAiChatMessage = OpenAI.Chat.ChatCompletionMessageParam;
type OpenAiTool = OpenAI.Chat.ChatCompletionTool;

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

@Injectable()
export class OpenAiLlmAdapter implements LLmPort {
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly maxRounds: number;
  private readonly logger = new Logger('OpenAI');

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error(
        'OPENAI_API_KEY is not configured — set it in apps/api/.env to use the AI chat.',
      );
    }
    this.client = new OpenAI({
      apiKey,
      // Optional: point the OpenAI SDK at a compatible gateway (e.g.
      // OpenRouter: OPENAI_BASE_URL=https://openrouter.ai/api/v1). Leave unset
      // to use the OpenAI default endpoint.
      baseURL: config.get<string>('OPENAI_BASE_URL') ?? undefined,
    });
    this.model = config.get<string>('AI_MODEL') ?? 'gpt-4o-mini';
    this.maxRounds = Number(config.get<string>('AI_MAX_TOOL_ROUNDS') ?? 5);
  }

  private toOpenAiTools(tools: AiTool[]): OpenAiTool[] {
    return tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters ?? {
          type: 'object',
          properties: {},
        },
      },
    }));
  }

  async *streamChat({
    messages,
    tools,
    executeTool,
  }: {
    messages: ChatMessage[];
    tools: AiTool[];
    executeTool: ToolExecutor;
  }): AsyncGenerator<LLmStreamEvent> {
    const openAiTools = this.toOpenAiTools(tools);
    const transcript: OpenAiChatMessage[] = messages.map((message) => ({
      role: message.role,
      content: message.content,
    }));

    for (let round = 0; round < this.maxRounds; round++) {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: transcript,
        tools: openAiTools,
        stream: true,
      });

      let content = '';
      const toolCalls = new Map<
        number,
        { id: string; name: string; args: string }
      >();

      for await (const chunk of completion) {
        const delta = chunk.choices[0]?.delta;
        if (!delta) continue;

        if (delta.content) {
          content += delta.content;
          yield { type: 'token', content: delta.content };
        }

        const call = delta.tool_calls?.[0];
        if (call?.index !== undefined && call.index !== null) {
          const existing = toolCalls.get(call.index) ?? {
            id: '',
            name: '',
            args: '',
          };
          if (call.id) existing.id = call.id;
          if (call.function?.name) existing.name = call.function.name;
          if (call.function?.arguments) {
            existing.args += call.function.arguments;
          }
          toolCalls.set(call.index, existing);
        }
      }

      const calls = [...toolCalls.values()].filter((call) => call.name);

      if (calls.length === 0) {
        yield { type: 'done' };
        return;
      }

      transcript.push({
        role: 'assistant',
        content: content.length ? content : null,
        tool_calls: calls.map((call) => ({
          id: call.id,
          type: 'function' as const,
          function: { name: call.name, arguments: call.args },
        })),
      });

      for (const call of calls) {
        const args = parseArgs(call.args);
        yield { type: 'tool-call', name: call.name, args };

        let result: unknown;
        try {
          result = await executeTool(call.name, args);
        } catch (error) {
          this.logger.error(
            `Tool '${call.name}' failed: ${(error as Error).message}`,
          );
          result = {
            error: (error as Error).message ?? 'Tool execution failed',
          };
        }

        transcript.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(result),
        });
      }
    }

    yield { type: 'done' };
  }
}
