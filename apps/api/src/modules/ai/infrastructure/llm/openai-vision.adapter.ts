import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type {
  VisionExtractionPort,
  VisionImage,
} from '../../domain/ports/vision-extraction.port';

const DEFAULT_TIMEOUT_MS = 30000;

export function parseJsonContent(content: string | null | undefined): unknown {
  if (!content) return undefined;
  const withoutFences = content.replace(/```(?:json)?/gi, '').trim();
  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start === -1 || end <= start) return undefined;
  try {
    return JSON.parse(withoutFences.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

@Injectable()
export class OpenAiVisionAdapter implements VisionExtractionPort {
  private readonly client: OpenAI | null;
  private readonly model: string | null;
  private readonly timeoutMs: number;
  private readonly logger = new Logger('OpenAiVision');

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('OPENAI_API_KEY');
    this.model = config.get<string>('AI_VISION_MODEL')?.trim() || null;
    const timeout = Number(config.get<string>('AI_VISION_TIMEOUT_MS'));
    this.timeoutMs =
      Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS;
    this.client = apiKey
      ? new OpenAI({
          apiKey,
          baseURL: config.get<string>('OPENAI_BASE_URL') || undefined,
        })
      : null;
  }

  async extractJson({
    systemPrompt,
    userPrompt,
    images,
  }: {
    systemPrompt: string;
    userPrompt: string;
    images: VisionImage[];
  }): Promise<unknown> {
    if (!this.client || !this.model) {
      throw new ServiceUnavailableException(
        'La lectura automática de documentos no está configurada.',
      );
    }

    let content: string | null | undefined;
    try {
      const completion = await this.client.chat.completions.create(
        {
          model: this.model,
          temperature: 0,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userPrompt },
                ...images.map((image) => ({
                  type: 'image_url' as const,
                  image_url: {
                    url: `data:${image.mimeType};base64,${image.base64}`,
                    detail: 'high' as const,
                  },
                })),
              ],
            },
          ],
        },
        { timeout: this.timeoutMs, maxRetries: 1 },
      );
      content = completion.choices[0]?.message?.content;
    } catch (error) {
      this.logger.error(
        `Vision request failed: ${(error as Error).message ?? error}`,
      );
      throw new ServiceUnavailableException(
        'El servicio de lectura automática no respondió. Intenta de nuevo o llena los datos a mano.',
      );
    }

    const parsed = parseJsonContent(content);
    if (parsed === undefined) {
      this.logger.warn('Vision response did not contain parseable JSON');
      throw new UnprocessableEntityException(
        'No se pudieron interpretar los datos de la imagen. Intenta con una foto más nítida o llena los datos a mano.',
      );
    }
    return parsed;
  }
}
