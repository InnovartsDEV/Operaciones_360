import {
  buildWeighingEntryDrafts,
  computeTripNetWeight,
  exitWeightError,
  formatWeightInput,
  isExitBeforeEntry,
  missingEntryDraftField,
  parseWeightInput,
  registerEntrySchema,
  weightInputError,
  type WeighingTripService,
} from '@repo/shared';

const SERVICE_ID = '0195f3c2-0000-7000-8000-000000000001';
const OTHER_SERVICE_ID = '0195f3c2-0000-7000-8000-000000000002';
const SCALE_ID = '0195f3c2-0000-7000-8000-0000000000aa';

function service(
  overrides: Partial<WeighingTripService> = {},
): WeighingTripService {
  return {
    id: SERVICE_ID,
    serviceNumber: 'SRV-1',
    label: null,
    status: 'PENDIENTE_INGRESO',
    pickupTime: '08:00',
    completedAt: null,
    driverId: null,
    driverName: 'Pedro',
    clientId: 'client-1',
    clientName: 'Acme SAS',
    clientDocumentNumber: '900123456',
    manifestNumber: null,
    discharges: [],
    allowedWasteTypes: null,
    declaredKgSuggestions: [],
    ...overrides,
  };
}

function discharge(
  wasteTypeId: string,
  treatments: { id: string; name: string }[] = [],
  hazardous = false,
) {
  return {
    wasteTypeId,
    wasteTypeName: wasteTypeId,
    hazardous,
    quantity: 10,
    measurementUnitId: null,
    measurementUnitName: null,
    suggestedTreatments: treatments.map((treatment) => ({
      ...treatment,
      disposalSite: null,
    })),
  };
}

describe('parseWeightInput', () => {
  it('parses comma decimals rounding to two decimals', () => {
    expect(parseWeightInput('1234,56')).toBe(1234.56);
    expect(parseWeightInput('850,567')).toBe(850.57);
    expect(parseWeightInput(' 850,5 ')).toBe(850.5);
    expect(parseWeightInput('12000')).toBe(12000);
  });

  it('parses grouped thousands with dot separators', () => {
    expect(parseWeightInput('23.450')).toBe(23450);
    expect(parseWeightInput('1.234.567')).toBe(1234567);
    expect(parseWeightInput('1.234,5')).toBe(1234.5);
  });

  it('returns null for empty, negative or malformed values', () => {
    expect(parseWeightInput('')).toBeNull();
    expect(parseWeightInput('   ')).toBeNull();
    expect(parseWeightInput('-5')).toBeNull();
    expect(parseWeightInput('12kg')).toBeNull();
  });
});

describe('formatWeightInput', () => {
  it('groups thousands with dots while typing', () => {
    expect(formatWeightInput('23450')).toBe('23.450');
    expect(formatWeightInput('23.450')).toBe('23.450');
    expect(formatWeightInput('1234567')).toBe('1.234.567');
    expect(formatWeightInput('23450123')).toBe('23.450.123');
    expect(formatWeightInput('23.45')).toBe('2.345');
  });

  it('keeps at most two decimals behind a comma separator', () => {
    expect(formatWeightInput('23450,5')).toBe('23.450,5');
    expect(formatWeightInput('23450,56')).toBe('23.450,56');
    expect(formatWeightInput('23450,567')).toBe('23.450,56');
    expect(formatWeightInput('23450.')).toBe('23.450');
    expect(formatWeightInput('12.000')).toBe('12.000');
  });

  it('is idempotent and strips non numeric characters', () => {
    expect(formatWeightInput(formatWeightInput('23450,56'))).toBe('23.450,56');
    expect(formatWeightInput('12kg')).toBe('12');
    expect(formatWeightInput('')).toBe('');
  });
});

describe('weightInputError', () => {
  it('requires a positive weight within the scale capacity', () => {
    expect(weightInputError(null)).toBe('Ingresa el peso en kilogramos.');
    expect(weightInputError(0)).toBe('El peso debe ser mayor a cero.');
    expect(weightInputError(60000, 50000)).toContain('capacidad máxima');
    expect(weightInputError(50000, 50000)).toBeNull();
    expect(weightInputError(1200)).toBeNull();
  });
});

describe('isExitBeforeEntry', () => {
  it('detects an exit earlier than the entry', () => {
    expect(
      isExitBeforeEntry('2026-09-28T14:00:00.000Z', '2026-09-28T13:00:00.000Z'),
    ).toBe(true);
    expect(
      isExitBeforeEntry('2026-09-28T14:00:00.000Z', '2026-09-28T14:00:00.000Z'),
    ).toBe(false);
    expect(isExitBeforeEntry(null, '2026-09-28T13:00:00.000Z')).toBe(false);
  });
});

describe('exit weight and net weight', () => {
  it('computes the net weight with two decimals', () => {
    expect(computeTripNetWeight(15000.55, 8000.2)).toBe(7000.35);
    expect(computeTripNetWeight(8000, 8000)).toBe(0);
  });

  it('rejects an empty weight greater than the full weight', () => {
    expect(exitWeightError(8000, 9000)).toBe(
      'El peso vacío no puede ser mayor al peso lleno.',
    );
    expect(exitWeightError(8000, 8000)).toBeNull();
    expect(exitWeightError(8000, 7000)).toBeNull();
  });

  it('keeps the base weight validations for the exit weight', () => {
    expect(exitWeightError(8000, null)).toBe('Ingresa el peso en kilogramos.');
    expect(exitWeightError(8000, 7000, 5000)).toContain('capacidad máxima');
  });
});

describe('buildWeighingEntryDrafts', () => {
  it('creates one locked draft per declared waste type, prefilled with the client', () => {
    const drafts = buildWeighingEntryDrafts([
      service({
        discharges: [
          discharge('waste-a', [{ id: 'treat-1', name: 'Incineración' }]),
          discharge('waste-a'),
          discharge('waste-b', [
            { id: 'treat-2', name: 'Celda' },
            { id: 'treat-3', name: 'Compostaje' },
          ]),
        ],
      }),
    ]);

    expect(drafts).toEqual([
      {
        scheduledServiceId: SERVICE_ID,
        wasteTypeId: 'waste-a',
        wasteTypeLocked: true,
        generatorName: 'Acme SAS',
        generatorDocument: '900123456',
        originId: '',
        treatmentId: 'treat-1',
        manifestNumber: '',
        hazardous: false,
        declaredKg: '',
      },
      {
        scheduledServiceId: SERVICE_ID,
        wasteTypeId: 'waste-b',
        wasteTypeLocked: true,
        generatorName: 'Acme SAS',
        generatorDocument: '900123456',
        originId: '',
        treatmentId: '',
        manifestNumber: '',
        hazardous: false,
        declaredKg: '',
      },
    ]);
  });

  it('prefills the manifest of the driver and carries the hazard flag', () => {
    const drafts = buildWeighingEntryDrafts([
      service({
        manifestNumber: 'MAN-1',
        discharges: [discharge('waste-a', [], true)],
      }),
    ]);

    expect(drafts[0]).toMatchObject({
      manifestNumber: 'MAN-1',
      hazardous: true,
    });
  });

  it('creates a free draft for a service without declared discharges', () => {
    const drafts = buildWeighingEntryDrafts([
      service({
        id: OTHER_SERVICE_ID,
        clientId: null,
        clientName: null,
        clientDocumentNumber: null,
      }),
    ]);

    expect(drafts).toEqual([
      {
        scheduledServiceId: OTHER_SERVICE_ID,
        wasteTypeId: '',
        wasteTypeLocked: false,
        generatorName: '',
        generatorDocument: '',
        originId: '',
        treatmentId: '',
        manifestNumber: '',
        hazardous: false,
        declaredKg: '',
      },
    ]);
    expect(missingEntryDraftField(drafts[0])).toBe('wasteTypeId');
  });
});

describe('missingEntryDraftField', () => {
  const complete = {
    scheduledServiceId: SERVICE_ID,
    wasteTypeId: 'waste-a',
    wasteTypeLocked: true,
    generatorName: 'Acme SAS',
    generatorDocument: '',
    originId: 'origin-1',
    treatmentId: 'treat-1',
    manifestNumber: '',
    hazardous: false,
    declaredKg: '',
  };

  it('requires the manifest only for hazardous wastes', () => {
    expect(
      missingEntryDraftField({
        ...complete,
        hazardous: true,
        manifestNumber: ' ',
      }),
    ).toBe('manifestNumber');
    expect(
      missingEntryDraftField({
        ...complete,
        hazardous: true,
        manifestNumber: 'M-1',
      }),
    ).toBeNull();
    expect(missingEntryDraftField(complete)).toBeNull();
  });

  it('reports the first missing field in form order', () => {
    expect(missingEntryDraftField(complete)).toBeNull();
    expect(missingEntryDraftField({ ...complete, generatorName: '  ' })).toBe(
      'generatorName',
    );
    expect(missingEntryDraftField({ ...complete, originId: '' })).toBe(
      'originId',
    );
    expect(missingEntryDraftField({ ...complete, treatmentId: '' })).toBe(
      'treatmentId',
    );
  });

  it('produces payload entries accepted by registerEntrySchema', () => {
    const parsed = registerEntrySchema.safeParse({
      scaleId: SCALE_ID,
      weight: parseWeightInput('15000,5'),
      observations: null,
      entries: [
        {
          scheduledServiceId: complete.scheduledServiceId,
          wasteTypeId: complete.wasteTypeId,
          generatorName: complete.generatorName,
          generatorDocument: null,
          originId: complete.originId,
          treatmentId: complete.treatmentId,
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });
});
