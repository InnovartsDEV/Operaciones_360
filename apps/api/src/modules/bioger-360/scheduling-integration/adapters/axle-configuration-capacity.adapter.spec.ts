import { AxleConfigurationCapacityAdapter } from './axle-configuration-capacity.adapter';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    organizationId: 'org-1',
    clientId: null,
    plate: 'ABC123',
    internalCode: null,
    kind: 'VEHICLE',
    usageUnit: 'KILOMETERS',
    capacityKg: null,
    capacityM3: null,
    name: null,
    codigoRunt: null,
    vehicleTypeId: null,
    axleConfigurationId: null,
    axleConfiguration: null,
    isActive: true,
    requiresExitWeighing: true,
    tareWeight: null,
    documents: {},
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeAdapter(
  findAxle: jest.Mock,
  findUnit: jest.Mock = jest.fn(),
  modules: string[] = ['TMS_CORE', 'WEIGHING'],
) {
  invalidateOrganizationModules('org-1');
  const prisma = {
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue(modules.map((module) => ({ module }))),
    },
    axleConfiguration: { findFirst: findAxle },
    parameter: { findFirst: findUnit },
  } as unknown as PrismaService;
  return new AxleConfigurationCapacityAdapter(prisma);
}

describe('AxleConfigurationCapacityAdapter', () => {
  it('returns null without querying when the vehicle has no axle configuration', async () => {
    const findAxle = jest.fn();
    const adapter = makeAdapter(findAxle);

    const result = await adapter.getMaxCapacity(makeVehicle());

    expect(result).toBeNull();
    expect(findAxle).not.toHaveBeenCalled();
  });

  it('returns pesoMaximoKg in kg with the KG unit id', async () => {
    const findAxle = jest.fn().mockResolvedValue({ pesoMaximoKg: '32000.00' });
    const findUnit = jest.fn().mockResolvedValue({ id: 'unit-kg' });
    const adapter = makeAdapter(findAxle, findUnit);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ axleConfigurationId: 'axle-1' }),
    );

    expect(findAxle).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'axle-1', deletedAt: null },
      }),
    );
    expect(result).toEqual({ value: 32000, unit: 'kg', unitId: 'unit-kg' });
  });

  it.each([
    ['axle weight with the weighing module on', ['WEIGHING'], 32000],
    ['own capacity with the weighing module off', ['TMS_CORE'], 8000],
  ])('uses the %s', async (_name, modules, value) => {
    const adapter = makeAdapter(
      jest.fn().mockResolvedValue({ pesoMaximoKg: '32000.00' }),
      jest.fn().mockResolvedValue({ id: 'unit-kg' }),
      modules,
    );

    const result = await adapter.getMaxCapacity(
      makeVehicle({ axleConfigurationId: 'axle-1', capacityKg: 8000 }),
    );

    expect(result?.value).toBe(value);
  });

  it('uses the own capacity when there is no axle configuration', async () => {
    const adapter = makeAdapter(
      jest.fn(),
      jest.fn().mockResolvedValue({ id: 'unit-kg' }),
      ['TMS_CORE'],
    );

    expect(
      await adapter.getMaxCapacity(makeVehicle({ capacityKg: 8000 })),
    ).toEqual({ value: 8000, unit: 'kg', unitId: 'unit-kg' });
  });

  it('returns a null unitId when the org has no KG parameter', async () => {
    const findAxle = jest.fn().mockResolvedValue({ pesoMaximoKg: 1000 });
    const findUnit = jest.fn().mockResolvedValue(null);
    const adapter = makeAdapter(findAxle, findUnit);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ axleConfigurationId: 'axle-1' }),
    );

    expect(result).toEqual({ value: 1000, unit: 'kg', unitId: null });
  });

  it('returns null when the configuration is missing or has no peso maximo', async () => {
    const missing = makeAdapter(jest.fn().mockResolvedValue(null));
    const noWeight = makeAdapter(
      jest.fn().mockResolvedValue({ pesoMaximoKg: null }),
    );
    const vehicle = makeVehicle({ axleConfigurationId: 'axle-1' });

    expect(await missing.getMaxCapacity(vehicle)).toBeNull();
    expect(await noWeight.getMaxCapacity(vehicle)).toBeNull();
  });
});
