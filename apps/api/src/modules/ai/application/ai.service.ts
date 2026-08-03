import { Inject, Injectable, Logger } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  AiToolContext,
  ChatMessage,
  LLmStreamEvent,
} from '../domain/models/chat.types';
import {
  LLM_PORT,
  type LLmPort,
  type ToolExecutor,
} from '../domain/ports/llm.port';
import { CompanyTools } from './tools/company-tools';

const SYSTEM_PROMPT = `Eres el asistente de IA de operations360, una plataforma de gestión operativa.
Respondes SIEMPRE en español, de forma clara y concisa.

Para responder sobre los datos de la organización (miembros, áreas, roles, permisos, parámetros o auditoría),
usa EXCLUSIVAMENTE las herramientas disponibles. Nunca inventes, adivines ni asumas datos que no hayan
devuelto las herramientas.

Si una herramienta devuelve un error de permisos, indícalo al usuario con claridad.
Si no encuentras la información, dilo honestamente.
Cuando haya varios resultados, usa listas; si son pocos y comparables, una tabla puede ayudar.
No menciones los nombres internos de las herramientas; habla en lenguaje natural.`;

@Injectable()
export class AiService {
  private readonly logger = new Logger('AI');

  constructor(
    @Inject(LLM_PORT) private readonly llm: LLmPort,
    private readonly companyTools: CompanyTools,
  ) {}

  // Streams one chat turn. Tool activity and tokens flow to the client as
  // they happen; the multi-round tool-calling loop lives inside the LLM
  // adapter, which calls executeTool for each tool the model chooses.
  async *chat(
    messages: ChatMessage[],
    session: UserSession,
    headers: HeadersInit,
  ): AsyncGenerator<LLmStreamEvent> {
    const organizationId = session.session.activeOrganizationId;
    if (!organizationId) {
      throw new Error('No hay una organización activa.');
    }

    const ctx: AiToolContext = { organizationId, session, headers };
    const tools = this.companyTools.all();

    const executeTool: ToolExecutor = async (name, args) => {
      try {
        return await this.companyTools.execute(name, args, ctx);
      } catch (error) {
        this.logger.error(`Tool '${name}' failed: ${(error as Error).message}`);
        return { error: (error as Error).message ?? 'Error interno' };
      }
    };

    const systemMessage: ChatMessage = {
      role: 'system',
      content: SYSTEM_PROMPT,
    };

    yield* this.llm.streamChat({
      messages: [systemMessage, ...messages],
      tools,
      executeTool,
    });
  }
}
