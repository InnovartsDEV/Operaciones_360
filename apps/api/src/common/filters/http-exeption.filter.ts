import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiResponseDto } from '../res/response';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    let message = exception.message;
    let error: string | string[] | undefined;

    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const res = exceptionResponse as {
        message?: string | string[];
        error?: string;
      };
      if (Array.isArray(res.message)) {
        message = res.message.join(', ');
      } else if (typeof res.message === 'string') {
        message = res.message;
      }
      error = res.error;
    }

    const apiResponse = ApiResponseDto.fail(message, error, status);

    response.status(status).json(apiResponse);
  }
}
