import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ORGANIZATION_MODULES,
  parseOrganizationSettingSectionParam,
} from '@repo/shared';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Observable, from, switchMap, tap } from 'rxjs';
import { AuditContext } from '../../../../../common/middleware/request-context.types';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { getOrganizationSettings } from '../../../../../lib/organization-settings';
import {
  AUDIT_LOG_PORT,
  type AuditLogPort,
} from '../../domain/ports/audit-log.port';
import {
  AUDITED_ENTITY_TYPE,
  AUDITED_MODEL,
  AUDITED_ORGANIZATION_PARAM,
} from './audited.decorator';
import {
  diffEntities,
  flattenTariff,
  flattenWasteProfile,
  isPlainRecord,
  normalize,
  redact,
} from './audit-diff';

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

const SNAPSHOT_METHODS = new Set(['PATCH', 'PUT', 'DELETE']);

const MODEL_BY_ENTITY_TYPE: Record<string, string | null> = {
  Role: 'organizationRole',
  Treatment: 'wasteTreatment',
  WasteType: 'itemType',
  DisposalSite: 'location',
  AxleConfiguration: 'axleConfiguration',
  TransportationCompany: 'carrier',
  DriverCrewMember: 'crewMember',
  WasteRequest: 'order',
  WasteRequestDocument: 'orderDocument',
  WasteRequestDraft: 'orderDraft',
  WasteRequestNotificationSettings: 'orderNotificationSettings',
  Area: 'nodo',
  Zone: 'nodo',
  FixedRoute: 'routeTemplate',
  RouteExclusion: 'routeException',
  ScheduledService: 'tripStop',
  DeliveryProposal: 'scheduleProposal',
  TarifaResiduo: 'tariff',
  TarifaVehiculo: 'tariff',
  UserSession: null,
  OrganizationSupportAccess: null,
  OrganizationSetting: 'organizationSetting',
  SiesaSync: null,
};

const MODELS_WITH_WASTE_PROFILE = new Set(['client', 'itemType', 'order']);

const ORGANIZATION_SNAPSHOTS: Record<
  string,
  (
    prisma: PrismaService,
    organizationId: string,
  ) => Promise<Record<string, unknown>>
> = {
  organizationModules: async (prisma, organizationId) => {
    const rows = await prisma.organizationModule.findMany({
      where: { organizationId, enabled: true },
      select: { module: true },
    });
    const enabled = new Set<string>(rows.map((row) => row.module));
    return {
      modules: ORGANIZATION_MODULES.filter((module) => enabled.has(module)),
    };
  },
};

const REQUEST_SNAPSHOTS: Record<
  string,
  (
    prisma: PrismaService,
    request: AuditableRequest,
  ) => Promise<Record<string, unknown> | null>
> = {
  organizationSetting: async (prisma, request) => {
    const section = parseOrganizationSettingSectionParam(
      String(request.params?.section ?? ''),
    );
    const organizationId = request.session?.session.activeOrganizationId;
    if (!section || !organizationId) return null;
    return {
      ...(await getOrganizationSettings(prisma, organizationId, section)),
    };
  },
};

type PrismaDelegate = {
  findUnique?: (args: {
    where: { id: string };
    include?: Record<string, boolean>;
  }) => Promise<unknown>;
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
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
    const model = this.resolveModel(context, entityType);
    const organizationId = this.resolveOrganizationId(context, request);

    return from(this.loadSnapshot(request, model)).pipe(
      switchMap((before) =>
        next.handle().pipe(
          tap((response: unknown) => {
            const payload = this.extractPayload(response);
            const entityId = this.extractEntityId(response, request);

            void this.auditLog
              .record({
                action,
                entityType,
                entityId,
                organizationId,
                actorUserId: request.session?.user.id ?? null,
                requestId: request.auditContext?.requestId ?? null,
                ipAddress: request.auditContext?.ip ?? null,
                userAgent: request.auditContext?.userAgent ?? null,
                metadata: this.buildMetadata(request, before, payload),
              })
              .catch((error: unknown) =>
                this.logger.error('Failed to write audit log', error),
              );
          }),
        ),
      ),
    );
  }

  private resolveOrganizationId(
    context: ExecutionContext,
    request: AuditableRequest,
  ): string | null {
    const param = this.reflector.get<string | undefined>(
      AUDITED_ORGANIZATION_PARAM,
      context.getHandler(),
    );
    if (param) return request.params[param] ?? null;
    return request.session?.session.activeOrganizationId ?? null;
  }

  private resolveModel(
    context: ExecutionContext,
    entityType: string,
  ): string | null {
    const override = this.reflector.get<string | null | undefined>(
      AUDITED_MODEL,
      context.getHandler(),
    );
    if (override !== undefined) return override;

    if (entityType in MODEL_BY_ENTITY_TYPE) {
      return MODEL_BY_ENTITY_TYPE[entityType];
    }

    return entityType.charAt(0).toLowerCase() + entityType.slice(1);
  }

  private async loadSnapshot(
    request: AuditableRequest,
    model: string | null,
  ): Promise<Record<string, unknown> | null> {
    if (!model || !SNAPSHOT_METHODS.has(request.method)) return null;

    const requestSnapshot = REQUEST_SNAPSHOTS[model];
    if (requestSnapshot) {
      try {
        return await requestSnapshot(this.prisma, request);
      } catch (error) {
        this.logger.warn(`Audit snapshot failed for model "${model}"`, error);
        return null;
      }
    }

    const id = request.params?.id;
    if (!id) return null;

    const organizationSnapshot = ORGANIZATION_SNAPSHOTS[model];
    if (organizationSnapshot) {
      try {
        return await organizationSnapshot(this.prisma, id);
      } catch (error) {
        this.logger.warn(`Audit snapshot failed for model "${model}"`, error);
        return null;
      }
    }

    const delegate = (this.prisma as unknown as Record<string, PrismaDelegate>)[
      model
    ];
    if (typeof delegate?.findUnique !== 'function') return null;

    try {
      const withProfile = MODELS_WITH_WASTE_PROFILE.has(model);
      const isTariff = model === 'tariff';
      const row = await delegate.findUnique({
        where: { id },
        ...(withProfile ? { include: { wasteProfile: true } } : {}),
        ...(isTariff ? { include: { wasteDimension: true } } : {}),
      });
      if (!isPlainRecord(row)) return null;
      if (isTariff) return flattenTariff(row);
      return withProfile ? flattenWasteProfile(row) : row;
    } catch (error) {
      this.logger.warn(`Audit snapshot failed for model "${model}"`, error);
      return null;
    }
  }

  private buildMetadata(
    request: AuditableRequest,
    before: Record<string, unknown> | null,
    payload: unknown,
  ): Record<string, unknown> | null {
    if (request.method === 'POST') {
      const created = isPlainRecord(payload) ? payload : request.body;
      return { after: redact(normalize(created)) };
    }

    if (request.method === 'DELETE') {
      return before
        ? { before: redact(normalize(before)) }
        : { result: redact(normalize(payload)) };
    }

    if (before && isPlainRecord(payload)) {
      const changes = diffEntities(before, payload);
      if (Object.keys(changes).length > 0) return { changes };
    }

    return { body: redact(normalize(request.body)) };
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
