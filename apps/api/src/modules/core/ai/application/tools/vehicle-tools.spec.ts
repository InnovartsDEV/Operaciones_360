import type { AiToolContext } from '../../domain/models/chat.types';
import { VehicleTools } from './vehicle-tools';
import type { PermissionGate } from './permission-gate';
import type { VehiclesService } from '../../../../route-scheduling/vehicles/application/vehicles.service';

jest.mock('./permission-gate', () => ({ PermissionGate: class {} }));

describe('VehicleTools detalle_vehiculo', () => {
  const vehicles = [
    {
      id: 'v1',
      plate: 'ABC-123',
      name: 'Camion',
      vehicleTypeId: null,
      isActive: true,
    },
    {
      id: 'v2',
      plate: 'XYZ789',
      name: 'Furgon',
      vehicleTypeId: null,
      isActive: true,
    },
  ];
  const ctx = { organizationId: 'org-1' } as AiToolContext;

  const buildTool = () => {
    const vehiclesService = {
      findAll: jest.fn().mockResolvedValue(vehicles),
    } as unknown as VehiclesService;
    const tools = new VehicleTools(
      vehiclesService,
      {} as PermissionGate,
      {} as never,
      {} as never,
      {} as never,
    );
    const tool = tools.all().find((t) => t.name === 'detalle_vehiculo');
    if (!tool) throw new Error('detalle_vehiculo not registered');
    return tool;
  };

  it.each(['abc 123', 'ABC-123', 'abc123'])(
    'finds the same vehicle for plate %s',
    async (placa) => {
      const result = (await buildTool().execute({ placa }, ctx)) as {
        id: string;
      } | null;
      expect(result?.id).toBe('v1');
    },
  );

  it('returns null when the plate does not match', async () => {
    expect(await buildTool().execute({ placa: 'ZZZ000' }, ctx)).toBeNull();
  });
});
