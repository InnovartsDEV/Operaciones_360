import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { RegisterEntry } from '@repo/shared';
import { DisposalTripsService } from './disposal-trips.service';
import type { AuditLogService } from '../../../audit/application/audit-log.service';
import type { ClientDirectoryPort } from '../../domain/ports/client-directory.port';
import type { WasteTreatmentCatalogPort } from '../../domain/ports/waste-treatment-catalog.port';
import type { ScheduledServiceRepositoryPort } from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';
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
const SITE = 'site-1';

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
    durationMinutes: 60,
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
    createdAt: TODAY,
    crew: [],
    result: {
      id: `res-${id}`,
      organizationId: ORG,
      scheduledServiceId: id,
      executionResult: 'EJECUTADO',
      servicesAttendedCount: 1,
      manifestNumber: `M-${id}`,
      photoStoragePath: null,
      photoMimeType: null,
      recordedAt: TODAY,
      recordedByMemberId: null,
      createdAt: TODAY,
      discharges: wasteTypeIds.map((wasteTypeId, index) => ({
        id: `dis-${id}-${index}`,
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
    disposalSiteId: null,
    serviceDate: TODAY,
    tripNumber: 1,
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
    observations: null,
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
    generatorName: 'Generador S.A.S.',
    generatorDocument: '900123',
    originId: 'origin-1',
    treatmentId: wasteTypeId === WASTE_B ? 'treat-b' : 'treat-a',
    ...overrides,
  };
}

function makeService(
  options: {
    trip?: DisposalTrip | null;
    services?: ScheduledService[];
    vehicles?: { id: string; plate: string; name: string | null }[];
    withPendingWork?: string[];
    scale?: {
      id: string;
      disposalSiteId: string;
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
    findVehiclesByPlate: jest
      .fn()
      .mockResolvedValue(
        options.vehicles ?? [{ id: 'veh-1', plate: 'ABC-123', name: null }],
      ),
    findVehicleIdsWithPendingWork: jest
      .fn()
      .mockResolvedValue(options.withPendingWork ?? []),
    takeOpenTrip: options.takeOpenTrip ?? jest.fn().mockResolvedValue(trip),
    findScale: jest.fn().mockResolvedValue(
      options.scale === undefined
        ? {
            id: SCALE,
            disposalSiteId: SITE,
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
    findOrigins: jest
      .fn()
      .mockResolvedValue([{ id: 'origin-1', name: 'Domiciliario' }]),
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
    findByVehicleAndDate: jest
      .fn()
      .mockResolvedValue(options.services ?? [makeScheduledService()]),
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
      [WASTE_A]: [{ id: 'treat-a', name: 'Compostaje' }],
      [WASTE_B]: [{ id: 'treat-b', name: 'Aprovechamiento' }],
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

  describe('lookupByPlate', () => {
    it('normalizes the plate and takes the open trip of the vehicle for today', async () => {
      const { service, repository } = makeService();

      const result = await service.lookupByPlate(ORG, ' abc - 123 ');

      expect(repository.findVehiclesByPlate).toHaveBeenCalledWith(
        ORG,
        'ABC123',
      );
      expect(repository.takeOpenTrip).toHaveBeenCalledWith({
        organizationId: ORG,
        vehicleId: 'veh-1',
        plate: 'ABC123',
        serviceDate: TODAY,
        driverId: 'drv-1',
      });
      expect(result.kind).toBe('TRIP');
    });

    it('rejects an empty plate', async () => {
      const { service } = makeService();

      await expect(service.lookupByPlate(ORG, ' - ')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('throws NotFound when no vehicle has the plate', async () => {
      const { service } = makeService({ vehicles: [] });

      await expect(service.lookupByPlate(ORG, 'XYZ999')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('lists the vehicles when a duplicated plate cannot be disambiguated', async () => {
      const vehicles = [
        { id: 'veh-1', plate: 'ABC-123', name: 'Compactador' },
        { id: 'veh-2', plate: 'ABC 123', name: 'Volqueta' },
      ];
      const { service, repository } = makeService({
        vehicles,
        withPendingWork: ['veh-1', 'veh-2'],
      });

      const result = await service.lookupByPlate(ORG, 'ABC123');

      expect(result).toEqual({ kind: 'MULTIPLE_VEHICLES', vehicles });
      expect(repository.takeOpenTrip).not.toHaveBeenCalled();
    });

    it('picks the only duplicated-plate vehicle that has pending work', async () => {
      const { service, repository } = makeService({
        vehicles: [
          { id: 'veh-1', plate: 'ABC-123', name: null },
          { id: 'veh-2', plate: 'ABC123', name: null },
        ],
        withPendingWork: ['veh-2'],
      });

      await service.lookupByPlate(ORG, 'ABC123');

      expect(repository.takeOpenTrip).toHaveBeenCalledWith(
        expect.objectContaining({ vehicleId: 'veh-2' }),
      );
    });

    it('uses the vehicle chosen by the operator for a duplicated plate', async () => {
      const { service, repository } = makeService({
        vehicles: [
          { id: 'veh-1', plate: 'ABC-123', name: null },
          { id: 'veh-2', plate: 'ABC123', name: null },
        ],
      });

      await service.lookupByPlate(ORG, 'ABC123', 'veh-2');

      expect(repository.findVehicleIdsWithPendingWork).not.toHaveBeenCalled();
      expect(repository.takeOpenTrip).toHaveBeenCalledWith(
        expect.objectContaining({ vehicleId: 'veh-2' }),
      );
      await expect(
        service.lookupByPlate(ORG, 'ABC123', 'veh-9'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('includes the pending services of every driver of the vehicle', async () => {
      const { service, repository } = makeService({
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

      const result = await service.lookupByPlate(ORG, 'ABC123');

      expect(repository.takeOpenTrip).toHaveBeenCalledWith(
        expect.objectContaining({ driverId: null }),
      );
      if (result.kind !== 'TRIP') throw new Error('expected a trip');
      expect(result.detail.services.map((s) => [s.id, s.driverName])).toEqual([
        ['ss-1', 'Ana'],
        ['ss-2', 'Luis'],
      ]);
      expect(result.detail.services[1]).toMatchObject({
        clientName: 'Cliente client-2',
        clientDocumentNumber: 'NIT-client-2',
      });
    });

    it('returns every waste type of a service with its suggested treatments', async () => {
      const { service } = makeService({
        services: [makeScheduledService({ wasteTypeIds: [WASTE_A, WASTE_B] })],
      });

      const result = await service.lookupByPlate(ORG, 'ABC123');

      if (result.kind !== 'TRIP') throw new Error('expected a trip');
      expect(result.detail.services[0].discharges).toEqual([
        expect.objectContaining({
          wasteTypeId: WASTE_A,
          wasteTypeName: 'Orgánico',
          measurementUnitName: 'Kilogramos',
          suggestedTreatments: [{ id: 'treat-a', name: 'Compostaje' }],
        }),
        expect.objectContaining({
          wasteTypeId: WASTE_B,
          suggestedTreatments: [{ id: 'treat-b', name: 'Aprovechamiento' }],
        }),
      ]);
      expect(result.detail.origins).toEqual([
        { id: 'origin-1', name: 'Domiciliario' },
      ]);
      expect(result.detail.trip.serviceDate).toBe('2026-09-28');
    });

    it('throws NotFound when the vehicle has nothing pending today', async () => {
      const { service } = makeService({
        takeOpenTrip: jest.fn().mockResolvedValue(null),
      });

      await expect(service.lookupByPlate(ORG, 'ABC123')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('returns the second trip of the day once the first one is finished', async () => {
      const second = makeTrip({ id: 'trip-2', tripNumber: 2 });
      const { service } = makeService({
        takeOpenTrip: jest.fn().mockResolvedValue(second),
      });

      const result = await service.lookupByPlate(ORG, 'ABC123');

      if (result.kind !== 'TRIP') throw new Error('expected a trip');
      expect(result.detail.trip).toMatchObject({ id: 'trip-2', tripNumber: 2 });
    });
  });

  describe('registerEntry', () => {
    it('registers one entry per service and waste type and takes the disposal site from the scale', async () => {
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
          disposalSiteId: SITE,
          weight: 12000,
          entryAt: NOW,
          memberId: 'member-1',
        }),
      );
      const call = (
        repository.registerEntry.mock.calls as unknown[][]
      )[0][0] as {
        entries: unknown[];
      };
      expect(call.entries).toHaveLength(3);
      expect(call.entries[0]).toEqual({
        scheduledServiceId: 'ss-1',
        clientId: 'client-1',
        generatorName: 'Generador S.A.S.',
        generatorDocument: '900123',
        wasteTypeId: WASTE_A,
        originId: 'origin-1',
        treatmentId: 'treat-a',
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
          disposalSiteId: SITE,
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
          disposalSiteId: SITE,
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

    it('rejects an unknown origin', async () => {
      const { service } = makeService();

      await expect(
        service.registerEntry(
          ORG,
          'trip-1',
          baseEntry([entry('ss-1', WASTE_A, { originId: 'origin-x' })]),
          'user-1',
        ),
      ).rejects.toThrow('Selecciona un origen válido');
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
        disposalSiteId: SITE,
        entryScaleId: SCALE,
        entryWeight: 12000.5,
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
            treatmentId: 'treat-a',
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
        organizationId: ORG,
        scaleId: SCALE,
        weight: 8000.25,
        netWeight: 4000.25,
        exitAt: NOW,
        memberId: 'member-1',
        observations: 'Sin novedad',
      });
      expect(auditLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'disposalTrip.exitRegistered' }),
      );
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

    it('rejects a scale of another disposal site', async () => {
      const { service } = makeService({
        trip: inPlant(),
        scale: {
          id: SCALE,
          disposalSiteId: 'site-2',
          maxCapacity: null,
          active: true,
        },
      });

      await expect(
        service.registerExit(
          ORG,
          'trip-1',
          { scaleId: SCALE, weight: 8000 },
          'user-1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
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
        status: undefined,
        plate: 'abc-1',
      });
    });

    it('labels each entry with the client name of the organization directory', async () => {
      const { service, repository, clientDirectory } = makeService();
      const baseEntry = {
        organizationId: ORG,
        tripId: 'trip-1',
        generatorDocument: null,
        wasteTypeId: WASTE_A,
        originId: 'origin-1',
        treatmentId: 'treat-a',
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
    });
  });
});
