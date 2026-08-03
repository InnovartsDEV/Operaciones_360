import { randomUUID } from 'node:crypto';
import {
  Injectable,
  NestMiddleware,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { AuditContext } from './request-context.types';

const METHODS_WITH_BODY = new Set(['POST', 'PUT', 'PATCH']);

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);

    if (METHODS_WITH_BODY.has(req.method)) {
      const contentType = req.headers['content-type'] ?? '';
      if (!contentType.toLowerCase().includes('application/json')) {
        throw new UnsupportedMediaTypeException(
          'Content-Type must be application/json',
        );
      }
    }

    const auditContext: AuditContext = {
      requestId,
      ip: req.ip ?? req.socket?.remoteAddress,
      userAgent: req.headers['user-agent'],
    };
    (req as Request & { auditContext: AuditContext }).auditContext =
      auditContext;

    next();
  }
}
