import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Observable, tap } from 'rxjs';
import { AuditContext } from '../../../../common/middleware/request-context.types';
import {
  AUDIT_LOG_PORT,
  type AuditLogPort,
} from '../../domain/ports/audit-log.port';
import { AUDITED_ENTITY_TYPE } from './audited.decorator';

interface AuditableRequest {
  method: string;
  params: Record<string, string>;
  body?: unknown;
  auditContext?: AuditContext;
  session?: UserSession;
}

const ACTION_BY_METHOD: Record<string, string> = {
  POST: 'created',
  PATCH: 'updated',
  PUT: 'updated',
  DELETE: 'deleted',
};

const METHODS_WITH_BODY = new Set(['POST', 'PATCH', 'PUT']);

const REDACTED_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'secret',
]);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) =>
      REDACTED_KEYS.has(key) ? [key, '[redacted]'] : [key, redact(item)],
    ),
  );
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(AUDIT_LOG_PORT) private readonly auditLog: AuditLogPort,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const entityType = this.reflector.get<string>(
      AUDITED_ENTITY_TYPE,
      context.getHandler(),
    );

    if (!entityType) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<AuditableRequest>();
    const action = `${entityType.toLowerCase()}.${ACTION_BY_METHOD[request.method] ?? 'mutated'}`;

    return next.handle().pipe(
      tap((response: unknown) => {
        const entityId = this.extractEntityId(response, request);
        const metadata = METHODS_WITH_BODY.has(request.method)
          ? { body: redact(request.body) }
          : { result: this.extractPayload(response) };

        void this.auditLog
          .record({
            action,
            entityType,
            entityId,
            organizationId:
              request.session?.session.activeOrganizationId ?? null,
            actorUserId: request.session?.user.id ?? null,
            requestId: request.auditContext?.requestId ?? null,
            ipAddress: request.auditContext?.ip ?? null,
            userAgent: request.auditContext?.userAgent ?? null,
            metadata: metadata as Record<string, unknown> | null,
          })
          .catch((error: unknown) =>
            this.logger.error('Failed to write audit log', error),
          );
      }),
    );
  }

  private extractEntityId(
    response: unknown,
    request: AuditableRequest,
  ): string | null {
    const payload = response as
      | { data?: { id?: string }; id?: string }
      | undefined;
    return payload?.data?.id ?? payload?.id ?? request.params.id ?? null;
  }

  private extractPayload(response: unknown): unknown {
    const payload = response as { data?: unknown } | undefined;
    return payload?.data ?? payload ?? null;
  }
}
