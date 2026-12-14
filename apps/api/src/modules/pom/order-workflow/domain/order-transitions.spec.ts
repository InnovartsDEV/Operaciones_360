import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  type WorkflowDefinition,
} from '@repo/shared';
import { orderChecks, type OrderSnapshot } from './order-check-evaluator';
import {
  decideManualTarget,
  decideOrderTransition,
  orderStatusEffect,
  requirementsSnapshot,
} from './order-transition';
import { OrderStages } from '../application/order-stages.service';
import { OrderTransitions } from '../application/order-transitions.service';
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
const ctx = (overrides: Partial<OrderSnapshot> = {}, modules = quotes) => ({
  checks: orderChecks(snapshot(overrides)),
  modules,
  manualDone: new Set<string>(),
});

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

describe('decisiones del flujo', () => {
  it('da el destino de una acción', () => {
    const outcome = decideOrderTransition(
      definition,
      'PROGRAMADA',
      'CLOSE',
      ctx(),
    );
    expect(outcome.kind).toBe('ok');
    if (outcome.kind === 'ok') {
      expect(outcome.transition.to).toBe('CERRADA');
      expect(outcome.target.category).toBe('COMPLETED');
    }
  });

  it('dice qué requisito falta, con su nombre', () => {
    const outcome = decideOrderTransition(
      definition,
      'PROGRAMADA',
      'CLOSE',
      ctx({
        services: [
          { status: 'EN_RUTA', disposalTripId: null, disposalTripStatus: null },
        ],
      }),
    );
    expect(outcome).toMatchObject({
      kind: 'blocked',
      missing: [
        {
          code: 'SERVICIOS_QUIETOS',
          label: 'Ningún servicio en ruta o recolectando',
        },
      ],
    });
  });

  it('una acción que la etapa no tiene no está disponible', () => {
    expect(
      decideOrderTransition(definition, 'CERRADA', 'CLOSE', ctx()).kind,
    ).toBe('unavailable');
  });

  it('un cambio manual busca la acción por el destino', () => {
    const outcome = decideManualTarget(
      definition,
      'BLOQUEADA',
      'PENDIENTE_COTIZACION',
      ctx(),
    );
    expect(outcome).toMatchObject({ kind: 'ok', action: 'TO_QUOTE' });
  });

  it('sin Cotización no se ofrece volver a cotizar', () => {
    expect(
      decideManualTarget(
        definition,
        'RECHAZADA_CLIENTE',
        'PENDIENTE_COTIZACION',
        ctx({}, new Set(['TMS_CORE'])),
      ).kind,
    ).toBe('unavailable');
  });

  it('la foto de requisitos guarda cada requisito de la etapa de origen', () => {
    expect(
      requirementsSnapshot(
        definition,
        'PROGRAMADA',
        ctx({ pendienteDeProgramacion: false }),
      ),
    ).toEqual({
      PENDIENTE_PROGRAMACION: false,
      SIN_SERVICIOS: true,
      SERVICIOS_QUIETOS: true,
    });
    expect(requirementsSnapshot(definition, 'COTIZADA', ctx())).toEqual({
      CONTRATO_FIRMADO: null,
    });
  });

  it('los efectos dependen de la categoría y de la acción', () => {
    expect(orderStatusEffect('CANCELLED', 'REJECT')).toMatchObject({
      cancelProposals: 'RECHAZADA',
      cancelReceivingWindows: true,
    });
    expect(orderStatusEffect('COMPLETED', 'CLOSE')).toMatchObject({
      cancelProposals: 'CERRADA',
      cancelReceivingWindows: true,
    });
    expect(orderStatusEffect('QUOTING', 'BACK_TO_QUOTE')).toMatchObject({
      cancelProposals: 'PENDIENTE_COTIZACION',
      cancelReceivingWindows: false,
    });
    expect(orderStatusEffect('QUOTING', 'CLIENT_REJECT').cancelProposals).toBe(
      null,
    );
    expect(orderStatusEffect('SCHEDULED', 'SUBMIT').schedulingPending).toBe(
      true,
    );
    expect(
      orderStatusEffect('IN_PROGRESS', 'START_EXECUTION').schedulingPending,
    ).toBe(null);
  });
});

describe('OrderTransitions', () => {
  const ORG = 'org-transiciones';

  function build(
    role = 'admin',
    flow: WorkflowDefinition = definition,
    checked: string[] = [],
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
      orderStatusChange: {
        findFirst: jest.fn().mockResolvedValue({ id: 'entry-1' }),
      },
      orderRequirementCheck: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            checked.map((code) => ({ requirement: { code } })),
          ),
      },
    };
    const reader = { forVersion: jest.fn().mockResolvedValue(flow) };
    return {
      transitions: new OrderTransitions(
        prisma as never,
        reader as never,
        new OrderStages(prisma as never, reader as never),
      ),
      prisma,
    };
  }

  const base = {
    organizationId: ORG,
    orderId: 'order-1',
    workflowVersionId: 'v1',
    actorUserId: 'user-1',
    endpointPermission: 'wasteRequest:update',
  };

  beforeEach(() => invalidateOrganizationModules(ORG));

  it('resuelve el destino con su registro para el historial', async () => {
    const { transitions } = build();
    const next = await transitions.resolve({
      ...base,
      from: 'PROGRAMADA',
      action: 'CLOSE',
      snapshot: snapshot(),
    });
    expect(next).toMatchObject({
      action: 'CLOSE',
      to: 'CERRADA',
      category: 'COMPLETED',
      record: {
        action: 'CLOSE',
        trigger: 'MANUAL',
        requirementsSnapshot: {
          PENDIENTE_PROGRAMACION: true,
          SIN_SERVICIOS: true,
          SERVICIOS_QUIETOS: true,
        },
        effect: { cancelProposals: 'CERRADA', cancelReceivingWindows: true },
      },
    });
  });

  it('la entrada usa los datos que pasa el servicio', async () => {
    const { transitions } = build();
    const next = await transitions.resolve({
      ...base,
      orderId: null,
      from: null,
      action: 'SUBMIT',
      actorUserId: null,
      endpointPermission: null,
      snapshot: null,
      facts: { 'cliente-verificado': true, 'cartera-al-dia': false },
    });
    expect(next).toMatchObject({ to: 'BLOQUEADA', category: 'BLOCKED' });
  });

  it('una transición que el flujo no tiene responde 400 con el mensaje de siempre', async () => {
    const { transitions } = build();
    await expect(
      transitions.resolve({
        ...base,
        from: 'CERRADA',
        to: 'PROGRAMADA',
        snapshot: snapshot(),
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'Transición de estado no permitida: CERRADA → PROGRAMADA.',
      ),
    );
  });

  it('un requisito sin cumplir responde 422 con lo que falta', async () => {
    const { transitions } = build();
    await expect(
      transitions.resolve({
        ...base,
        from: 'PROGRAMADA',
        action: 'BACK_TO_QUOTE',
        snapshot: snapshot({ pendienteDeProgramacion: false }),
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('E20: con mora y sin decideCartera no se saca de BLOQUEADA (403)', async () => {
    const { transitions } = build('member');
    await expect(
      transitions.resolve({
        ...base,
        from: 'BLOQUEADA',
        to: 'PENDIENTE_COTIZACION',
        snapshot: snapshot({ carteraHasOverdue: true }),
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('E20: sin mora basta el permiso del endpoint', async () => {
    const { transitions } = build('member');
    await expect(
      transitions.resolve({
        ...base,
        from: 'BLOQUEADA',
        to: 'PENDIENTE_COTIZACION',
        snapshot: snapshot(),
      }),
    ).resolves.toMatchObject({ action: 'TO_QUOTE' });
  });

  it('un requisito manual cuenta solo si está marcado en la entrada a la etapa', async () => {
    const flow: WorkflowDefinition = {
      ...definition,
      states: definition.states.map((state) =>
        state.code === 'PENDIENTE'
          ? {
              ...state,
              requirements: [
                ...(state.requirements ?? []),
                {
                  code: 'REVISADO',
                  kind: 'MANUAL',
                  label: 'Revisado por el comercial',
                  permission: 'wasteRequest:update',
                },
              ],
            }
          : state,
      ),
      transitions: definition.transitions.map((transition) =>
        transition.from === 'PENDIENTE' && transition.action === 'BLOCK'
          ? { ...transition, requires: ['REVISADO'] }
          : transition,
      ),
    };
    const input = {
      ...base,
      from: 'PENDIENTE',
      action: 'BLOCK',
      snapshot: snapshot(),
    };
    await expect(
      build('admin', flow).transitions.resolve(input),
    ).rejects.toThrow('No se puede bloquear: falta revisado por el comercial.');
    const marked = build('admin', flow, ['REVISADO']);
    await expect(marked.transitions.resolve(input)).resolves.toMatchObject({
      to: 'BLOQUEADA',
      record: { requirementsSnapshot: { REVISADO: true } },
    });
    expect(marked.prisma.orderRequirementCheck.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          orderId: 'order-1',
          stageEntryChangeId: 'entry-1',
          revokedAt: null,
        },
      }),
    );
  });
});
