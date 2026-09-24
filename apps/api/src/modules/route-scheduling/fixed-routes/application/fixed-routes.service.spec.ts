import { FixedRoutesService } from './fixed-routes.service';
import type { FixedRouteRepositoryPort } from '../domain/ports/fixed-route.repository.port';
import type { VehicleRepositoryPort } from '../../vehicles/domain/ports/vehicle.repository.port';
import type { DisposalSiteRepositoryPort } from '../../../parameters/disposal-sites/domain/ports/disposal-site.repository.port';
import type { DriverRepositoryPort } from '../../fleets/drivers/domain/ports/driver.repository.port';
import type { ZoneRepositoryPort } from '../../../parameters/zones/domain/ports/zone.repository.port';
import type { AssignmentNotificationsService } from '../../notifications/application/assignment-notifications.service';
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
  driverFindById?: jest.Mock;
  vehicleFindById?: jest.Mock;
  notify?: jest.Mock;
}) {
  const fixedRouteRepository = {
    findById: overrides.findById ?? jest.fn().mockResolvedValue(baseFixedRoute),
    update: overrides.update ?? jest.fn().mockResolvedValue(baseFixedRoute),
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
  );
}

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
