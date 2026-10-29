import { FixedRoutesService } from './fixed-routes.service';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { VehicleRepositoryPort } from '../../vehicles/domain/ports/vehicle.repository.port';
import type { DisposalSiteRepositoryPort } from '../../../parameters/disposal-sites/domain/ports/disposal-site.repository.port';
import type { DriverRepositoryPort } from '../../fleets/drivers/domain/ports/driver.repository.port';
import type { ZoneRepositoryPort } from '../../../parameters/zones/domain/ports/zone.repository.port';
import type { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';
import type { FixedRoute } from '../domain/entities/fixed-route.entity';

const baseFixedRoute: FixedRoute = {
  id: 'fr-1',
  organizationId: 'org-1',
  vehicleId: 'veh-1',
  driverId: 'drv-1',
  disposalSiteId: null,
  zoneId: null,
  name: 'Ruta norte',
  weekdays: ['Lun'],
  startDate: null,
  endDate: null,
  isActive: true,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  stops: [],
  crew: [],
};

function makeService(overrides: {
  findById?: jest.Mock;
  update?: jest.Mock;
  findAll?: jest.Mock;
  driverFindById?: jest.Mock;
  vehicleFindById?: jest.Mock;
  notify?: jest.Mock;
  clientDirectory?: { findClientIdsBySearch: jest.Mock };
}) {
  const fixedRouteRepository = {
    findById: overrides.findById ?? jest.fn().mockResolvedValue(baseFixedRoute),
    update: overrides.update ?? jest.fn().mockResolvedValue(baseFixedRoute),
    findAll: overrides.findAll ?? jest.fn().mockResolvedValue([]),
    replaceStops: jest.fn(),
    replaceCrew: jest.fn(),
  } as unknown as FixedRouteRepositoryPort;

  const vehicleRepository = {
    findById:
      overrides.vehicleFindById ??
      jest.fn().mockResolvedValue({
        id: 'veh-1',
        organizationId: 'org-1',
        plate: 'ABC-123',
      }),
  } as unknown as VehicleRepositoryPort;

  const disposalSiteRepository = {
    findById: jest.fn(),
  } as unknown as DisposalSiteRepositoryPort;

  const driverRepository = {
    findById:
      overrides.driverFindById ??
      jest.fn().mockResolvedValue({
        id: 'drv-1',
        organizationId: 'org-1',
        name: 'Juan',
        email: 'juan@example.com',
      }),
  } as unknown as DriverRepositoryPort;

  const assignmentNotifications = {
    notify:
      overrides.notify ??
      jest.fn().mockResolvedValue({
        notified: 0,
        failed: 0,
        skipped: [],
        recipients: [],
      }),
  } as unknown as AssignmentNotificationsService;

  return new FixedRoutesService(
    fixedRouteRepository,
    vehicleRepository,
    disposalSiteRepository,
    driverRepository,
    { findById: jest.fn() } as unknown as ZoneRepositoryPort,
    assignmentNotifications,
    undefined,
    undefined,
    undefined,
    overrides.clientDirectory as unknown as ClientDirectoryPort | undefined,
  );
}

describe('FixedRoutesService.findAll', () => {
  it('resolves the matching clients and forwards the search to the repository', async () => {
    const findAll = jest.fn().mockResolvedValue([]);
    const findClientIdsBySearch = jest.fn().mockResolvedValue(['cli-1']);
    const service = makeService({
      findAll,
      clientDirectory: { findClientIdsBySearch },
    });

    await service.findAll('org-1', { search: ' acme ' });

    expect(findClientIdsBySearch).toHaveBeenCalledWith('org-1', 'acme');
    expect(findAll).toHaveBeenCalledWith('org-1', {
      search: 'acme',
      clientIds: ['cli-1'],
    });
  });

  it('does not query the client directory when there is no search', async () => {
    const findAll = jest.fn().mockResolvedValue([]);
    const findClientIdsBySearch = jest.fn().mockResolvedValue([]);
    const service = makeService({
      findAll,
      clientDirectory: { findClientIdsBySearch },
    });

    await service.findAll('org-1', { vehicleId: 'veh-1' });

    expect(findClientIdsBySearch).not.toHaveBeenCalled();
    expect(findAll).toHaveBeenCalledWith('org-1', {
      vehicleId: 'veh-1',
      search: undefined,
      clientIds: undefined,
    });
  });
});

describe('FixedRoutesService.update notification', () => {
  it('does not notify when only the name changes', async () => {
    const notify = jest.fn();
    const service = makeService({ notify });

    const result = await service.update('fr-1', 'org-1', {
      name: 'Nuevo nombre',
    });

    expect(notify).not.toHaveBeenCalled();
    expect(result.notification).toEqual({
      notified: 0,
      failed: 0,
      skipped: [],
      recipients: [],
    });
  });

  it('notifies the new driver and the previous driver when the driver changes', async () => {
    const notify = jest.fn().mockResolvedValue({
      notified: 1,
      failed: 0,
      skipped: [],
      recipients: [],
    });
    const driverFindById = jest.fn().mockImplementation((id: string) =>
      Promise.resolve({
        id,
        organizationId: 'org-1',
        name: id === 'drv-2' ? 'Nuevo conductor' : 'Juan',
        email: id === 'drv-2' ? 'nuevo@example.com' : 'juan@example.com',
      }),
    );
    const update = jest
      .fn()
      .mockResolvedValue({ ...baseFixedRoute, driverId: 'drv-2' });
    const service = makeService({ notify, driverFindById, update });

    await service.update('fr-1', 'org-1', { driverId: 'drv-2' });

    expect(notify).toHaveBeenCalledTimes(2);
    const calls = notify.mock.calls as unknown as [
      unknown,
      unknown,
      { change: string },
    ][];
    const changes = calls.map(([, , details]) => details.change);
    expect(changes.sort()).toEqual(['ASIGNACION', 'DESASIGNACION']);
  });
});

describe('FixedRoutesService.update validity dates', () => {
  it('persists the new start and end dates', async () => {
    const update = jest.fn().mockResolvedValue(baseFixedRoute);
    const service = makeService({ update });

    await service.update('fr-1', 'org-1', {
      startDate: '2026-11-01',
      endDate: '2026-12-31',
    });

    expect(update).toHaveBeenCalledWith(
      'fr-1',
      expect.objectContaining({
        startDate: '2026-11-01',
        endDate: '2026-12-31',
      }),
    );
  });

  it('clears the validity when the dates are sent as null', async () => {
    const update = jest.fn().mockResolvedValue(baseFixedRoute);
    const service = makeService({
      findById: jest.fn().mockResolvedValue({
        ...baseFixedRoute,
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2026-06-30T00:00:00.000Z'),
      }),
      update,
    });

    await service.update('fr-1', 'org-1', { startDate: null, endDate: null });

    expect(update).toHaveBeenCalledWith(
      'fr-1',
      expect.objectContaining({ startDate: null, endDate: null }),
    );
  });

  it('leaves the dates untouched when they are not sent', async () => {
    const update = jest.fn().mockResolvedValue(baseFixedRoute);
    const service = makeService({ update });

    await service.update('fr-1', 'org-1', { name: 'Otra' });

    expect(update).toHaveBeenCalledWith(
      'fr-1',
      expect.objectContaining({ startDate: undefined, endDate: undefined }),
    );
  });

  it('rejects an end date before the stored start date', async () => {
    const update = jest.fn();
    const service = makeService({
      findById: jest.fn().mockResolvedValue({
        ...baseFixedRoute,
        startDate: new Date('2026-11-01T00:00:00.000Z'),
      }),
      update,
    });

    await expect(
      service.update('fr-1', 'org-1', { endDate: '2026-10-01' }),
    ).rejects.toThrow('La fecha de fin no puede ser anterior a la de inicio.');
    expect(update).not.toHaveBeenCalled();
  });
});

describe('FixedRoutesService.contractWarnings', () => {
  function build(windows: Map<string, { start: string; end: string }[]>) {
    const notUsed = undefined as never;
    return new FixedRoutesService(
      notUsed,
      notUsed,
      notUsed,
      notUsed,
      notUsed,
      notUsed,
      undefined,
      undefined,
      undefined,
      {
        findClientNames: jest.fn().mockResolvedValue({ 'c-2': 'Cliente Dos' }),
      } as never,
      { findContractWindows: jest.fn().mockResolvedValue(windows) },
    );
  }
  const route = {
    id: 'route-1',
    clientId: null,
    startDate: new Date('2026-09-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    stops: [{ clientId: 'c-1' }, { clientId: 'c-2' }, { clientId: 'c-3' }],
  } as never;

  it('warns about clients whose contract does not cover the whole route', async () => {
    const service = build(
      new Map([
        ['c-1', [{ start: '2026-01-01', end: '2026-12-31' }]],
        ['c-2', [{ start: '2026-01-01', end: '2026-10-31' }]],
      ]),
    );

    await expect(service.contractWarnings('org-1', route)).resolves.toEqual([
      'El cliente Cliente Dos no tiene contrato vigente en todo el rango de la ruta; los días fuera de vigencia no generarán servicio.',
    ]);
  });

  it('does not warn for client-fleet routes', async () => {
    const service = build(
      new Map([['c-2', [{ start: '2020-01-01', end: '2020-01-02' }]]]),
    );

    await expect(
      service.contractWarnings('org-1', {
        ...(route as object),
        clientId: 'c-9',
      } as never),
    ).resolves.toEqual([]);
  });
});
