import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  OrganizationModuleGuard,
  REQUIRED_MODULES,
} from './requires-module.decorator';
import { invalidateOrganizationModules } from '../../lib/organization-modules';

function contextFor(
  request: object,
  required?: string[],
): {
  context: ExecutionContext;
  reflector: Reflector;
} {
  const handler = () => undefined;
  class Target {}
  if (required) Reflect.defineMetadata(REQUIRED_MODULES, required, Target);
  const context = {
    getHandler: () => handler,
    getClass: () => Target,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, reflector: new Reflector() };
}

function prismaWith(modules: string[]) {
  return {
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue(modules.map((module) => ({ module }))),
    },
  };
}

describe('OrganizationModuleGuard', () => {
  beforeEach(() => {
    invalidateOrganizationModules('org-1');
    invalidateOrganizationModules('org-2');
  });

  it('deja pasar si la organización activa tiene el módulo', async () => {
    const { context, reflector } = contextFor(
      { session: { session: { activeOrganizationId: 'org-1' } } },
      ['WASTE'],
    );
    const guard = new OrganizationModuleGuard(
      reflector,
      prismaWith(['TMS_CORE', 'WASTE']) as never,
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('responde 403 con el nombre del módulo si está apagado', async () => {
    const { context, reflector } = contextFor(
      { session: { session: { activeOrganizationId: 'org-1' } } },
      ['WASTE'],
    );
    const guard = new OrganizationModuleGuard(
      reflector,
      prismaWith(['TMS_CORE']) as never,
    );
    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException(
        'El módulo Residuos no está activo para esta organización.',
      ),
    );
  });

  it('exige todos los módulos pedidos', async () => {
    const { context, reflector } = contextFor(
      { session: { session: { activeOrganizationId: 'org-1' } } },
      ['CUSTOMER_PORTAL', 'WASTE'],
    );
    const guard = new OrganizationModuleGuard(
      reflector,
      prismaWith(['CUSTOMER_PORTAL']) as never,
    );
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('usa la organización de la ruta antes que la activa', async () => {
    const { context, reflector } = contextFor(
      {
        params: { organizationId: 'org-2' },
        session: { session: { activeOrganizationId: 'org-1' } },
      },
      ['CUSTOMER_PORTAL'],
    );
    const prisma = prismaWith(['CUSTOMER_PORTAL']);
    const guard = new OrganizationModuleGuard(reflector, prisma as never);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.organizationModule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-2', enabled: true },
      }),
    );
  });

  it('sin organización no decide y deja la respuesta a los demás guards', async () => {
    const { context, reflector } = contextFor({ session: null }, ['WASTE']);
    const prisma = prismaWith([]);
    const guard = new OrganizationModuleGuard(reflector, prisma as never);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.organizationModule.findMany).not.toHaveBeenCalled();
  });

  it('sin módulos requeridos no consulta nada', async () => {
    const { context, reflector } = contextFor({
      session: { session: { activeOrganizationId: 'org-1' } },
    });
    const prisma = prismaWith([]);
    const guard = new OrganizationModuleGuard(reflector, prisma as never);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(prisma.organizationModule.findMany).not.toHaveBeenCalled();
  });
});
