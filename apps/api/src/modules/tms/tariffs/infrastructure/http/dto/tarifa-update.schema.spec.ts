import {
  createTarifaResiduoSchema,
  createTarifaVehiculoSchema,
  updateTarifaResiduoSchema,
  updateTarifaVehiculoSchema,
} from '@repo/shared';

describe('tariff update schemas', () => {
  it('keeps only the fields sent when editing a waste tariff', () => {
    expect(updateTarifaResiduoSchema.parse({ value: 10 })).toEqual({
      value: 10,
    });
  });

  it('keeps only the fields sent when editing a vehicle tariff', () => {
    expect(updateTarifaVehiculoSchema.parse({ name: 'Volqueta' })).toEqual({
      name: 'Volqueta',
    });
  });

  it('still validates the fields that are sent', () => {
    expect(updateTarifaResiduoSchema.safeParse({ value: -1 }).success).toBe(
      false,
    );
    expect(
      updateTarifaVehiculoSchema.safeParse({ annualIncreasePercent: 101 })
        .success,
    ).toBe(false);
    expect(
      updateTarifaVehiculoSchema.safeParse({ status: 'OTRO' }).success,
    ).toBe(false);
  });

  it('keeps the create defaults', () => {
    const created = createTarifaVehiculoSchema.parse({
      name: 'Volqueta',
      value: 100,
      vehicleTypeId: 'vt-1',
    });
    expect(created.annualIncreasePercent).toBe(0);
    expect(created.status).toBe('ACTIVA');
    const waste = createTarifaResiduoSchema.parse({
      name: 'Residuo',
      value: 100,
      wasteTypeId: 'wt-1',
      tratamientoId: 'tr-1',
      measurementUnitId: 'mu-1',
    });
    expect(waste.annualIncreasePercent).toBe(0);
    expect(waste.status).toBe('ACTIVA');
  });
});
