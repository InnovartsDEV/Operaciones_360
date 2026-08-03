import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponseDto } from '../res/response';
import { SKIP_API_RESPONSE } from '../decorators/skip-api-response.decorator';
import type { Response } from 'express';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_API_RESPONSE, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skip) {
      return next.handle();
    }

    return next.handle().pipe(
      map((response) => {
        const ctx = context.switchToHttp();
        const res = ctx.getResponse<Response>();

        if (response instanceof ApiResponseDto) {
          res.status(response.statusCode);
          return response;
        }

        return ApiResponseDto.ok(response);
      }),
    );
  }
}
