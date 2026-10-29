import { isScheduledServiceOverdue, type OverdueCandidate } from '@repo/shared';

const base: OverdueCandidate = {
  status: 'PROGRAMADO',
  serviceDate: '2026-10-10',
};

const at = (iso: string) => new Date(iso);

describe('isScheduledServiceOverdue', () => {
  it('is not overdue during the service day even after the pickup time', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-10T22:00:00Z'))).toBe(
      false,
    );
  });

  it('is not overdue exactly at the end of the Bogota day', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-11T05:00:00Z'))).toBe(
      false,
    );
  });

  it('is overdue once the Bogota day ends', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-11T05:01:00Z'))).toBe(
      true,
    );
  });

  it('accepts an ISO datetime as service date', () => {
    const service = { ...base, serviceDate: '2026-10-10T00:00:00.000Z' };
    expect(isScheduledServiceOverdue(service, at('2026-10-11T05:01:00Z'))).toBe(
      true,
    );
  });

  it.each(['PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO'] as const)(
    'is never overdue when status is %s',
    (status) => {
      expect(
        isScheduledServiceOverdue(
          { ...base, status },
          at('2026-10-20T00:00:00Z'),
        ),
      ).toBe(false);
    },
  );

  it.each(['PROGRAMADO', 'CONFIRMADO', 'EN_RUTA', 'RECOLECTANDO'] as const)(
    'is overdue when status is %s and the day passed',
    (status) => {
      expect(
        isScheduledServiceOverdue(
          { ...base, status },
          at('2026-10-20T00:00:00Z'),
        ),
      ).toBe(true);
    },
  );
});
