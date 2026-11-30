import { Prisma } from '@prisma/client';
import {
  diffEntities,
  flattenWasteProfile,
  normalize,
  redact,
} from './audit-diff';

describe('audit diff', () => {
  it('reports only the fields that actually changed', () => {
    const before = { id: 'a1', name: 'Área Norte', active: true, code: 'AN' };
    const after = { id: 'a1', name: 'Área Sur', active: true, code: 'AN' };

    expect(diffEntities(before, after)).toEqual({
      name: { from: 'Área Norte', to: 'Área Sur' },
    });
  });

  it('ignores technical fields', () => {
    const before = { id: 'a1', updatedAt: new Date('2026-01-01'), name: 'X' };
    const after = { id: 'a2', updatedAt: new Date('2026-02-02'), name: 'X' };

    expect(diffEntities(before, after)).toEqual({});
  });

  it('does not flag a Decimal and its numeric mapping as a change', () => {
    const before = { value: new Prisma.Decimal('1500.00') };
    const after = { value: 1500 };

    expect(diffEntities(before, after)).toEqual({});
  });

  it('compares dates by value, not by identity', () => {
    const before = { pickupDate: new Date('2026-03-01T00:00:00.000Z') };
    const after = { pickupDate: '2026-03-01T00:00:00.000Z' };

    expect(diffEntities(before, after)).toEqual({});
  });

  it('never exposes secrets in the diff', () => {
    const before = { password: 'old-hash' };
    const after = { password: 'new-hash' };

    expect(diffEntities(before, after)).toEqual({
      password: { from: '[redacted]', to: '[redacted]' },
    });
  });

  it('skips keys the response adds but the row does not have', () => {
    const before = { name: 'X' };
    const after = { name: 'X', items: [{ id: 'i1' }] };

    expect(diffEntities(before, after)).toEqual({});
  });

  it('redacts secrets nested in a request body', () => {
    expect(
      redact({ user: { newPassword: 'hunter2', email: 'a@b.co' } }),
    ).toEqual({
      user: { newPassword: '[redacted]', email: 'a@b.co' },
    });
  });

  it('normalizes dates and decimals for storage', () => {
    expect(normalize(new Date('2026-05-04T10:00:00.000Z'))).toBe(
      '2026-05-04T10:00:00.000Z',
    );
    expect(normalize(new Prisma.Decimal('12.5'))).toBe(12.5);
    expect(normalize(undefined)).toBeNull();
  });

  it('adds the waste profile fields to the row so their changes are audited', () => {
    const row = {
      id: 'o1',
      folio: 'PAB-1',
      createdAt: 'x',
      wasteProfile: {
        orderId: 'o1',
        contractType: 'PUBLIC',
        isPublicUtility: true,
        createdAt: 'y',
      },
    };

    expect(flattenWasteProfile(row)).toEqual({
      id: 'o1',
      folio: 'PAB-1',
      createdAt: 'x',
      contractType: 'PUBLIC',
      isPublicUtility: true,
    });
  });

  it('drops a missing waste profile', () => {
    expect(flattenWasteProfile({ id: 'c1', wasteProfile: null })).toEqual({
      id: 'c1',
    });
  });
});
