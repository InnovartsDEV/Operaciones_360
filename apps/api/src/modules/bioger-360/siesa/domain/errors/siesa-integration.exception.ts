import { HttpException, HttpStatus } from '@nestjs/common';

export class SiesaIntegrationException extends HttpException {
  constructor(
    message: string,
    status: HttpStatus = HttpStatus.BAD_GATEWAY,
    details?: unknown,
  ) {
    super({ message, error: 'SiesaIntegrationError', details }, status);
  }
}
