import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { RegisterEntry } from '@repo/shared';
import { DisposalTripsService } from './disposal-trips.service';
import type { AuditLogService } from '../../../core/audit/application/audit-log.service';
import type { ClientDirectoryPort } from '../../../tms/domain/ports/client-directory.port';
import type { WasteTreatmentCatalogPort } from '../../../tms/domain/ports/waste-treatment-catalog.port';
import type { ScheduledServiceRepositoryPort } from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import {
  DisposalTripConflictError,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';

const NOW = new Date('2026-09-28T15:00:00.000Z');
const TODAY = new Date('2026-09-28T00:00:00.000Z');
const ORG = 'org-1';
const WASTE_A = '0190a000-0000-7000-8000-00000000000a';
const WASTE_B = '0190a000-0000-7000-8000-00000000000b';
const SCALE = '0190a000-0000-7000-8000-0000000000c1';
const CELL_A = { id: 'cell-a', code: 'CEL-A', name: 'Celda A' };
const CELL_B = { id: 'cell-b', code: 'CEL-B', name: 'Celda B' };

function makeScheduledService(
  overrides: Partial<ScheduledService> & {
    wasteTypeIds?: string[];
  } = {},
): ScheduledService {
  const { wasteTypeIds = [WASTE_A], ...rest } = overrides;
  const id = rest.id ?? 'ss-1';
  return {
    id,
    organizationId: ORG,
    sourceType: 'AD_HOC',
    status: 'PENDIENTE_INGRESO',
    priority: 'MEDIA',
    fixedRouteId: null,
    fixedRouteStopId: null,
    vehicleId: 'veh-1',
    clientId: 'client-1',
    driverId: 'drv-1',
    serviceDate: TODAY,
    pickupTime: '08:00',
    driverName: null,
    label: null,
    estimatedLoad: 10,
    serviceNumber: `SRV-${id}`,
    notificationEmail: null,
    notificationSentAt: null,
    externalRequestId: null,
    confirmedAt: null,
    startedAt: null,
    arrivedAt: null,
    completedAt: new Date('2026-09-28T13:00:00.000Z'),
    completedByDriverId: 'drv-1',
    wasteTypes: [],
    createdAt: TODAY,
    crew: [],
    result: {
      id: `res-${id}`,
      organizationId: ORG,
      scheduledServiceId: id,
      executionResult: 'EJECUTADO',
      servicesAttendedCount: 1,
      manifestNumber: `M-${id}`,
      receivedByName: null,
      receivedByDocument: null,
      signature: null,
      photos: [],
      recordedAt: TODAY,
      recordedByMemberId: null,
      createdAt: TODAY,
      discharges: wasteTypeIds.map((wasteTypeId, index) => ({
        id: `dis-${id}-${index}`,
        consecutive: index + 1,
        wasteTypeId,
        quantity: 10 + index,
        measurementUnitId: 'unit-kg',
      })),
    },
    ...rest,
  };
}

function makeTrip(overrides: Partial<DisposalTrip> = {}): DisposalTrip {
  return {
    id: 'trip-1',
    organizationId: ORG,
    vehicleId: 'veh-1',
    plate: 'ABC123',
    driverId: 'drv-1',
    serviceDate: TODAY,
    tripNumber: 1,
    ticketNumber: null,
    status: 'PENDIENTE_INGRESO',
    entryScaleId: null,
    entryWeight: null,
    entryAt: null,
    entryByMemberId: null,
    exitScaleId: null,
    exitWeight: null,
    exitAt: null,
    exitByMemberId: null,
    netWeight: null,
    tareWeight: null,
    netWeightMethod: null,
    unloadedAt: null,
    unloadedSource: null,
    unloadedByDriverId: null,
    unloadedByMemberId: null,
    observations: null,
    servedRequestsCount: 0,
    dateReviewNeeded: false,
    createdAt: TODAY,
    updatedAt: TODAY,
    entries: [],
    ...overrides,
  };
}

function entry(
  scheduledServiceId: string,
  wasteTypeId: string,
  overrides: Partial<RegisterEntry['entries'][number]> = {},
): RegisterEntry['entries'][number] {
  return {
    scheduledServiceId,
    wasteTypeId,
    generatorId: 'gen-1',
    treatmentId: wasteTypeId === WASTE_B ? 'treat-b' : 'treat-a',
    ...overrides,
  };
}

function makeService(
  options: {
    trip?: DisposalTrip | null;
    services?: ScheduledService[];
    vehicle?: {
      id: string;
      plate: string;
      name: string | null;
      requiresExitWeighing: boolean;
      tareWeight: number | null;
    } | null;
    hazardousIds?: string[];
    awaiting?: {
      organizationId: string;
      vehicleId: string;
      serviceDate: Date;
    }[];
    scale?: {
      id: string;
      maxCapacity: number | null;
      active: boolean;
    } | null;
    registerEntry?: jest.Mock;
    registerExit?: jest.Mock;
    takeOpenTrip?: jest.Mock;
  } = {},
) {
  const trip = options.trip === undefined ? makeTrip() : options.trip;
  const repository = {
    findById: jest.fn().mockResolvedValue(trip),
    findMany: jest.fn().mockResolvedValue([]),
    findVehicle: jest.fn().mockResolvedValue(
      options.vehicle === undefined
        ? {
            id: 'veh-1',
            plate: 'ABC-123',
            name: null,
            requiresExitWeighing: true,
            tareWeight: 12340,
          }
        : options.vehicle,
    ),
    findHazardousWasteTypeIds: jest
      .fn()
      .mockResolvedValue(options.hazardousIds ?? []),
    findVehiclesAwaitingTrip: jest
      .fn()
      .mockResolvedValue(options.awaiting ?? []),
    takeOpenTrip: options.takeOpenTrip ?? jest.fn().mockResolvedValue(trip),
    findScale: jest.fn().mockResolvedValue(
      options.scale === undefined
        ? {
            id: SCALE,
            maxCapacity: 40000,
            active: true,
          }
        : options.scale,
    ),
    findMemberId: jest.fn().mockResolvedValue('member-1'),
    findParameterNames: jest.fn().mockResolvedValue({
      [WASTE_A]: 'Orgánico',
      [WASTE_B]: 'Reciclable',
      'unit-kg': 'Kilogramos',
    }),
    findDisposalSiteUnloadFlags: jest.fn().mockResolvedValue({}),
    findDisposalSites: jest
      .fn()
      .mockImplementation((_org: string, ids: string[]) =>
        Promise.resolve(
          Object.fromEntries(
            [CELL_A, CELL_B]
              .filter((cell) => ids.includes(cell.id))
              .map((cell) => [cell.id, cell]),
          ),
        ),
      ),
    findOrigins: jest
      .fn()
      .mockResolvedValue([{ id: 'origin-1', name: 'Domiciliario' }]),
    findMeasurementUnits: jest
      .fn()
      .mockResolvedValue([
        { id: 'unit-kg', attributes: { factor_conversion: 1 } },
      ]),
    findDriverNames: jest
      .fn()
      .mockResolvedValue({ 'drv-1': 'Ana', 'drv-2': 'Luis' }),
    registerEntry:
      options.registerEntry ??
      jest
        .fn()
        .mockImplementation(() =>
          Promise.resolve(makeTrip({ status: 'EN_PLANTA' })),
        ),
    registerExit:
      options.registerExit ??
      jest
        .fn()
        .mockImplementation(() =>
          Promise.resolve(makeTrip({ status: 'FINALIZADO' })),
        ),
  };
  const scheduledServices = {
    findByVehicleForTrip: jest
      .fn()
      .mockResolvedValue(options.services ?? [makeScheduledService()]),
    findByIds: jest
      .fn()
      .mockImplementation((_org: string, ids: string[]) =>
        Promise.resolve(
          (options.services ?? [makeScheduledService()]).filter((service) =>
            ids.includes(service.id),
          ),
        ),
      ),
  };
  const clientDirectory = {
    findClientName: jest.fn(),
    findClientNames: jest.fn(),
    findOrganizationClients: jest
      .fn()
      .mockImplementation((_org: string, ids: string[]) =>
        Promise.resolve(
          Object.fromEntries(
            ids
              .filter((id) => id.startsWith('client-'))
              .map((id) => [
                id,
                { id, name: `Cliente ${id}`, documentNumber: `NIT-${id}` },
              ]),
          ),
        ),
      ),
  };
  const treatmentCatalog = {
    findTreatmentsByWasteTypes: jest.fn().mockResolvedValue({
      [WASTE_A]: [
        {
          id: 'treat-a',
          name: 'Compostaje',
          disposalSite: CELL_A,
        },
        { id: 'treat-a-sin-celda', name: 'Lixiviado', disposalSite: null },
      ],
      [WASTE_B]: [
        {
          id: 'treat-b',
          name: 'Aprovechamiento',
          disposalSite: CELL_B,
        },
      ],
    }),
  };
  const auditLogService = { record: jest.fn().mockResolvedValue(undefined) };

  const service = new DisposalTripsService(
    repository as unknown as DisposalTripRepositoryPort,
    scheduledServices as unknown as ScheduledServiceRepositoryPort,
    clientDirectory as unknown as ClientDirectoryPort,
    treatmentCatalog as unknown as WasteTreatmentCatalogPort,
    auditLogService as unknown as AuditLogService,
  );
  return {
    service,
    repository,
    scheduledServices,
    clientDirectory,
    treatmentCatalog,
    auditLogService,
  };
}

const baseEntry = (entries: RegisterEntry['entries']): RegisterEntry => ({
  scaleId: SCALE,
  weight: 12000,
  observations: null,
  entries,
});

describe('DisposalTripsService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('ensureOpenTrip', () => {
    it('takes the open trip of the vehicle for today with the normalized plate', async () => {
      const { service, repository } = makeService();

      const trip = await service.ensureOpenTrip(ORG, 'veh-1');

      expect(repository.findVehicle).toHaveBeenCalledWith(ORG, 'veh-1');
      expect(repository.takeOpenTrip).toHaveBeenCalledWith({
        organizationId: ORG,
        vehicleId: 'veh-1',
        plate: 'ABC123',
        serviceDate: TODAY,
        driverId: 'drv-1',
      });
      expect(trip).not.toBeNull();
    });

    it('leaves the driver empty when the pending services have several drivers', async () => {
      const { service, repository } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1', driverId: 'drv-1' }),
          makeScheduledService({ id: 'ss-2', driverId: 'drv-2' }),
        ],
      });

      await service.ensureOpenTrip(ORG, 'veh-1');

      expect(repository.takeOpenTrip).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null }),
      );
    });

    it('does nothing when the vehicle has no pending services', async () => {
      const { service, repository } = makeService({
        services: [makeScheduledService({ status: 'EN_RUTA' })],
      });

      await expect(service.ensureOpenTrip(ORG, 'veh-1')).resolves.toBeNull();
      expect(repository.takeOpenTrip).not.toHaveBeenCalled();
    });

    it('does nothing when the vehicle does not exist', async () => {
      const { service, repository } = makeService({ vehicle: null });

      await expect(service.ensureOpenTrip(ORG, 'veh-9')).resolves.toBeNull();
      expect(repository.takeOpenTrip).not.toHaveBeenCalled();
    });

    it('never throws from ensureOpenTripSafely', async () => {
      const { service } = makeService({
        takeOpenTrip: jest.fn().mockRejectedValue(new Error('db down')),
      });

      await expect(
        service.ensureOpenTripSafely(ORG, 'veh-1'),
      ).resolves.toBeUndefined();
    });

    it('creates the trips of the vehicles that are still awaiting one', async () => {
      const previousDay = new Date('2026-09-27T00:00:00.000Z');
      const { service, repository, scheduledServices } = makeService({
        awaiting: [
          { organizationId: ORG, vehicleId: 'veh-1', serviceDate: previousDay },
        ],
      });

      const created = await service.backfillOpenTrips();

      expect(created).toBe(1);
      expect(scheduledServices.findByVehicleForTrip).toHaveBeenCalledWith(
        ORG,
        'veh-1',
        expect.any(Date),
      );
      expect(repository.takeOpenTrip).toHaveBeenCalledWith(
        expect.objectContaining({ vehicleId: 'veh-1' }),
      );
    });
  });

  describe('getDetail', () => {
    it('includes the pending services of every driver of the vehicle', async () => {
      const { service } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1', driverId: 'drv-1' }),
          makeScheduledService({
            id: 'ss-2',
            driverId: 'drv-2',
            clientId: 'client-2',
          }),
          makeScheduledService({ id: 'ss-3', status: 'EN_RUTA' }),
        ],
      });

      const detail = await service.getDetail(ORG, 'trip-1');

      expect(detail.services.map((s) => [s.id, s.driverName])).toEqual([
        ['ss-1', 'Ana'],
        ['ss-2', 'Luis'],
      ]);
      expect(detail.services[1]).toMatchObject({
        clientName: 'Cliente client-2',
        clientDocumentNumber: 'NIT-client-2',
      });
    });

    it('returns every waste type of a service with its suggested treatments and hazard flag', async () => {
      const { service } = makeService({
        services: [makeScheduledService({ wasteTypeIds: [WASTE_A, WASTE_B] })],
        hazardousIds: [WASTE_B],
      });

      const detail = await service.getDetail(ORG, 'trip-1');

      expect(detail.services[0].discharges).toEqual([
        expect.objectContaining({
          wasteTypeId: WASTE_A,
          wasteTypeName: 'Orgánico',
          hazardous: false,
          measurementUnitName: 'Kilogramos',
          suggestedTreatments: [
            { id: 'treat-a', name: 'Compostaje', disposalSite: CELL_A },
            { id: 'treat-a-sin-celda', name: 'Lixiviado', disposalSite: null },
          ],
        }),
        expect.objectContaining({
          wasteTypeId: WASTE_B,
          hazardous: true,
          suggestedTreatments: [
            {
              id: 'treat-b',
              name: 'Aprovechamiento',
              disposalSite: CELL_B,
            },
          ],
        }),
      ]);
      expect(detail.origins).toEqual([
        { id: 'origin-1', name: 'Domiciliario' },
      ]);
      expect(detail.trip.serviceDate).toBe('2026-09-28');
    });

    it('exposes the weighing flag of the vehicle', async () => {
      const { service } = makeService();

      const detail = await service.getDetail(ORG, 'trip-1');

      expect(detail.vehicle).toEqual({
        id: 'veh-1',
        plate: 'ABC-123',
        name: null,
        requiresExitWeighing: true,
        tareWeight: 12340,
      });
    });

    it('throws NotFound for an unknown trip or vehicle', async () => {
      const missingTrip = makeService({ trip: null });
      await expect(
        missingTrip.service.getDetail(ORG, 'trip-9'),
      ).rejects.toBeInstanceOf(NotFoundException);

      const missingVehicle = makeService({ vehicle: null });
      await expect(
        missingVehicle.service.getDetail(ORG, 'trip-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('readScale', () => {
    it('reports the scale as unavailable so the operator types the weight', async () => {
      const { service } = makeService();

      await expect(service.readScale()).rejects.toThrow('manualmente');
    });
  });

  describe('registerEntry', () => {
    it('registers one entry per service and waste type with the disposal site of its pair', async () => {
      const services = [
        makeScheduledService({ id: 'ss-1', wasteTypeIds: [WASTE_A, WASTE_B] }),
        makeScheduledService({ id: 'ss-2', driverId: 'drv-2' }),
      ];
      const { service, repository, auditLogService } = makeService({
        services,
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([
          entry('ss-1', WASTE_A),
          entry('ss-1', WASTE_B),
          entry('ss-2', WASTE_A),
        ]),
        'user-1',
      );

      expect(repository.registerEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          tripId: 'trip-1',
          organizationId: ORG,
          serviceIds: ['ss-1', 'ss-2'],
          scaleId: SCALE,
          weight: 12000,
          entryAt: NOW,
          memberId: 'member-1',
        }),
      );
      expect(
        (repository.registerEntry.mock.calls as unknown[][])[0][0],
      ).not.toHaveProperty('disposalSiteId');
      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: unknown[];
      };
      expect(call.entries).toHaveLength(3);
      expect(call.entries[0]).toEqual({
        scheduledServiceId: 'ss-1',
        clientId: 'client-1',
        generatorId: 'gen-1',
        generatorName: '',
        generatorDocument: null,
        wasteTypeId: WASTE_A,
        originId: null,
        originAddress: null,
        treatmentId: 'treat-a',
        disposalSiteId: CELL_A.id,
        manifestNumber: 'M-ss-1',
        declaredKg: 10,
        declaredKgSource: 'CONDUCTOR',
      });
      expect(auditLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'disposalTrip.entryRegistered',
          entityType: 'DisposalTrip',
          entityId: 'trip-1',
          actorUserId: 'user-1',
        }),
      );
    });

    it('stores on each entry the disposal site of the chosen pair when the trip mixes cells', async () => {
      const { service, repository } = makeService({
        services: [
          makeScheduledService({
            id: 'ss-1',
            wasteTypeIds: [WASTE_A, WASTE_B],
          }),
        ],
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A), entry('ss-1', WASTE_B)]),
        'user-1',
      );

      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: { wasteTypeId: string; disposalSiteId: string }[];
      };
      expect(
        call.entries.map((e) => [e.wasteTypeId, e.disposalSiteId]),
      ).toEqual([
        [WASTE_A, CELL_A.id],
        [WASTE_B, CELL_B.id],
      ]);
    });

    it('rejects a pair without a configured disposal site naming the treatment and the waste type', async () => {
      const { service, repository } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([
            entry('ss-1', WASTE_A, { treatmentId: 'treat-a-sin-celda' }),
          ]),
          'user-1',
        ),
      ).rejects.toThrow(
        new BadRequestException(
          'El tratamiento Lixiviado no tiene celda de disposición configurada para el residuo Orgánico. Configúrala en Tratamientos.',
        ),
      );
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('audits the disposal site of each entry and no trip-level disposal site', async () => {
      const { service, auditLogService } = makeService({
        services: [
          makeScheduledService({
            id: 'ss-1',
            wasteTypeIds: [WASTE_A, WASTE_B],
          }),
        ],
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A), entry('ss-1', WASTE_B)]),
        'user-1',
      );

      const audited = (
        auditLogService.record.mock.calls as unknown[][]
      )[0][0] as { metadata: { body: Record<string, unknown> } };
      expect(audited.metadata.body.entries).toEqual([
        {
          scheduledServiceId: 'ss-1',
          wasteTypeId: WASTE_A,
          treatmentId: 'treat-a',
          disposalSiteId: CELL_A.id,
          declaredKg: 10,
          declaredKgSource: 'CONDUCTOR',
        },
        {
          scheduledServiceId: 'ss-1',
          wasteTypeId: WASTE_B,
          treatmentId: 'treat-b',
          disposalSiteId: CELL_B.id,
          declaredKg: 11,
          declaredKgSource: 'CONDUCTOR',
        },
      ]);
      expect(audited.metadata.body).not.toHaveProperty('disposalSiteId');
      expect(audited.metadata.body).not.toHaveProperty('declaredKgOverrides');
    });

    it('rejects entries whose quantity cannot be converted to kg until the operator types them', async () => {
      const { service, repository } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1', wasteTypeIds: [WASTE_A] }),
        ],
      });
      repository.findMeasurementUnits.mockResolvedValue([]);

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toThrow(
        /Digita los kg declarados de: .+ no se puede convertir a kg/,
      );
      expect(repository.registerEntry).not.toHaveBeenCalled();

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A, { declaredKg: 320 })]),
        'user-1',
      );
      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: { declaredKg: number; declaredKgSource: string }[];
      };
      expect(call.entries[0]).toMatchObject({
        declaredKg: 320,
        declaredKgSource: 'BASCULA',
      });
    });

    it('audits operator changes to the suggested declared kg', async () => {
      const { service, repository, auditLogService } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1', wasteTypeIds: [WASTE_A] }),
        ],
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A, { declaredKg: 250 })]),
        'user-1',
      );

      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: { declaredKg: number; declaredKgSource: string }[];
      };
      expect(call.entries[0]).toMatchObject({
        declaredKg: 250,
        declaredKgSource: 'BASCULA',
      });
      const audited = (
        auditLogService.record.mock.calls as unknown[][]
      )[0][0] as { metadata: { body: Record<string, unknown> } };
      expect(audited.metadata.body.declaredKgOverrides).toEqual([
        {
          scheduledServiceId: 'ss-1',
          wasteTypeId: WASTE_A,
          suggestedKg: 10,
          suggestedSource: 'CONDUCTOR',
          declaredKg: 250,
        },
      ]);
    });

    it('stores the manifest and the served services counter', async () => {
      const { service, repository } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1' }),
          makeScheduledService({ id: 'ss-2' }),
        ],
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([
          entry('ss-1', WASTE_A, { manifestNumber: ' MAN-77 ' }),
          entry('ss-2', WASTE_A),
        ]),
        'user-1',
      );

      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        servedRequestsCount: number;
        entries: { manifestNumber: string | null }[];
      };
      expect(call.servedRequestsCount).toBe(2);
      expect(call.entries.map((e) => e.manifestNumber)).toEqual([
        'MAN-77',
        'M-ss-2',
      ]);
    });

    it('requires the manifest number for a hazardous waste', async () => {
      const service = makeScheduledService({ wasteTypeIds: [WASTE_A] });
      service.result!.manifestNumber = null;
      const { service: tripsService, repository } = makeService({
        services: [service],
        hazardousIds: [WASTE_A],
      });

      await expect(
        tripsService.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toThrow('Este residuo es peligroso (RESPEL)');
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('accepts a hazardous waste when the operator types the manifest', async () => {
      const service = makeScheduledService({ wasteTypeIds: [WASTE_A] });
      service.result!.manifestNumber = null;
      const { service: tripsService, repository } = makeService({
        services: [service],
        hazardousIds: [WASTE_A],
      });

      await tripsService.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A, { manifestNumber: 'RH1-2026' })]),
        'user-1',
      );

      expect(repository.registerEntry).toHaveBeenCalledTimes(1);
    });

    it('rejects an entry that leaves a discharged waste type without registering', async () => {
      const { service, repository } = makeService({
        services: [makeScheduledService({ wasteTypeIds: [WASTE_A, WASTE_B] })],
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toThrow('Falta registrar el residuo Reciclable');
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('rejects an entry when a pending service of the trip is missing', async () => {
      const { service, repository } = makeService({
        services: [
          makeScheduledService({ id: 'ss-1' }),
          makeScheduledService({ id: 'ss-2' }),
        ],
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('rejects a waste type that was not discharged by the service', async () => {
      const { service } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A), entry('ss-1', WASTE_B)]),
          'user-1',
        ),
      ).rejects.toThrow('no fue registrado en la recolección');
    });

    it('rejects a service that does not belong to the trip', async () => {
      const { service } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A), entry('ss-9', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([0, -5])('rejects the invalid weight %p', async (weight) => {
      const { service, repository } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          { ...baseEntry([entry('ss-1', WASTE_A)]), weight },
          'user-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('rejects a weight above the scale capacity', async () => {
      const { service } = makeService({
        scale: {
          id: SCALE,
          maxCapacity: 10000,
          active: true,
        },
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toThrow('capacidad máxima de la báscula (10000 kg)');
    });

    it('rejects an inactive or unknown scale', async () => {
      const inactive = makeService({
        scale: {
          id: SCALE,
          maxCapacity: null,
          active: false,
        },
      });
      const unknown = makeService({ scale: null });

      for (const { service } of [inactive, unknown]) {
        await expect(
          service.registerEntry(
            ORG,
            'trip-1',
            baseEntry([entry('ss-1', WASTE_A)]),
            'user-1',
          ),
        ).rejects.toThrow('La báscula no existe o está inactiva.');
      }
    });

    it('rejects a treatment that does not apply to the waste type', async () => {
      const { service, repository } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A, { treatmentId: 'treat-b' })]),
          'user-1',
        ),
      ).rejects.toThrow('no aplica para el residuo Orgánico');
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('rejects a client that differs from the one of the service', async () => {
      const { service } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A, { clientId: 'client-2' })]),
          'user-1',
        ),
      ).rejects.toThrow('no corresponde al servicio');
    });

    it('accepts the client typed by the operator when the service has none', async () => {
      const { service, repository, clientDirectory } = makeService({
        services: [makeScheduledService({ clientId: null })],
      });

      await service.registerEntry(
        ORG,
        'trip-1',
        baseEntry([entry('ss-1', WASTE_A, { clientId: 'client-7' })]),
        'user-1',
      );

      expect(clientDirectory.findOrganizationClients).toHaveBeenCalledWith(
        ORG,
        ['client-7'],
      );
      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: { clientId: string | null }[];
      };
      expect(call.entries[0].clientId).toBe('client-7');
    });

    it('returns 409 when another operator already registered the entry', async () => {
      const { service, auditLogService } = makeService({
        registerEntry: jest
          .fn()
          .mockRejectedValue(
            new DisposalTripConflictError(
              'El ingreso de este viaje ya fue registrado por otro operador.',
            ),
          ),
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(auditLogService.record).not.toHaveBeenCalled();
    });

    it('returns 409 when the trip is already in the plant', async () => {
      const { service, repository } = makeService({
        trip: makeTrip({ status: 'EN_PLANTA', entryWeight: 12000 }),
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.registerEntry).not.toHaveBeenCalled();
    });

    it('returns 409 when the trip has no pending services anymore', async () => {
      const { service } = makeService({
        services: [makeScheduledService({ status: 'EJECUTADO' })],
      });

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('throws NotFound for a trip of another organization', async () => {
      const { service } = makeService({ trip: null });

      await expect(
        service.registerEntry(
          ORG,
          'trip-x',
          baseEntry([entry('ss-1', WASTE_A)]),
          'user-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('registerExit', () => {
    const inPlant = () =>
      makeTrip({
        status: 'EN_PLANTA',
        entryScaleId: SCALE,
        entryWeight: 12000.5,
        entryAt: new Date('2026-09-28T14:00:00.000Z'),
        unloadedAt: new Date('2026-09-28T14:30:00.000Z'),
        unloadedSource: 'CONDUCTOR',
        entries: [
          {
            id: 'entry-1',
            organizationId: ORG,
            tripId: 'trip-1',
            scheduledServiceId: 'ss-1',
            clientId: 'client-1',
            generatorName: 'Generador',
            generatorDocument: null,
            wasteTypeId: WASTE_A,
            originId: 'origin-1',
            originAddress: null,
            treatmentId: 'treat-a',
            disposalSiteId: CELL_A.id,
            disposalSiteRequiresUnloadConfirmation: true,
            manifestNumber: null,
            declaredKg: null,
            declaredKgSource: null,
            allocatedNetWeight: null,
            createdAt: TODAY,
          },
        ],
      });

    it('finishes the trip with the net weight computed on the server', async () => {
      const { service, repository, auditLogService } = makeService({
        trip: inPlant(),
      });

      await service.registerExit(
        ORG,
        'trip-1',
        { scaleId: SCALE, weight: 8000.25, observations: 'Sin novedad' },
        'user-1',
      );

      expect(repository.registerExit).toHaveBeenCalledWith({
        tripId: 'trip-1',
        vehicleId: expect.any(String),
        organizationId: ORG,
        scaleId: SCALE,
        weight: 8000.25,
        netWeight: 4000.25,
        exitAt: NOW,
        dateReviewNeeded: false,
        memberId: 'member-1',
        observations: 'Sin novedad',
        autoUnload: false,
      });
      expect(auditLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'disposalTrip.exitRegistered' }),
      );
    });

    it('flags the trip for review when the exit date is before the entry', async () => {
      const { service, repository, auditLogService } = makeService({
        trip: inPlant(),
      });

      await service.registerExit(
        ORG,
        'trip-1',
        {
          scaleId: SCALE,
          weight: 8000,
          exitAt: '2026-09-28T13:00:00.000Z',
        },
        'user-1',
      );

      expect(repository.registerExit).toHaveBeenCalledWith(
        expect.objectContaining({
          exitAt: new Date('2026-09-28T13:00:00.000Z'),
          dateReviewNeeded: true,
        }),
      );
      const audited = (
        auditLogService.record.mock.calls as unknown[][]
      )[0][0] as { metadata: { body: { dateReviewNeeded: boolean } } };
      expect(audited.metadata.body.dateReviewNeeded).toBe(true);
    });

    it('accepts an adjusted exit date after the entry without flagging it', async () => {
      const { service, repository } = makeService({ trip: inPlant() });

      await service.registerExit(
        ORG,
        'trip-1',
        {
          scaleId: SCALE,
          weight: 8000,
          exitAt: '2026-09-28T14:30:00.000Z',
        },
        'user-1',
      );

      expect(repository.registerExit).toHaveBeenCalledWith(
        expect.objectContaining({
          exitAt: new Date('2026-09-28T14:30:00.000Z'),
          dateReviewNeeded: false,
        }),
      );
    });

    it('rejects an exit date in the future', async () => {
      const { service, repository } = makeService({ trip: inPlant() });

      await expect(
        service.registerExit(
          ORG,
          'trip-1',
          {
            scaleId: SCALE,
            weight: 8000,
            exitAt: '2026-09-28T18:00:00.000Z',
          },
          'user-1',
        ),
      ).rejects.toThrow('no puede ser futura');
      expect(repository.registerExit).not.toHaveBeenCalled();
    });

    it.each(['PENDIENTE_INGRESO', 'FINALIZADO'] as const)(
      'only registers the exit from EN_PLANTA (rejects %s)',
      async (status) => {
        const { service, repository } = makeService({
          trip: makeTrip({
            status,
            entryWeight: status === 'FINALIZADO' ? 1 : null,
          }),
        });

        await expect(
          service.registerExit(
            ORG,
            'trip-1',
            { scaleId: SCALE, weight: 100 },
            'user-1',
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.registerExit).not.toHaveBeenCalled();
      },
    );

    it('rejects an exit weight above the entry weight', async () => {
      const { service, repository } = makeService({ trip: inPlant() });

      await expect(
        service.registerExit(
          ORG,
          'trip-1',
          { scaleId: SCALE, weight: 13000 },
          'user-1',
        ),
      ).rejects.toThrow('no puede ser mayor al peso de ingreso');
      expect(repository.registerExit).not.toHaveBeenCalled();
    });

    it('accepts any active scale of the organization without checking a disposal site', async () => {
      const { service, repository } = makeService({
        trip: inPlant(),
        scale: { id: SCALE, maxCapacity: null, active: true },
      });

      await service.registerExit(
        ORG,
        'trip-1',
        { scaleId: SCALE, weight: 8000 },
        'user-1',
      );

      expect(repository.findScale).toHaveBeenCalledWith(ORG, SCALE);
      expect(repository.registerExit).toHaveBeenCalledWith(
        expect.objectContaining({ scaleId: SCALE }),
      );
    });

    it('rejects an inactive exit scale', async () => {
      const { service, repository } = makeService({
        trip: inPlant(),
        scale: { id: SCALE, maxCapacity: null, active: false },
      });

      await expect(
        service.registerExit(
          ORG,
          'trip-1',
          { scaleId: SCALE, weight: 8000 },
          'user-1',
        ),
      ).rejects.toThrow('La báscula no existe o está inactiva.');
      expect(repository.registerExit).not.toHaveBeenCalled();
    });

    it('returns 409 when another operator already registered the exit', async () => {
      const { service } = makeService({
        trip: inPlant(),
        registerExit: jest
          .fn()
          .mockRejectedValue(new DisposalTripConflictError('ya registrada')),
      });

      await expect(
        service.registerExit(
          ORG,
          'trip-1',
          { scaleId: SCALE, weight: 8000 },
          'user-1',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('list', () => {
    it("defaults to today's trips plus the open ones", async () => {
      const { service, repository } = makeService();

      await service.list(ORG, { plate: 'abc-1' });

      expect(repository.findMany).toHaveBeenCalledWith({
        organizationId: ORG,
        serviceDate: TODAY,
        includeOpen: true,
        exitedFrom: new Date('2026-09-28T05:00:00.000Z'),
        exitedTo: new Date('2026-09-29T05:00:00.000Z'),
        status: undefined,
        plate: 'abc-1',
      });
    });

    it('computes the exit range with the Bogota day near midnight', async () => {
      jest.setSystemTime(new Date('2026-09-29T04:30:00.000Z'));
      const { service, repository } = makeService();

      await service.list(ORG, {});

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceDate: TODAY,
          exitedFrom: new Date('2026-09-28T05:00:00.000Z'),
          exitedTo: new Date('2026-09-29T05:00:00.000Z'),
        }),
      );
    });

    it('labels each entry with the client name of the organization directory', async () => {
      const { service, repository, clientDirectory } = makeService();
      const baseEntry = {
        organizationId: ORG,
        tripId: 'trip-1',
        generatorDocument: null,
        wasteTypeId: WASTE_A,
        originId: 'origin-1',
        originAddress: null,
        treatmentId: 'treat-a',
        disposalSiteId: null,
        disposalSiteRequiresUnloadConfirmation: null,
        manifestNumber: null,
        declaredKg: null,
        declaredKgSource: null,
        allocatedNetWeight: null,
        createdAt: TODAY,
      };
      repository.findMany.mockResolvedValueOnce([
        makeTrip({
          status: 'EN_PLANTA',
          entries: [
            {
              ...baseEntry,
              id: 'e-1',
              scheduledServiceId: 'ss-1',
              clientId: 'client-1',
              generatorName: 'Planta Norte',
            },
            {
              ...baseEntry,
              id: 'e-2',
              scheduledServiceId: 'ss-2',
              clientId: null,
              generatorName: 'Vecino',
            },
          ],
        }),
      ]);

      const [trip] = await service.list(ORG, {});

      expect(clientDirectory.findOrganizationClients).toHaveBeenCalledWith(
        ORG,
        ['client-1'],
      );
      expect(trip.entries.map((e) => [e.generatorName, e.clientName])).toEqual([
        ['Planta Norte', 'Cliente client-1'],
        ['Vecino', null],
      ]);
    });

    it('derives the distinct disposal sites of each trip from its entries in one lookup', async () => {
      const { service, repository } = makeService();
      const row = (id: string, siteId: string | null) => ({
        id,
        organizationId: ORG,
        tripId: 'trip-1',
        scheduledServiceId: 'ss-1',
        clientId: null,
        generatorName: 'Generador',
        generatorDocument: null,
        wasteTypeId: WASTE_A,
        originId: 'origin-1',
        originAddress: null,
        treatmentId: 'treat-a',
        disposalSiteId: siteId,
        disposalSiteRequiresUnloadConfirmation: true,
        manifestNumber: null,
        declaredKg: null,
        declaredKgSource: null,
        allocatedNetWeight: null,
        createdAt: TODAY,
      });
      repository.findMany.mockResolvedValueOnce([
        makeTrip({
          id: 'trip-1',
          status: 'EN_PLANTA',
          entries: [
            row('e-1', CELL_A.id),
            row('e-2', CELL_B.id),
            row('e-3', CELL_A.id),
          ],
        }),
        makeTrip({
          id: 'trip-2',
          status: 'EN_PLANTA',
          entries: [row('e-4', CELL_B.id), row('e-5', null)],
        }),
        makeTrip({ id: 'trip-3' }),
      ]);

      const [mixed, single, pending] = await service.list(ORG, {});

      expect(repository.findDisposalSites).toHaveBeenCalledTimes(1);
      expect(repository.findDisposalSites).toHaveBeenCalledWith(
        ORG,
        expect.arrayContaining([CELL_A.id, CELL_B.id]),
      );
      expect(mixed.disposalSites).toEqual([CELL_A, CELL_B]);
      expect(mixed.entries.map((e) => e.disposalSite)).toEqual([
        CELL_A,
        CELL_B,
        CELL_A,
      ]);
      expect(single.disposalSites).toEqual([CELL_B]);
      expect(single.entries.map((e) => e.disposalSite)).toEqual([CELL_B, null]);
      expect(pending.disposalSites).toEqual([]);
    });

    it('does not look up disposal sites for trips without entries', async () => {
      const { service, repository } = makeService();
      repository.findMany.mockResolvedValueOnce([makeTrip()]);

      const [trip] = await service.list(ORG, {});

      expect(repository.findDisposalSites).not.toHaveBeenCalled();
      expect(trip.disposalSites).toEqual([]);
    });

    it('only returns the trips of an explicit date', async () => {
      const { service, repository } = makeService();

      await service.list(ORG, { date: '2026-09-20', status: 'FINALIZADO' });

      expect(repository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceDate: new Date('2026-09-20T00:00:00.000Z'),
          includeOpen: false,
          status: 'FINALIZADO',
        }),
      );
      const [filter] = repository.findMany.mock.calls[0] as [
        Record<string, unknown>,
      ];
      expect(filter).not.toHaveProperty('exitedFrom');
      expect(filter).not.toHaveProperty('exitedTo');
    });
  });
});
