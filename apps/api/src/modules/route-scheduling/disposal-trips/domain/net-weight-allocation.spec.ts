import type { MeasurementUnitLike } from '@repo/shared';
import {
  MissingDeclaredKgError,
  allocateNetWeight,
  resolveDeclaredKg,
  suggestDeclaredKg,
} from './net-weight-allocation';

const KG = 'unit-kg';
const TON = 'unit-ton';
const BAG = 'unit-bolsa';

const units: ReadonlyMap<string, MeasurementUnitLike> = new Map([
  [KG, { id: KG, attributes: { factor_conversion: 1 } }],
  [TON, { id: TON, attributes: { factor_conversion: '1000' } }],
  [BAG, { id: BAG, attributes: {} }],
]);

function sumOf(allocation: Map<string, number>): number {
  return (
    Math.round([...allocation.values()].reduce((a, b) => a + b, 0) * 100) / 100
  );
}

describe('suggestDeclaredKg', () => {
  it('uses driver discharges converted to kg', () => {
    expect(
      suggestDeclaredKg({
        discharges: [
          { quantity: 1.5, measurementUnitId: TON },
          { quantity: 200, measurementUnitId: KG },
        ],
        serviceDeclared: { quantity: 9, measurementUnitId: KG },
        unitsById: units,
      }),
    ).toEqual({ kg: 1700, source: 'CONDUCTOR' });
  });

  it('labels discharges of client deliveries as CLIENTE', () => {
    expect(
      suggestDeclaredKg({
        discharges: [{ quantity: 800, measurementUnitId: KG }],
        dischargeSource: 'CLIENTE',
        serviceDeclared: null,
        unitsById: units,
      }),
    ).toEqual({ kg: 800, source: 'CLIENTE' });
  });

  it('falls back to the service declared quantity when there are no discharges', () => {
    expect(
      suggestDeclaredKg({
        discharges: [],
        serviceDeclared: { quantity: 2, measurementUnitId: TON },
        unitsById: units,
      }),
    ).toEqual({ kg: 2000, source: 'CLIENTE' });
  });

  it('falls back to the service declared quantity when a discharge is not convertible', () => {
    expect(
      suggestDeclaredKg({
        discharges: [
          { quantity: 3, measurementUnitId: BAG },
          { quantity: 100, measurementUnitId: KG },
        ],
        serviceDeclared: { quantity: 500, measurementUnitId: KG },
        unitsById: units,
      }),
    ).toEqual({ kg: 500, source: 'CLIENTE' });
  });

  it('returns null when nothing converts to kg', () => {
    expect(
      suggestDeclaredKg({
        discharges: [{ quantity: 20, measurementUnitId: BAG }],
        serviceDeclared: { quantity: 20, measurementUnitId: null },
        unitsById: units,
      }),
    ).toBeNull();
  });

  it('ignores zero quantities', () => {
    expect(
      suggestDeclaredKg({
        discharges: [{ quantity: 0, measurementUnitId: KG }],
        serviceDeclared: null,
        unitsById: units,
      }),
    ).toBeNull();
  });
});

describe('resolveDeclaredKg', () => {
  const base = {
    discharges: [{ quantity: 2000, measurementUnitId: KG }],
    serviceDeclared: null,
    unitsById: units,
  };

  it('keeps the suggestion when the operator does not change it', () => {
    expect(resolveDeclaredKg({ ...base, operatorKg: 2000 })).toEqual({
      kg: 2000,
      source: 'CONDUCTOR',
    });
    expect(resolveDeclaredKg({ ...base, operatorKg: null })).toEqual({
      kg: 2000,
      source: 'CONDUCTOR',
    });
  });

  it('uses the operator value as BASCULA when it differs', () => {
    expect(resolveDeclaredKg({ ...base, operatorKg: 2500 })).toEqual({
      kg: 2500,
      source: 'BASCULA',
    });
  });

  it('requires the operator value when nothing converts', () => {
    const input = {
      discharges: [{ quantity: 20, measurementUnitId: BAG }],
      serviceDeclared: null,
      unitsById: units,
    };
    expect(resolveDeclaredKg(input)).toBeNull();
    expect(resolveDeclaredKg({ ...input, operatorKg: 350.456 })).toEqual({
      kg: 350.46,
      source: 'BASCULA',
    });
  });

  it('ignores non-positive operator values', () => {
    expect(resolveDeclaredKg({ ...base, operatorKg: 0 })).toEqual({
      kg: 2000,
      source: 'CONDUCTOR',
    });
  });
});

describe('allocateNetWeight', () => {
  it('assigns the whole net to a single entry', () => {
    const allocation = allocateNetWeight(6800, [{ id: 'a', declaredKg: 7000 }]);
    expect(allocation.get('a')).toBe(6800);
  });

  it('splits a shared trip proportionally between requests', () => {
    const allocation = allocateNetWeight(4500, [
      { id: 'A', declaredKg: 2000 },
      { id: 'B', declaredKg: 3000 },
    ]);
    expect(allocation.get('A')).toBe(1800);
    expect(allocation.get('B')).toBe(2700);
  });

  it('gives fixed-route and additional-delivery entries their share', () => {
    const allocation = allocateNetWeight(1800, [
      { id: 'request', declaredKg: 1000 },
      { id: 'fixed-route', declaredKg: 1000 },
    ]);
    expect(allocation.get('request')).toBe(900);
    expect(allocation.get('fixed-route')).toBe(900);
  });

  it('sums exactly the net, putting the rounding remainder on the largest entry', () => {
    const allocation = allocateNetWeight(1000, [
      { id: 'a', declaredKg: 1000 },
      { id: 'b', declaredKg: 1000 },
      { id: 'c', declaredKg: 1000 },
    ]);
    expect([...allocation.values()].sort()).toEqual([333.33, 333.33, 333.34]);
    expect(sumOf(allocation)).toBe(1000);
  });

  it('keeps decimals of the net exact', () => {
    const allocation = allocateNetWeight(1234.57, [
      { id: 'a', declaredKg: 333 },
      { id: 'b', declaredKg: 777.7 },
      { id: 'c', declaredKg: 10 },
    ]);
    expect(sumOf(allocation)).toBe(1234.57);
    expect(allocation.get('b')).toBeGreaterThan(allocation.get('a') ?? 0);
  });

  it('assigns zero to every entry when the net is zero', () => {
    const allocation = allocateNetWeight(0, [
      { id: 'a', declaredKg: 100 },
      { id: 'b', declaredKg: 50 },
    ]);
    expect(allocation.get('a')).toBe(0);
    expect(allocation.get('b')).toBe(0);
  });

  it('returns an empty allocation without entries', () => {
    expect(allocateNetWeight(500, []).size).toBe(0);
  });

  it('rejects entries without declared kg', () => {
    expect(() =>
      allocateNetWeight(500, [
        { id: 'a', declaredKg: 100 },
        { id: 'b', declaredKg: 0 },
      ]),
    ).toThrow(MissingDeclaredKgError);
  });
});
