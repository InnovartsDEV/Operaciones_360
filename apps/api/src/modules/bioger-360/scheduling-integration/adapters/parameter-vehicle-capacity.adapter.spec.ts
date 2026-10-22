import { ParameterVehicleCapacityAdapter } from './parameter-vehicle-capacity.adapter';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    organizationId: 'org-1',
    plate: 'ABC123',
    name: null,
    vehicleTypeId: null,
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

function makeAdapter(findUnique: jest.Mock) {
  const prisma = {
    parameter: { findUnique },
  } as unknown as PrismaService;
  return new ParameterVehicleCapacityAdapter(prisma);
}

describe('ParameterVehicleCapacityAdapter', () => {
  it('returns null without querying when the vehicle has no vehicleTypeId', async () => {
    const findUnique = jest.fn();
    const adapter = makeAdapter(findUnique);

    const result = await adapter.getMaxCapacity(makeVehicle());

    expect(result).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('returns the numeric capacidad_maxima attribute with no unit', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValue({ attributes: { capacidad_maxima: 899 } });
    const adapter = makeAdapter(findUnique);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ vehicleTypeId: 'param-1' }),
    );

    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'param-1' } });
    expect(result).toEqual({ value: 899, unit: null, unitId: null });
  });

  it('resolves the unit name when capacidadMaximaUnidadId is set', async () => {
    const findUnique = jest
      .fn()
      .mockImplementation(({ where }: { where: { id: string } }) => {
        if (where.id === 'param-1') {
          return Promise.resolve({
            attributes: {
              capacidad_maxima: 899,
              capacidadMaximaUnidadId: 'unit-1',
            },
          });
        }
        if (where.id === 'unit-1') {
          return Promise.resolve({ name: 'Toneladas' });
        }
        return Promise.resolve(null);
      });
    const adapter = makeAdapter(findUnique);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ vehicleTypeId: 'param-1' }),
    );

    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'unit-1' } });
    expect(result).toEqual({
      value: 899,
      unit: 'Toneladas',
      unitId: 'unit-1',
    });
  });

  it('returns null when capacidad_maxima is missing or not a number', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValue({ attributes: { capacidad_maxima: 'unlimited' } });
    const adapter = makeAdapter(findUnique);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ vehicleTypeId: 'param-1' }),
    );

    expect(result).toBeNull();
  });

  it('returns null when the parameter does not exist', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const adapter = makeAdapter(findUnique);

    const result = await adapter.getMaxCapacity(
      makeVehicle({ vehicleTypeId: 'param-missing' }),
    );

    expect(result).toBeNull();
  });
});
