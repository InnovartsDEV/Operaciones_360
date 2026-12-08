import { BadRequestException } from '@nestjs/common';
import type { CreateWasteRequest } from '@repo/shared';
import { WasteOrderRulesService } from './waste-order-rules.service';
import { NEUTRAL_ORDER_LINE_RULES } from '../../pom/waste-requests/domain/neutral-order-line-rules';

const MISMATCH_MESSAGE =
  'La celda de disposición no corresponde al tipo de residuo seleccionado.';

const LINKS: Record<string, string | null> = {
  'T01:aceite': 'celda-04',
  'T02:aceite': 'celda-02',
  'T03:aceite': null,
};

function build(wasteEnabled = true) {
  const findUnique = jest.fn(
    ({
      where,
    }: {
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: string;
          wasteTypeId: string;
        };
      };
    }) => {
      const { tratamientoId, wasteTypeId } = where.tratamientoId_wasteTypeId;
      const key = `${tratamientoId}:${wasteTypeId}`;
      return Promise.resolve(
        key in LINKS ? { disposalSiteId: LINKS[key] } : null,
      );
    },
  );
  const prisma = {
    wasteTreatmentRule: { findUnique },
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue(wasteEnabled ? [{ module: 'WASTE' }] : []),
    },
  };
  const treatments = [
    { id: 'T01', disposalSite: { id: 'celda-04' } },
    { id: 'T02', disposalSite: { id: 'celda-02' } },
  ];
  const treatmentsService = {
    findByWasteType: jest.fn().mockResolvedValue(treatments),
  };
  const clientGenerators = {
    ensureClientGenerator: jest.fn().mockResolvedValue('gen-own'),
    assertAllowed: jest.fn().mockResolvedValue(undefined),
  };
  const rules = new WasteOrderRulesService(
    prisma as never,
    treatmentsService as never,
    clientGenerators as never,
  );
  return { rules, findUnique, treatments, treatmentsService, clientGenerators };
}

function request(overrides: Partial<CreateWasteRequest> = {}) {
  return {
    requiresTransport: true,
    dropoffAddress: 'Calle 1',
    dropoffDepartment: 'Antioquia',
    dropoffCity: 'Medellín',
    dropoffLat: 6.2,
    dropoffLng: -75.5,
    isPublicUtility: true,
    nuapCode: 'N1',
    contractType: 'PRIVADO',
    generatorIds: ['gen-1'],
    items: [
      { wasteTypeId: 'aceite', treatmentId: 'T01', disposalSiteId: 'celda-04' },
    ],
    ...overrides,
  } as unknown as CreateWasteRequest;
}

describe('WasteOrderRulesService.resolveDisposalSiteId', () => {
  it('derives celda-04 for Aceite + T01', async () => {
    const { rules, findUnique } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T01', null),
    ).resolves.toBe('celda-04');
    expect(findUnique).toHaveBeenCalledWith({
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: 'T01',
          wasteTypeId: 'aceite',
        },
      },
      select: { disposalSiteId: true },
    });
  });

  it('derives celda-02 for Aceite + T02', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T02', null),
    ).resolves.toBe('celda-02');
  });

  it('returns null and does not query without a treatment', async () => {
    const { rules, findUnique } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', null, undefined),
    ).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects with 400 when the client sends a different cell than the derived one', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T01', 'celda-02'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      rules.resolveDisposalSiteId('aceite', 'T01', 'celda-02'),
    ).rejects.toThrow(MISMATCH_MESSAGE);
  });

  it('rejects with 400 when the client sends a cell but there is no treatment', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', null, 'celda-04'),
    ).rejects.toThrow(MISMATCH_MESSAGE);
  });

  it('accepts a client cell equal to the derived one', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T01', 'celda-04'),
    ).resolves.toBe('celda-04');
  });

  it.each([null, undefined])(
    'returns the derived cell when the client sends %s',
    async (clientValue) => {
      const { rules } = build();

      await expect(
        rules.resolveDisposalSiteId('aceite', 'T02', clientValue),
      ).resolves.toBe('celda-02');
    },
  );

  it('returns null for a pair without a cell when the client sends null', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T03', null),
    ).resolves.toBeNull();
  });

  it('returns null when the treatment is not linked to the waste type', async () => {
    const { rules } = build();

    await expect(
      rules.resolveDisposalSiteId('aceite', 'T99', null),
    ).resolves.toBeNull();
  });
});

describe('WasteOrderRulesService.resolveLine', () => {
  it('validates the treatment against the waste type and derives the cell', async () => {
    const { rules, treatmentsService } = build();

    await expect(
      rules.resolveLine('org-1', { wasteTypeId: 'aceite', treatmentId: 'T02' }),
    ).resolves.toEqual({ treatmentId: 'T02', disposalSiteId: 'celda-02' });
    expect(treatmentsService.findByWasteType).toHaveBeenCalledWith(
      'org-1',
      'aceite',
    );
  });

  it('rejects a treatment that does not apply to the waste type', async () => {
    const { rules } = build();

    await expect(
      rules.resolveLine('org-1', { wasteTypeId: 'aceite', treatmentId: 'T99' }),
    ).rejects.toThrow(
      'El tratamiento seleccionado no aplica al tipo de residuo.',
    );
  });

  it('returns no treatment and no cell for a line without treatment', async () => {
    const { rules } = build();

    await expect(
      rules.resolveLine('org-1', { wasteTypeId: 'aceite' }),
    ).resolves.toEqual({ treatmentId: null, disposalSiteId: null });
  });
});

describe('WasteOrderRulesService with Residuos on', () => {
  it('requires the resource type and drops the delivery address', async () => {
    const { rules } = build(true);

    await expect(
      rules.scopeRequest('org-1', request({ contractType: null } as never)),
    ).rejects.toThrow('contractType: Selecciona el tipo de recurso');
    const scoped = await rules.scopeRequest('org-1', request());
    expect(scoped.dropoffAddress).toBeNull();
    expect(scoped.contractType).toBe('PRIVADO');
    expect(scoped.items[0].treatmentId).toBe('T01');
  });

  it('creates the client own generator when none is sent', async () => {
    const { rules, clientGenerators } = build(true);

    await expect(
      rules.resolveGenerators('org-1', 'client-1', []),
    ).resolves.toEqual(['gen-own']);
    await expect(
      rules.resolveGenerators('org-1', 'client-1', ['g1', 'g1']),
    ).resolves.toEqual(['g1']);
    expect(clientGenerators.assertAllowed).toHaveBeenCalledWith(
      'org-1',
      'client-1',
      ['g1'],
    );
  });

  it('requires a treatment to price a line and filters tariffs by it', async () => {
    const { rules } = build(true);

    await expect(
      rules.tariffFilter('org-1', { wasteTypeId: 'aceite' }),
    ).rejects.toThrow(
      'Seleccione un tratamiento para aplicar la tarifa de residuo.',
    );
    await expect(
      rules.tariffFilter('org-1', {
        wasteTypeId: 'aceite',
        treatmentId: 'T01',
      }),
    ).resolves.toEqual({ wasteTypeId: 'aceite', tratamientoId: 'T01' });
  });

  it('lists the treatments of the waste type', async () => {
    const { rules, treatments } = build(true);

    await expect(rules.lineCatalog('org-1', 'aceite')).resolves.toBe(
      treatments,
    );
  });

  it('takes the tariff treatment and its cell when the line had none', async () => {
    const { rules } = build(true);

    await expect(
      rules.completeFromTariff({ wasteTypeId: 'aceite' }, 'T01'),
    ).resolves.toEqual({ treatmentId: 'T01', disposalSiteId: 'celda-04' });
    await expect(
      rules.completeFromTariff(
        {
          wasteTypeId: 'aceite',
          treatmentId: 'T02',
          disposalSiteId: 'celda-02',
        },
        'T01',
      ),
    ).resolves.toEqual({ treatmentId: 'T02', disposalSiteId: 'celda-02' });
  });
});

describe('WasteOrderRulesService with Residuos off', () => {
  it('asks for the delivery address and clears the waste fields', async () => {
    const { rules } = build(false);

    await expect(
      rules.scopeRequest('org-off', request({ dropoffCity: null } as never)),
    ).rejects.toThrow(
      'Indica la dirección, el departamento y la ciudad de entrega.',
    );
    const scoped = await rules.scopeRequest('org-off', request());
    expect(scoped).toMatchObject({
      dropoffAddress: 'Calle 1',
      isPublicUtility: false,
      nuapCode: null,
      contractType: null,
      generatorIds: [],
    });
    expect(scoped.items[0]).toMatchObject({
      treatmentId: null,
      disposalSiteId: null,
    });
  });

  it('has no generators, no treatments and filters tariffs only by item', async () => {
    const { rules, clientGenerators, treatmentsService } = build(false);

    await expect(
      rules.resolveGenerators('org-off', 'client-1', ['g1']),
    ).resolves.toEqual([]);
    await expect(rules.lineCatalog('org-off', 'aceite')).resolves.toEqual([]);
    await expect(
      rules.tariffFilter('org-off', { wasteTypeId: 'aceite' }),
    ).resolves.toEqual({ wasteTypeId: 'aceite' });
    expect(clientGenerators.ensureClientGenerator).not.toHaveBeenCalled();
    expect(treatmentsService.findByWasteType).not.toHaveBeenCalled();
  });
});

describe('NEUTRAL_ORDER_LINE_RULES', () => {
  it('behaves like Residuos off when the waste module is not loaded', async () => {
    await expect(
      NEUTRAL_ORDER_LINE_RULES.scopeRequest(
        'org-1',
        request({ dropoffAddress: null } as never),
      ),
    ).rejects.toThrow(
      'Indica la dirección, el departamento y la ciudad de entrega.',
    );
    const scoped = await NEUTRAL_ORDER_LINE_RULES.scopeRequest(
      'org-1',
      request({ requiresTransport: false } as never),
    );
    expect(scoped).toMatchObject({
      dropoffAddress: null,
      contractType: null,
      generatorIds: [],
    });
    await expect(
      NEUTRAL_ORDER_LINE_RULES.resolveGenerators('org-1', 'client-1', ['g1']),
    ).resolves.toEqual([]);
    await expect(
      NEUTRAL_ORDER_LINE_RULES.resolveLine('org-1', {
        wasteTypeId: 'aceite',
        treatmentId: 'T01',
      }),
    ).resolves.toEqual({ treatmentId: null, disposalSiteId: null });
    await expect(
      NEUTRAL_ORDER_LINE_RULES.tariffFilter('org-1', { wasteTypeId: 'aceite' }),
    ).resolves.toEqual({ wasteTypeId: 'aceite' });
    await expect(
      NEUTRAL_ORDER_LINE_RULES.lineCatalog('org-1', 'aceite'),
    ).resolves.toEqual([]);
  });
});
