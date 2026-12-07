import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import type { PrismaService } from '../../../../platform/prisma/prisma.service';
import type { AuditLogPort } from '../../domain/ports/audit-log.port';
import { AuditInterceptor } from './audit.interceptor';
import { Audited } from './audited.decorator';

class Handlers {
  @Audited('OrganizationModules', { organizationParam: 'id' })
  modules() {}

  @Audited('UserSession')
  other() {}
}

async function run(handler: keyof Handlers, method: string, response: unknown) {
  const record = jest.fn().mockResolvedValue(undefined);
  const prisma = {
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ module: 'WASTE' }, { module: 'TMS_CORE' }]),
    },
  };
  const interceptor = new AuditInterceptor(
    new Reflector(),
    prisma as unknown as PrismaService,
    { record } as unknown as AuditLogPort,
  );
  const request = {
    method,
    params: { id: 'configured-org' },
    body: {},
    session: {
      session: { activeOrganizationId: 'active-org' },
      user: { id: 'user-1' },
    },
  };
  const context = {
    getHandler: () => Handlers.prototype[handler],
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(response) };
  await lastValueFrom(interceptor.intercept(context, next));
  return record.mock.calls[0] as [Record<string, unknown>];
}

describe('AuditInterceptor', () => {
  it('records the previous and new module lists', async () => {
    const [entry] = await run('modules', 'PUT', { modules: ['TMS_CORE'] });
    expect(entry).toMatchObject({
      organizationId: 'configured-org',
      metadata: {
        changes: {
          modules: { from: ['TMS_CORE', 'WASTE'], to: ['TMS_CORE'] },
        },
      },
    });
  });

  it('keeps the active organization for every other endpoint', async () => {
    const [entry] = await run('other', 'PATCH', { id: 'x' });
    expect(entry.organizationId).toBe('active-org');
  });
});
