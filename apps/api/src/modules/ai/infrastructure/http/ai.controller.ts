import {
  Body,
  Controller,
  Req,
  RequestMethod,
  Sse,
} from '@nestjs/common';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { from, map, Observable } from 'rxjs';
import type { Request } from 'express';
import { SkipApiResponse } from '../../../../common/decorators/skip-api-response.decorator';
import { AiService } from '../../application/ai.service';
import { ChatDto } from './dto/chat.dto';

// Streaming chat endpoint (SSE). Response is exempted from the global
// ApiResponseDto envelope via @SkipApiResponse so the stream isn't corrupted.
@RequireActiveOrg()
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @SkipApiResponse()
  @Sse('chat', { method: RequestMethod.POST })
  chat(
    @Session() session: UserSession,
    @Req() req: Request,
    @Body() dto: ChatDto,
  ): Observable<MessageEvent> {
    const headers = req.headers as HeadersInit;
    const events = this.aiService.chat(dto.messages, session, headers);
    return from(events).pipe(
      map((event) => ({ data: JSON.stringify(event) }) as MessageEvent),
    );
  }
}
