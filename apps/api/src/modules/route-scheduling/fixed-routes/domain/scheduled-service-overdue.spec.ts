import {
  isScheduledServiceOverdue,
  type OverdueCandidate,
} from '@repo/shared';

const base: OverdueCandidate = {
  status: 'PROGRAMADO',
  serviceDate: '2026-10-10',
  pickupTime: '08:00',
  durationMinutes: 60,
};

const at = (iso: string) => new Date(iso);

describe('isScheduledServiceOverdue', () => {
  it('is not overdue before the window ends', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-10T13:59:00Z'))).toBe(
      false,
    );
  });

  it('is not overdue exactly at the window end', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-10T14:00:00Z'))).toBe(
      false,
    );
  });

  it('is overdue after the window ends in Bogota time', () => {
    expect(isScheduledServiceOverdue(base, at('2026-10-10T14:01:00Z'))).toBe(
      true,
    );
  });

  it('treats a missing duration as zero', () => {
    const service = { ...base, durationMinutes: null };
    expect(isScheduledServiceOverdue(service, at('2026-10-10T13:01:00Z'))).toBe(
      true,
    );
  });

  it('waits for the end of the Bogota day when there is no pickup time', () => {
    const service = { ...base, pickupTime: null, durationMinutes: null };
    expect(isScheduledServiceOverdue(service, at('2026-10-11T04:59:00Z'))).toBe(
      false,
    );
    expect(isScheduledServiceOverdue(service, at('2026-10-11T05:01:00Z'))).toBe(
      true,
    );
  });

  it('accepts an ISO datetime as service date', () => {
    const service = { ...base, serviceDate: '2026-10-10T00:00:00.000Z' };
    expect(isScheduledServiceOverdue(service, at('2026-10-10T14:01:00Z'))).toBe(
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
    'is overdue when status is %s and the window passed',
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
