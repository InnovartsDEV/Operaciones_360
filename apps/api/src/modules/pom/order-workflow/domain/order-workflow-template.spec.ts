import {
  ORDER_WORKFLOW_ACTIONS,
  ORDER_WORKFLOW_CATALOG,
  ORDER_WORKFLOW_CHECKS,
  ORDER_WORKFLOW_CURRENT_TEMPLATE,
  WorkflowCheckMissingError,
  availableActions,
  resolveTransition,
  validateWorkflow,
  wasteRequestStatusSchema,
  type OrderWorkflowCheck,
  type WasteRequestStatus,
  type WorkflowContext,
  type WorkflowDefinition,
} from '@repo/shared';

const definition: WorkflowDefinition =
  ORDER_WORKFLOW_CURRENT_TEMPLATE.definition;
const STATUSES = wasteRequestStatusSchema.options as WasteRequestStatus[];

const LEGACY_TRANSITIONS: Record<WasteRequestStatus, WasteRequestStatus[]> = {
  PENDIENTE: ['BLOQUEADA', 'PENDIENTE_COTIZACION', 'CERRADA', 'RECHAZADA'],
  BLOQUEADA: ['PENDIENTE_COTIZACION', 'PROGRAMADA', 'CERRADA', 'RECHAZADA'],
  PENDIENTE_COTIZACION: ['COTIZADA', 'CERRADA', 'RECHAZADA'],
  COTIZADA: ['CERRADA', 'RECHAZADA'],
  PROGRAMADA: ['PENDIENTE_COTIZACION', 'EN_EJECUCION', 'CERRADA', 'RECHAZADA'],
  EN_EJECUCION: ['CERRADA'],
  PENDIENTE_CREACION_SIESA: ['CERRADA', 'RECHAZADA'],
  RECHAZADA_CLIENTE: ['PENDIENTE_COTIZACION', 'RECHAZADA'],
  CERRADA: ['PENDIENTE_COTIZACION'],
  RECHAZADA: [],
};

const LEGACY_SYSTEM_ONLY: WasteRequestStatus[] = [
  'COTIZADA',
  'PENDIENTE_CREACION_SIESA',
  'EN_EJECUCION',
];

function legacyManualTarget(
  from: WasteRequestStatus,
  to: WasteRequestStatus,
  quotesEnabled: boolean,
): boolean {
  const base = LEGACY_TRANSITIONS[from];
  const targets = quotesEnabled
    ? base
    : [
        ...(from === 'PENDIENTE' ? (['PROGRAMADA'] as const) : []),
        ...base.filter((status) => status !== 'PENDIENTE_COTIZACION'),
      ];
  return targets.includes(to) && !LEGACY_SYSTEM_ONLY.includes(to);
}

const legacyAfterReview = (quotesEnabled: boolean): WasteRequestStatus =>
  quotesEnabled ? 'PENDIENTE_COTIZACION' : 'PROGRAMADA';

function ctx(
  overrides: Partial<Record<OrderWorkflowCheck, boolean>> = {},
  quotesEnabled = true,
): WorkflowContext {
  const checks = Object.fromEntries(
    Object.keys(ORDER_WORKFLOW_CHECKS).map((key) => [key, true]),
  ) as Record<OrderWorkflowCheck, boolean>;
  return {
    checks: { ...checks, 'mora-confirmada': false, ...overrides },
    modules: new Set(quotesEnabled ? ['TMS_CORE', 'QUOTES'] : ['TMS_CORE']),
  };
}

function manualTargets(from: WasteRequestStatus, context: WorkflowContext) {
  return [
    ...new Set(
      availableActions(definition, from, context, ['MANUAL'])
        .filter(
          (entry) =>
            !ORDER_WORKFLOW_ACTIONS[
              entry.action as keyof typeof ORDER_WORKFLOW_ACTIONS
            ]?.dedicated,
        )
        .map((entry) => entry.transition.to),
    ),
  ].sort();
}

function target(
  from: WasteRequestStatus | null,
  action: string,
  context: WorkflowContext,
) {
  const resolution = resolveTransition(definition, from, action, context);
  return resolution.status === 'ok' ? resolution.transition.to : resolution;
}

describe('plantilla de flujo de solicitudes (v1)', () => {
  it('es válida para el catálogo de solicitudes', () => {
    expect(validateWorkflow(definition, ORDER_WORKFLOW_CATALOG)).toEqual([]);
  });

  it('tiene una etapa por cada estado de hoy, con el mismo código', () => {
    expect(definition.states.map((state) => state.code).sort()).toEqual(
      [...STATUSES].sort(),
    );
  });

  describe.each([true, false])('cambios manuales (Cotización %s)', (quotes) => {
    it.each(STATUSES)('desde %s ofrece los mismos destinos que hoy', (from) => {
      const expected = STATUSES.filter((to) =>
        legacyManualTarget(from, to, quotes),
      ).sort();
      expect(manualTargets(from, ctx({}, quotes))).toEqual(expected);
    });

    it.each(STATUSES)('desde %s pide motivo igual que hoy', (from) => {
      for (const entry of availableActions(definition, from, ctx({}, quotes), [
        'MANUAL',
      ])) {
        if (
          ORDER_WORKFLOW_ACTIONS[
            entry.action as keyof typeof ORDER_WORKFLOW_ACTIONS
          ]?.dedicated
        ) {
          continue;
        }
        const optional =
          from === 'PENDIENTE' &&
          entry.transition.to === legacyAfterReview(quotes);
        expect(entry.transition.requiresReason ?? false).toBe(!optional);
      }
    });
  });

  it('a programación exige cliente verificado, como changeStatus', () => {
    expect(
      resolveTransition(
        definition,
        'BLOQUEADA',
        'TO_SCHEDULING',
        ctx({ 'cliente-verificado': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['CLIENTE_VERIFICADO'] });
    expect(
      resolveTransition(
        definition,
        'PENDIENTE',
        'REVIEW',
        ctx({ 'cliente-verificado': false }, false),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['CLIENTE_VERIFICADO'] });
  });

  it.each([
    [false, false, false, 'BLOQUEADA'],
    [false, true, false, 'BLOQUEADA'],
    [true, true, false, 'BLOQUEADA'],
    [true, false, true, 'BLOQUEADA'],
    [true, false, false, 'PROGRAMADA'],
  ])(
    'entrada: verificado %s, mora %s, Siesa sin respuesta %s → %s (resolveEntry)',
    (verified, overdue, failed, expected) => {
      const context = ctx({
        'cliente-verificado': verified,
        'cartera-al-dia': !overdue && !failed,
      });
      expect(target(null, 'SUBMIT', context)).toBe(expected);
    },
  );

  it('aceptar la cotización: cliente nuevo espera al ERP, verificado se programa', () => {
    expect(
      target('COTIZADA', 'CLIENT_ACCEPT', ctx({ 'cliente-verificado': false })),
    ).toBe('PENDIENTE_CREACION_SIESA');
    expect(target('COTIZADA', 'CLIENT_ACCEPT', ctx())).toBe('PROGRAMADA');
    expect(
      resolveTransition(
        definition,
        'COTIZADA',
        'CLIENT_ACCEPT',
        ctx({ 'contrato-firmado': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['CONTRATO_FIRMADO'] });
    expect(target('COTIZADA', 'CLIENT_REJECT', ctx())).toBe(
      'RECHAZADA_CLIENTE',
    );
  });

  it('revalidar con el ERP (revalidateClient)', () => {
    expect(
      target(
        'PENDIENTE_CREACION_SIESA',
        'ERP_CLIENT_CREATED',
        ctx({ 'cartera-al-dia': false }),
      ),
    ).toBe('BLOQUEADA');
    expect(
      target('PENDIENTE_CREACION_SIESA', 'ERP_CLIENT_CREATED', ctx()),
    ).toBe('PROGRAMADA');
    expect(
      resolveTransition(
        definition,
        'PENDIENTE_CREACION_SIESA',
        'ERP_CLIENT_CREATED',
        ctx({ 'cartera-consultable': false, 'cartera-al-dia': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['CARTERA_CONSULTADA'] });
    expect(
      resolveTransition(
        definition,
        'PENDIENTE_CREACION_SIESA',
        'ERP_CLIENT_CREATED',
        ctx({ 'cliente-verificado': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['CLIENTE_EN_SIESA'] });
  });

  it('decidir cartera (decideCartera)', () => {
    const mora = { 'mora-confirmada': true, 'cartera-al-dia': false };
    expect(target('BLOQUEADA', 'CREDIT_APPROVE', ctx(mora))).toBe(
      'PENDIENTE_COTIZACION',
    );
    expect(target('BLOQUEADA', 'CREDIT_APPROVE', ctx(mora, false))).toBe(
      'PROGRAMADA',
    );
    expect(target('BLOQUEADA', 'REJECT', ctx(mora))).toBe('RECHAZADA');
    expect(target('BLOQUEADA', 'CREDIT_APPROVE', ctx())).toEqual({
      status: 'unavailable',
    });
  });

  it('con mora confirmada, salir de BLOQUEADA pide decideCartera (E20)', () => {
    const mora = ctx({ 'mora-confirmada': true, 'cartera-al-dia': false });
    for (const entry of availableActions(definition, 'BLOQUEADA', mora, [
      'MANUAL',
    ])) {
      if (entry.action === 'CLOSE') continue;
      expect(entry.transition.permission).toBe('wasteRequest:decideCartera');
    }
    for (const entry of availableActions(definition, 'BLOQUEADA', ctx(), [
      'MANUAL',
    ])) {
      expect(entry.transition.permission).toBe('wasteRequest:update');
    }
  });

  it('inicia la ejecución solo con un viaje finalizado', () => {
    expect(target('PROGRAMADA', 'START_EXECUTION', ctx())).toBe('EN_EJECUCION');
    expect(
      target(
        'PROGRAMADA',
        'START_EXECUTION',
        ctx({ 'viaje-finalizado': false }),
      ),
    ).toEqual({ status: 'unavailable' });
    expect(target('EN_EJECUCION', 'START_EXECUTION', ctx())).toEqual({
      status: 'unavailable',
    });
  });

  it('cotizar exige tarifas, ejes y correo del portal', () => {
    expect(
      resolveTransition(
        definition,
        'PENDIENTE_COTIZACION',
        'QUOTE_SEND',
        ctx({ 'tarifas-completas': false, 'correo-portal': false }),
      ),
    ).toMatchObject({
      status: 'blocked',
      missing: ['TARIFAS', 'CORREO_PORTAL'],
    });
    expect(target('PENDIENTE_COTIZACION', 'QUOTE_SEND', ctx())).toBe(
      'COTIZADA',
    );
  });

  it('devolver a cotización y cerrar revisan los servicios', () => {
    expect(
      resolveTransition(
        definition,
        'PROGRAMADA',
        'BACK_TO_QUOTE',
        ctx({ 'sin-servicios-activos': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['SIN_SERVICIOS'] });
    expect(
      resolveTransition(
        definition,
        'EN_EJECUCION',
        'CLOSE',
        ctx({ 'sin-servicios-en-curso': false }),
      ),
    ).toMatchObject({ status: 'blocked', missing: ['SERVICIOS_QUIETOS'] });
    expect(
      target(
        'PENDIENTE_COTIZACION',
        'CLOSE',
        ctx({ 'sin-servicios-en-curso': false }),
      ),
    ).toBe('CERRADA');
  });

  it('falla si falta el valor de una comprobación', () => {
    expect(() =>
      resolveTransition(definition, null, 'SUBMIT', {
        checks: {},
        modules: new Set(),
      }),
    ).toThrow(WorkflowCheckMissingError);
  });
});

describe('validador de flujos', () => {
  const base: WorkflowDefinition = {
    entityType: 'ORDER',
    code: 'PRUEBA',
    name: 'Prueba',
    states: [
      { code: 'ABIERTA', name: 'Abierta', category: 'OPEN', isInitial: true },
      { code: 'HECHA', name: 'Hecha', category: 'COMPLETED', isFinal: true },
    ],
    transitions: [
      {
        from: 'ABIERTA',
        action: 'CLOSE',
        to: 'HECHA',
        label: 'Cerrar',
        trigger: 'MANUAL',
        priority: 1,
      },
    ],
  };
  const codes = (definition: WorkflowDefinition) =>
    validateWorkflow(definition, ORDER_WORKFLOW_CATALOG).map(
      (issue) => issue.code,
    );

  it('acepta un flujo mínimo', () => {
    expect(codes(base)).toEqual([]);
  });

  it('rechaza salidas desde una etapa final y destinos que no existen', () => {
    expect(
      codes({
        ...base,
        transitions: [
          ...base.transitions,
          {
            from: 'HECHA',
            action: 'REJECT',
            to: 'NO_EXISTE',
            label: 'x',
            trigger: 'MANUAL',
            priority: 1,
          },
        ],
      }),
    ).toEqual(expect.arrayContaining(['unknown-state', 'leaves-final']));
  });

  it('rechaza ciclos sin marca y ciclos automáticos', () => {
    const states = [
      ...base.states,
      { code: 'OTRA', name: 'Otra', category: 'OPEN' as const },
    ];
    const loop = (trigger: 'MANUAL' | 'SYSTEM', action: string) => [
      { from: 'ABIERTA', action, to: 'OTRA', label: 'a', trigger, priority: 1 },
      { from: 'OTRA', action, to: 'ABIERTA', label: 'b', trigger, priority: 1 },
    ];
    expect(
      codes({
        ...base,
        states,
        transitions: [...base.transitions, ...loop('MANUAL', 'REVIEW')],
      }),
    ).toContain('unmarked-cycle');
    expect(
      codes({
        ...base,
        states,
        transitions: [
          ...base.transitions,
          ...loop('SYSTEM', 'START_EXECUTION'),
        ],
      }),
    ).toEqual(expect.arrayContaining(['system-cycle', 'unmarked-cycle']));
  });

  it('rechaza comprobaciones, servicios y requisitos desconocidos', () => {
    expect(
      codes({
        ...base,
        transitions: [
          {
            ...base.transitions[0],
            requires: ['NADA'],
            when: [
              { check: 'no-existe' },
              { check: 'modulo-activo', params: { module: 'NINGUNO' } },
            ],
          },
        ],
      }),
    ).toEqual(
      expect.arrayContaining([
        'unknown-requirement',
        'unknown-check',
        'unknown-module',
      ]),
    );
  });

  it('acepta acciones propias solo si son manuales', () => {
    const custom = (trigger: 'MANUAL' | 'SYSTEM') => ({
      ...base,
      transitions: [
        { ...base.transitions[0], action: 'INSPECCIONAR', trigger },
      ],
    });
    expect(codes(custom('MANUAL'))).toEqual([]);
    expect(codes(custom('SYSTEM'))).toContain('custom-action');
  });

  it('exige forma correcta en requisitos manuales y automáticos', () => {
    expect(
      codes({
        ...base,
        states: [
          {
            ...base.states[0],
            requirements: [
              { code: 'POLIZA', kind: 'MANUAL', label: 'Póliza' },
              { code: 'CARTERA', kind: 'AUTO', label: 'Cartera' },
            ],
          },
          base.states[1],
        ],
      }),
    ).toEqual(expect.arrayContaining(['manual-shape', 'auto-without-check']));
  });
});
