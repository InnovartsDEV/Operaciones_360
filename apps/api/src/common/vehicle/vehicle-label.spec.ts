import { vehicleLabel } from '@repo/shared';

describe('vehicleLabel', () => {
  it('uses the plate when there is one', () => {
    expect(vehicleLabel({ plate: 'ABC123', internalCode: 'EQ-01' })).toBe(
      'ABC123',
    );
  });

  it('falls back to the internal code for equipment without plate', () => {
    expect(vehicleLabel({ plate: null, internalCode: 'EQ-01' })).toBe('EQ-01');
  });

  it('returns an empty label when neither is known', () => {
    expect(vehicleLabel({ plate: null })).toBe('');
  });
});
