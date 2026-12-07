import {
  applyDecorators,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ORGANIZATION_MODULE_LABELS,
  type OrganizationModuleCode,
} from '@repo/shared';
import { PrismaService } from '../../modules/platform/prisma/prisma.service';
import { getEnabledModules } from '../../lib/organization-modules';

export const REQUIRED_MODULES = 'required_organization_modules';

export function moduleDisabledMessage(module: OrganizationModuleCode): string {
  return `El módulo ${ORGANIZATION_MODULE_LABELS[module]} no está activo para esta organización.`;
}

type ModuleRequest = {
  params?: Record<string, string | undefined>;
  session?: { session?: { activeOrganizationId?: string | null } } | null;
};

@Injectable()
export class OrganizationModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndMerge<OrganizationModuleCode[]>(
      REQUIRED_MODULES,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<ModuleRequest>();
    const organizationId =
      request.params?.organizationId ??
      request.session?.session?.activeOrganizationId ??
      null;
    if (!organizationId) return true;

    const enabled = await getEnabledModules(this.prisma, organizationId);
    const missing = required.find((module) => !enabled.has(module));
    if (missing) throw new ForbiddenException(moduleDisabledMessage(missing));
    return true;
  }
}

export const RequiresModule = (...modules: OrganizationModuleCode[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_MODULES, modules),
    UseGuards(OrganizationModuleGuard),
  );
