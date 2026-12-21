import {
  bogotaCalendarDate,
  computeVehicleDocumentStatus,
  parseStoredVehicleDocuments,
  toVehicleDocumentViews,
  type StoredVehicleDocument,
} from './vehicle-documents';

const TODAY = new Date(Date.UTC(2026, 8, 26));

const CATALOG = [
  { code: 'SOAT', label: 'SOAT', required: true, requiresExpiry: true },
  {
    code: 'TECNOMECANICA',
    label: 'Revisión técnico-mecánica',
    required: true,
    requiresExpiry: true,
  },
  {
    code: 'POLIZA_AMBIENTAL',
    label: 'Póliza ambiental',
    required: true,
    requiresExpiry: true,
  },
];

function stored(expiresAt: string): StoredVehicleDocument {
  return {
    storagePath: 'file.pdf',
    fileName: 'soat.pdf',
    mimeType: 'application/pdf',
    expiresAt,
    uploadedAt: '2026-09-01T10:00:00.000Z',
    uploadedBy: 'DRIVER',
    uploadedByUserId: 'u-1',
  };
}

describe('computeVehicleDocumentStatus', () => {
  it('is VIGENTE with more than 30 days left', () => {
    expect(computeVehicleDocumentStatus('2026-10-27', true, TODAY)).toEqual({
      status: 'VIGENTE',
      daysRemaining: 31,
    });
  });

  it('is POR_VENCER with exactly 30 days left', () => {
    expect(computeVehicleDocumentStatus('2026-10-26', true, TODAY)).toEqual({
      status: 'POR_VENCER',
      daysRemaining: 30,
    });
  });

  it('is POR_VENCER on the expiry day', () => {
    expect(computeVehicleDocumentStatus('2026-09-26', true, TODAY)).toEqual({
      status: 'POR_VENCER',
      daysRemaining: 0,
    });
  });

  it('is VENCIDO the day after expiry with negative days', () => {
    expect(computeVehicleDocumentStatus('2026-09-25', true, TODAY)).toEqual({
      status: 'VENCIDO',
      daysRemaining: -1,
    });
  });

  it('is SIN_DOCUMENTO without file or expiry', () => {
    expect(computeVehicleDocumentStatus(null, true, TODAY)).toEqual({
      status: 'SIN_DOCUMENTO',
      daysRemaining: null,
    });
    expect(computeVehicleDocumentStatus('2026-12-01', false, TODAY)).toEqual({
      status: 'SIN_DOCUMENTO',
      daysRemaining: null,
    });
  });

  it('counts days across a year boundary', () => {
    expect(
      computeVehicleDocumentStatus(
        '2027-01-01',
        true,
        new Date(Date.UTC(2026, 11, 31)),
      ),
    ).toEqual({ status: 'POR_VENCER', daysRemaining: 1 });
  });
});

describe('bogotaCalendarDate', () => {
  it('uses the Bogotá calendar date, not the UTC one', () => {
    expect(
      bogotaCalendarDate(new Date('2026-09-27T03:00:00.000Z')).toISOString(),
    ).toBe('2026-09-26T00:00:00.000Z');
  });
});

describe('toVehicleDocumentViews', () => {
  it('returns one view per active catalog document, missing ones as SIN_DOCUMENTO', () => {
    const views = toVehicleDocumentViews(
      { SOAT: stored('2026-10-10') },
      TODAY,
      CATALOG,
    );
    expect(views.map((v) => v.type)).toEqual([
      'SOAT',
      'TECNOMECANICA',
      'POLIZA_AMBIENTAL',
    ]);
    expect(views[0]).toEqual({
      type: 'SOAT',
      label: 'SOAT',
      required: true,
      requiresExpiry: true,
      status: 'POR_VENCER',
      hasFile: true,
      fileName: 'soat.pdf',
      mimeType: 'application/pdf',
      expiresAt: '2026-10-10',
      daysRemaining: 14,
      uploadedAt: '2026-09-01T10:00:00.000Z',
      uploadedBy: 'DRIVER',
    });
    expect(views[1]).toEqual({
      type: 'TECNOMECANICA',
      label: 'Revisión técnico-mecánica',
      required: true,
      requiresExpiry: true,
      status: 'SIN_DOCUMENTO',
      hasFile: false,
      fileName: null,
      mimeType: null,
      expiresAt: null,
      daysRemaining: null,
      uploadedAt: null,
      uploadedBy: null,
    });
    expect(views[2].label).toBe('Póliza ambiental');
  });

  it('supports optional documents without expiry', () => {
    const views = toVehicleDocumentViews(
      {
        OTRO: {
          ...stored('2026-10-10'),
          expiresAt: null,
        },
      },
      TODAY,
      [
        {
          code: 'OTRO',
          label: 'Otro documento',
          required: false,
          requiresExpiry: false,
        },
      ],
    );
    expect(views[0]).toMatchObject({
      type: 'OTRO',
      label: 'Otro documento',
      required: false,
      requiresExpiry: false,
      status: 'VIGENTE',
      hasFile: true,
      expiresAt: null,
      daysRemaining: null,
    });
  });
});

describe('parseStoredVehicleDocuments', () => {
  it('keeps valid documents of any catalog code and drops malformed entries', () => {
    expect(
      parseStoredVehicleDocuments({
        SOAT: stored('2026-10-10'),
        OTRO: stored('2026-10-10'),
        TECNOMECANICA: { storagePath: 'x.pdf', expiresAt: 'mañana' },
        POLIZA_AMBIENTAL: 'nope',
      }),
    ).toEqual({
      SOAT: stored('2026-10-10'),
      OTRO: stored('2026-10-10'),
    });
    expect(parseStoredVehicleDocuments(null)).toEqual({});
    expect(parseStoredVehicleDocuments([])).toEqual({});
  });
});
