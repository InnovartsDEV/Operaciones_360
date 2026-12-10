import { Logger } from '@nestjs/common';
import {
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  type WorkflowDefinition,
} from '@repo/shared';
import { orderChecks, type OrderSnapshot } from './order-check-evaluator';
import { judgeShadow } from './workflow-shadow';
import { OrderWorkflowShadow } from '../application/order-workflow-shadow.service';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn().mockResolvedValue([
    {
      name: 'admin',
      permission: { wasteRequest: ['update', 'decideCartera'] },
    },
    { name: 'member', permission: { wasteRequest: ['update'] } },
  ]),
}));

const definition: WorkflowDefinition =
  ORDER_WORKFLOW_CURRENT_TEMPLATE.definition;

const snapshot = (overrides: Partial<OrderSnapshot> = {}): OrderSnapshot => ({
  clientSiesaVerified: true,
  carteraHasOverdue: false,
  carteraCheckFailed: false,
  requiresTransport: false,
  tripsCount: null,
  pendienteDeProgramacion: true,
  services: [],
  ...overrides,
});

const quotes = new Set(['TMS_CORE', 'QUOTES']);

describe('orderChecks', () => {
  it('deriva las comprobaciones de la solicitud', () => {
    expect(
      orderChecks(
        snapshot({
          carteraHasOverdue: true,
          requiresTransport: true,
          services: [
            {
              status: 'EN_RUTA',
              disposalTripId: null,
              disposalTripStatus: null,
            },
          ],
        }),
      ),
    ).toEqual({
      'cliente-verificado': true,
      'cartera-al-dia': false,
      'cartera-consultable': true,
      'mora-confirmada': true,
      'ejes-definidos': false,
      'con-pendiente-programacion': true,
      'sin-servicios-activos': false,
      'sin-servicios-en-curso': false,
    });
  });

  it('un viaje de báscula sin finalizar cuenta como servicio en curso', () => {
    expect(
      orderChecks(
        snapshot({
          services: [
            {
              status: 'EJECUTADO',
              disposalTripId: 'trip-1',
              disposalTripStatus: 'EN_PLANTA',
            },
          ],
        }),
      )['sin-servicios-en-curso'],
    ).toBe(false);
  });

  it('los datos que pasa el servicio mandan sobre los derivados', () => {
    const checks = orderChecks(snapshot(), {
      'cartera-al-dia': false,
      'contrato-firmado': true,
    });
    expect(checks['cartera-al-dia']).toBe(false);
    expect(checks['contrato-firmado']).toBe(true);
  });

  it('sin solicitud solo quedan los datos que pasa el servicio', () => {
    expect(orderChecks(null, { 'viaje-finalizado': true })).toEqual({
      'viaje-finalizado': true,
    });
  });
});

describe('judgeShadow', () => {
  const ctx = (checks: Record<string, boolean>, modules = quotes) => ({
    checks,
    modules,
  });

  it('coincide cuando el flujo da el mismo destino', () => {
    expect(
      judgeShadow(
        definition,
        { from: null, to: 'PROGRAMADA', action: 'SUBMIT' },
        ctx({ 'cliente-verificado': true, 'cartera-al-dia': true }),
      ),
    ).toMatchObject({ kind: 'match', transition: { priority: 3 } });
  });

  it('marca otro destino', () => {
    expect(
      judgeShadow(
        definition,
        { from: null, to: 'PROGRAMADA', action: 'SUBMIT' },
        ctx({ 'cliente-verificado': false }),
      ),
    ).toMatchObject({ kind: 'other-target', transition: { to: 'BLOQUEADA' } });
  });

  it('marca una salida que el flujo no tiene', () => {
    expect(
      judgeShadow(
        definition,
        { from: 'CERRADA', to: 'PROGRAMADA', action: 'REQUOTE' },
        ctx({}),
      ),
    ).toEqual({ kind: 'no-exit', action: 'REQUOTE' });
  });

  it('marca requisitos sin cumplir', () => {
    expect(
      judgeShadow(
        definition,
        { from: 'EN_EJECUCION', to: 'CERRADA', action: 'CLOSE' },
        ctx(
          orderChecks(
            snapshot({
              services: [
                {
                  status: 'RECOLECTANDO',
                  disposalTripId: null,
                  disposalTripStatus: null,
                },
              ],
            }),
          ),
        ),
      ),
    ).toMatchObject({ kind: 'blocked', missing: ['SERVICIOS_QUIETOS'] });
  });

  it('un cambio manual busca la acción por el destino', () => {
    expect(
      judgeShadow(
        definition,
        { from: 'BLOQUEADA', to: 'PENDIENTE_COTIZACION' },
        ctx(orderChecks(snapshot())),
      ),
    ).toMatchObject({ kind: 'match', transition: { action: 'TO_QUOTE' } });
    expect(
      judgeShadow(
        definition,
        { from: 'BLOQUEADA', to: 'PENDIENTE_COTIZACION' },
        ctx(orderChecks(snapshot()), new Set(['TMS_CORE'])),
      ),
    ).toMatchObject({ kind: 'no-exit' });
    expect(
      judgeShadow(
        definition,
        { from: 'PENDIENTE_COTIZACION', to: 'COTIZADA' },
        ctx(orderChecks(snapshot())),
      ),
    ).toMatchObject({ kind: 'no-exit' });
  });

  it('avisa si falta una comprobación', () => {
    expect(
      judgeShadow(
        definition,
        { from: 'PROGRAMADA', to: 'EN_EJECUCION', action: 'START_EXECUTION' },
        ctx({}),
      ),
    ).toEqual({ kind: 'missing-check', check: 'viaje-finalizado' });
  });
});

describe('OrderWorkflowShadow', () => {
  const ORG = 'org-sombra';
  let warn: jest.SpyInstance;
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  function build(
    role = 'admin',
    forOrder: jest.Mock = jest
      .fn()
      .mockResolvedValue({ versionId: 'v1', definition }),
  ) {
    const prisma = {
      organizationModule: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ module: 'TMS_CORE' }, { module: 'QUOTES' }]),
      },
      member: { findUnique: jest.fn().mockResolvedValue({ role }) },
      organizationRole: { findMany: jest.fn().mockResolvedValue([]) },
      rolePermissionOverride: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return new OrderWorkflowShadow(prisma as never, { forOrder } as never);
  }

  const base = {
    organizationId: ORG,
    orderId: 'order-1',
    folio: 'SOL-0001',
    actorUserId: 'user-1',
    endpointPermission: 'wasteRequest:update',
  };

  beforeEach(() => {
    invalidateOrganizationModules(ORG);
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('anota ok cuando el flujo coincide', async () => {
    await build().observe({
      ...base,
      from: 'PROGRAMADA',
      to: 'CERRADA',
      action: 'CLOSE',
      snapshot: snapshot(),
    });
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(
        '[Workflow] ok SOL-0001 CLOSE PROGRAMADA→CERRADA',
      ),
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('anota la diferencia cuando el flujo iría a otro lado', async () => {
    await build().observe({
      ...base,
      from: 'COTIZADA',
      to: 'PROGRAMADA',
      action: 'CLIENT_ACCEPT',
      snapshot: snapshot({ clientSiesaVerified: false }),
      facts: { 'contrato-firmado': true },
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[Workflow] diferencia SOL-0001 CLIENT_ACCEPT'),
    );
  });

  it('con mora y sin decideCartera, la diferencia sale como esperada (E20)', async () => {
    await build('member').observe({
      ...base,
      from: 'BLOQUEADA',
      to: 'PENDIENTE_COTIZACION',
      snapshot: snapshot({ carteraHasOverdue: true }),
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[Workflow] diferencia esperada (E20)'),
    );
  });

  it('ignora los cambios que no mueven el estado', async () => {
    const forOrder = jest.fn();
    await build('admin', forOrder).observe({
      ...base,
      from: 'PROGRAMADA',
      to: 'PROGRAMADA',
      snapshot: snapshot(),
    });
    expect(forOrder).not.toHaveBeenCalled();
  });

  it('nunca lanza: anota el error y sigue', async () => {
    const forOrder = jest.fn().mockImplementation(() => {
      throw new Error('base caída');
    });
    await expect(
      build('admin', forOrder).observe({
        ...base,
        from: 'PROGRAMADA',
        to: 'CERRADA',
        action: 'CLOSE',
        snapshot: snapshot(),
      }),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('[Workflow] error SOL-0001'),
    );
  });
});
