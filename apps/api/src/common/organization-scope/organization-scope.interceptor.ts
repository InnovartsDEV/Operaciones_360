import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { CROSS_ORGANIZATION } from './cross-organization.decorator';
import { runInOrganizationScope } from './organization-scope.context';

type ScopedRequest = {
  method?: string;
  route?: { path?: string };
  originalUrl?: string;
  params?: Record<string, string | undefined>;
  session?: { session?: { activeOrganizationId?: string | null } } | null;
};

@Injectable()
export class OrganizationScopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<ScopedRequest>();
    const crossOrganization =
      this.reflector.getAllAndOverride<boolean>(CROSS_ORGANIZATION, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    const scope = {
      organizationId:
        request.session?.session?.activeOrganizationId ??
        request.params?.organizationId ??
        null,
      crossOrganization,
      route: `${request.method ?? ''} ${request.route?.path ?? request.originalUrl ?? ''}`,
    };
    return new Observable((subscriber) => {
      const subscription = runInOrganizationScope(scope, () =>
        next.handle().subscribe(subscriber),
      );
      return () => subscription.unsubscribe();
    });
  }
}
