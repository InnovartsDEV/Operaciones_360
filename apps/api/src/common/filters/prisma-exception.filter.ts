import { ArgumentsHost, Catch, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { HttpExceptionFilter } from './http-exeption.filter';

const INVALID_TEXT_REPRESENTATION = '22P02';

export function isInvalidUuidError(
  exception: Prisma.PrismaClientKnownRequestError,
): boolean {
  if (exception.code === 'P2023') {
    return /uuid/i.test(exception.message);
  }
  if (exception.code !== 'P2007') return false;
  const cause = (
    exception.meta as
      | {
          driverAdapterError?: {
            cause?: { originalCode?: string; originalMessage?: string };
          };
        }
      | undefined
  )?.driverAdapterError?.cause;
  return (
    cause?.originalCode === INVALID_TEXT_REPRESENTATION &&
    /uuid/i.test(cause.originalMessage ?? '')
  );
}

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  private readonly httpExceptionFilter = new HttpExceptionFilter();

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    if (host.getType() === 'http' && isInvalidUuidError(exception)) {
      this.httpExceptionFilter.catch(
        new NotFoundException('Recurso no encontrado.'),
        host,
      );
      return;
    }
    super.catch(exception, host);
  }
}
