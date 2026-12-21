import { unlink } from 'fs/promises';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { ScheduledServiceStatus, StartRoute } from '@repo/shared';
import {
  DEFAULT_DRIVER_APP_SETTINGS,
  DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE,
  DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE,
  DRIVER_SERVICE_STALE_STATUS_MESSAGE,
  LEGACY_DRIVER_APP_SETTINGS,
  WASTE_REQUEST_CATALOG_CODES,
  driverAdvanceServiceSchema,
  startRouteSchema,
  type DriverAppSettings,
} from '@repo/shared';
import type { FixedRoute } from '../../fixed-routes/domain/entities/fixed-route.entity';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';
import type {
  CompleteWithResultInput,
  ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import { VehicleDocumentsService } from '../../vehicles/application/vehicle-documents.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import type { VehicleRepositoryPort } from '../../vehicles/domain/ports/vehicle.repository.port';
import { bogotaToday } from '../domain/driver-kpis';
import {
  ROUTE_ALREADY_STARTED_MESSAGE,
  ROUTE_NOT_TODAY_MESSAGE,
  weekdayCodeOf,
} from '../domain/driver-routes';
import {
  RouteDepartureAlreadyExistsError,
  type RouteDeparture,
  type StartRouteDepartureInput,
} from '../domain/ports/route-departure.repository.port';
import { DriverPortalService } from './driver-portal.service';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';
import { invalidateOrganizationSettings } from '../../../../lib/organization-settings';

jest.mock('fs/promises', () => ({
  ...jest.requireActual<typeof import('fs/promises')>('fs/promises'),
  unlink: jest.fn(() => Promise.resolve()),
}));

const unlinkMock = jest.mocked(unlink);

const WASTE_TYPES = [{ id: 'wt-1', code: 'PEL', name: 'Peligrosos' }];

const CATALOG_PARAMETERS = [
  {
    id: 'mu-kg',
    code: 'KG',
    name: 'Kilogramo',
    typeCode: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
  },
];

type ParameterFindManyArgs = {
  where: { id?: { in: string[] }; parameterType?: { code: string } };
};

function findCatalogParameters({ where }: ParameterFindManyArgs) {
  return Promise.resolve(
    CATALOG_PARAMETERS.filter(
      (p) =>
        (!where.id || where.id.in.includes(p.id)) &&
        (!where.parameterType || where.parameterType.code === p.typeCode),
    ).map(({ id, code, name }) => ({ id, code, name })),
  );
}

const ORG = 'org-1';
const DRIVER = {
  id: 'driver-1',
  organizationId: ORG,
  name: 'Ana',
  email: 'a@x.co',
  phone: null,
};
const STAGE_FIELD: Partial<
  Record<ScheduledServiceStatus, keyof ScheduledService>
> = {
  CONFIRMADO: 'confirmedAt',
  EN_RUTA: 'startedAt',
  RECOLECTANDO: 'arrivedAt',
};

function makeService(
  overrides: Partial<ScheduledService> = {},
): ScheduledService {
  return {
    id: 's-1',
    organizationId: ORG,
    sourceType: 'AD_HOC',
    status: 'PROGRAMADO',
    priority: 'MEDIA',
    fixedRouteId: null,
    fixedRouteStopId: null,
    vehicleId: 'v-1',
    clientId: null,
    driverId: DRIVER.id,
    serviceDate: bogotaToday(new Date()),
    pickupTime: '08:00',
    driverName: null,
    label: null,
    estimatedLoad: null,
    serviceNumber: 'SV-1',
    notificationEmail: null,
    notificationSentAt: null,
    externalRequestId: null,
    confirmedAt: null,
    startedAt: null,
    arrivedAt: null,
    completedAt: null,
    completedByDriverId: null,
    createdAt: new Date(),
    result: null,
    crew: [],
    wasteTypes: [],
    ...overrides,
  };
}

function makeRepo(initial: ScheduledService[]) {
  const store = new Map(initial.map((s) => [s.id, { ...s }]));
  const repo = {
    findById: jest.fn((id: string) => Promise.resolve(store.get(id) ?? null)),
    findForDriverOnDate: jest.fn(() => Promise.resolve([...store.values()])),
    findForDriverAwaitingDisposal: jest.fn(() => Promise.resolve([])),
    findDriverUpcomingAdHoc: jest.fn(() =>
      Promise.resolve([...store.values()]),
    ),
    advanceStatus: jest.fn(
      (
        id: string,
        from: ScheduledServiceStatus,
        to: ScheduledServiceStatus,
        at: Date,
      ) => {
        const row = store.get(id);
        if (!row || row.status !== from) return Promise.resolve(null);
        row.status = to;
        const field = STAGE_FIELD[to];
        if (field) (row as Record<string, unknown>)[field] = at;
        return Promise.resolve({ ...row });
      },
    ),
    completeWithResult: jest.fn((input: CompleteWithResultInput) => {
      const row = store.get(input.id);
      if (!row || row.status !== 'RECOLECTANDO') return Promise.resolve(null);
      row.status = input.status;
      row.completedAt = input.completedAt;
      row.completedByDriverId = input.driverId;
      row.result = {
        id: 'r-1',
        organizationId: ORG,
        scheduledServiceId: row.id,
        executionResult: 'EJECUTADO',
        servicesAttendedCount: 1,
        manifestNumber: input.manifestNumber,
        receivedByName: input.receivedByName ?? null,
        receivedByDocument: input.receivedByDocument ?? null,
        recordedAt: new Date(),
        recordedByMemberId: null,
        createdAt: new Date(),
        discharges: input.discharges.map((d, i) => ({
          id: `d-${i}`,
          consecutive: i + 1,
          ...d,
        })),
        photos: input.photos.map((p, i) => ({
          id: `p-${i}`,
          position: i,
          ...p,
        })),
        signature: input.signature
          ? { id: 'sig-1', position: 0, ...input.signature }
          : null,
      };
      return Promise.resolve({ ...row });
    }),
  };
  return { repo, store };
}

type BuildOptions = {
  routes?: FixedRoute[];
  vehicles?: Vehicle[];
  departures?: RouteDeparture[];
  vehicleRequiresWeighing?: boolean;
  disposalTrips?: { ensureOpenTripSafely: jest.Mock };
  modules?: string[];
  serviceCompletion?: { onServicesCompleted: jest.Mock };
  driverApp?: DriverAppSettings;
  clientWasteTypes?: {
    findAllowedWasteTypes: jest.Mock;
    describeRejection?: jest.Mock;
  };
};

function makeDepartures(
  store: Map<string, ScheduledService>,
  initial: RouteDeparture[],
) {
  const rows = [...initial];
  const departures = {
    rows,
    findForRoutesOnDate: jest.fn((ids: string[], date: Date) =>
      Promise.resolve(
        rows.filter(
          (d) =>
            ids.includes(d.fixedRouteId) &&
            d.serviceDate.getTime() === date.getTime(),
        ),
      ),
    ),
    startRoute: jest.fn((input: StartRouteDepartureInput) => {
      if (
        rows.some(
          (d) =>
            d.fixedRouteId === input.fixedRouteId &&
            d.serviceDate.getTime() === input.serviceDate.getTime(),
        )
      ) {
        return Promise.reject(new RouteDepartureAlreadyExistsError());
      }
      const { serviceIdsToConfirm, ...data } = input;
      const departure: RouteDeparture = {
        ...data,
        id: `dep-${rows.length + 1}`,
        createdAt: new Date(),
      };
      rows.push(departure);
      for (const id of serviceIdsToConfirm) {
        const row = store.get(id);
        if (row && row.status === 'PROGRAMADO') {
          row.status = 'CONFIRMADO';
          row.confirmedAt = input.departedAt;
        }
      }
      return Promise.resolve(departure);
    }),
  };
  return departures;
}

function build(initial: ScheduledService[], options: BuildOptions = {}) {
  invalidateOrganizationModules(ORG);
  invalidateOrganizationSettings(ORG);
  const { repo, store } = makeRepo(initial);
  const departures = makeDepartures(store, options.departures ?? []);
  const vehicleDepartures = {
    findForVehiclesOnDate: jest.fn((ids: string[]) =>
      Promise.resolve(
        ids.map((vehicleId) => ({
          vehicleId,
          departedAt: new Date(),
          source: 'VEHICULO',
          checklist: {
            documents: true,
            maintenance: true,
            fuel: true,
            safetyKit: true,
          },
        })),
      ),
    ),
    create: jest.fn(),
  };
  const vehicleRepo = {
    findById: jest.fn((id: string) =>
      Promise.resolve(
        (options.vehicles ?? []).find((v) => v.id === id) ?? null,
      ),
    ),
    setDocument: jest.fn(),
    removeDocument: jest.fn(),
  };
  const fileStorage = { resolvePath: jest.fn((p: string) => `/uploads/${p}`) };
  const vehicleCatalogItems = [
    {
      code: 'SOAT',
      label: 'SOAT',
      active: true,
      required: true,
      requiresExpiry: true,
    },
    {
      code: 'TECNOMECANICA',
      label: 'Revisión técnico-mecánica',
      active: true,
      required: true,
      requiresExpiry: true,
    },
    {
      code: 'POLIZA_AMBIENTAL',
      label: 'Póliza ambiental',
      active: true,
      required: true,
      requiresExpiry: true,
    },
  ];
  const vehicleCatalog = {
    findActive: jest.fn().mockResolvedValue(vehicleCatalogItems),
    findAll: jest.fn().mockResolvedValue(vehicleCatalogItems),
  };
  const vehicleDocuments = new VehicleDocumentsService(
    vehicleRepo as unknown as VehicleRepositoryPort,
    fileStorage as never,
    vehicleCatalog as never,
  );
  const materializeForDate = jest.fn();
  const prisma = {
    driver: { findFirst: jest.fn().mockResolvedValue(DRIVER) },
    vehicleAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    parameter: {
      findMany: jest.fn(findCatalogParameters),
    },
    itemType: {
      findMany: jest.fn(({ where }: { where: { id?: { in: string[] } } }) =>
        Promise.resolve(
          WASTE_TYPES.filter((w) => !where.id || where.id.in.includes(w.id)),
        ),
      ),
    },
    nodo: { findMany: jest.fn().mockResolvedValue([]) },
    routeException: { findMany: jest.fn().mockResolvedValue([]) },
    vehicle: {
      findMany: jest.fn().mockResolvedValue([{ id: 'v-1', plate: 'ABC123' }]),
      findUnique: jest.fn().mockResolvedValue({
        plate: 'ABC123',
        requiresExitWeighing: options.vehicleRequiresWeighing ?? true,
        tareWeight: null,
      }),
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: 'v-1', plate: 'ABC123', name: 'Camión 1' }),
    },
    weighingEntry: { findFirst: jest.fn().mockResolvedValue(null) },
    weighing: { findFirst: jest.fn().mockResolvedValue(null) },
    location: { findMany: jest.fn().mockResolvedValue([]) },
    order: { findMany: jest.fn().mockResolvedValue([]) },
    organizationModule: {
      findMany: jest.fn().mockResolvedValue(
        (options.modules ?? ['TMS_CORE', 'WEIGHING']).map((module) => ({
          module,
        })),
      ),
    },
    organizationSetting: {
      findUnique: jest.fn().mockResolvedValue({
        config: options.driverApp ?? LEGACY_DRIVER_APP_SETTINGS,
      }),
    },
  };
  const service = new DriverPortalService(
    prisma as never,
    { materializeForDate } as never,
    {
      locateServices: jest.fn().mockResolvedValue({ candidates: [] }),
      locateRouteStops: jest.fn().mockResolvedValue({
        locations: new Map(),
        addresses: new Map(),
        clientNames: new Map(),
      }),
    } as never,
    {
      findAll: jest.fn().mockResolvedValue(options.routes ?? []),
      findById: jest.fn(),
    } as never,
    repo as unknown as ScheduledServiceRepositoryPort,
    fileStorage as never,
    departures,
    vehicleDepartures as never,
    vehicleDocuments,
    undefined,
    undefined,
    options.disposalTrips as never,
    options.clientWasteTypes as never,
    undefined,
    undefined,
    undefined,
    options.serviceCompletion as never,
  );
  return {
    service,
    repo,
    store,
    departures,
    vehicleDepartures,
    vehicleRepo,
    materializeForDate,
    prisma,
  };
}

const photo = {
  filename: 'photo.jpg',
  mimetype: 'image/jpeg',
  path: '/uploads/photo.jpg',
} as Express.Multer.File;
const validInput = {
  manifestNumber: 'MAN-001',
  discharges: [
    { wasteTypeId: 'wt-1', quantity: 12, measurementUnitId: 'mu-kg' },
  ],
};

beforeEach(() => {
  unlinkMock.mockClear();
});

describe('DriverPortalService stages', () => {
  it('runs the full sequence up to EJECUTADO', async () => {
    const { service, store } = build([makeService()], {
      vehicleRequiresWeighing: false,
    });

    expect(
      (await service.advanceService('u', 's-1', { from: 'PROGRAMADO' })).status,
    ).toBe('CONFIRMADO');
    expect(
      (await service.advanceService('u', 's-1', { from: 'CONFIRMADO' })).status,
    ).toBe('EN_RUTA');
    expect(
      (await service.advanceService('u', 's-1', { from: 'EN_RUTA' })).status,
    ).toBe('RECOLECTANDO');
    const detail = await service.recordCollection('u', 's-1', validInput, [
      photo,
    ]);

    expect(detail.status).toBe('PENDIENTE_INGRESO');
    expect(detail.completedAt).not.toBeNull();
    expect(detail.confirmedAt).not.toBeNull();
    expect(detail.arrivedAt).not.toBeNull();
    expect(store.get('s-1')?.result?.manifestNumber).toBe('MAN-001');
    expect(detail.collection).toEqual({
      manifestNumber: 'MAN-001',
      receivedByName: null,
      receivedByDocument: null,
      signature: null,
      photos: [{ id: 'p-0', mimeType: 'image/jpeg' }],
      discharges: [
        {
          wasteTypeId: 'wt-1',
          wasteTypeName: 'Peligrosos',
          quantity: 12,
          measurementUnitId: 'mu-kg',
          measurementUnitName: 'Kilogramo',
        },
      ],
    });
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('cannot skip stages: PROGRAMADO cannot reach RECOLECTANDO', async () => {
    const { service, repo } = build([makeService()]);
    await service.advanceService('u', 's-1', { from: 'PROGRAMADO' });
    expect(repo.advanceStatus).toHaveBeenCalledWith(
      's-1',
      'PROGRAMADO',
      'CONFIRMADO',
      expect.any(Date),
      DRIVER.id,
      [],
    );
    await expect(
      service.recordCollection('u', 's-1', validInput, [photo]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.completeWithResult).not.toHaveBeenCalled();
  });

  it('rejects a retried advance with a stale from status without changing state', async () => {
    const { service, repo, store } = build([makeService()]);
    await service.advanceService('u', 's-1', { from: 'PROGRAMADO' });
    expect(store.get('s-1')?.status).toBe('CONFIRMADO');

    await expect(
      service.advanceService('u', 's-1', { from: 'PROGRAMADO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store.get('s-1')?.status).toBe('CONFIRMADO');
    expect(repo.advanceStatus).toHaveBeenCalledTimes(1);
  });

  it('cannot go back or advance past the last stage', async () => {
    const { service, store } = build([makeService({ status: 'RECOLECTANDO' })]);
    await expect(
      service.advanceService('u', 's-1', { from: 'RECOLECTANDO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store.get('s-1')?.status).toBe('RECOLECTANDO');

    store.get('s-1')!.status = 'EJECUTADO';
    await expect(
      service.advanceService('u', 's-1', { from: 'EJECUTADO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store.get('s-1')?.status).toBe('EJECUTADO');
  });

  it('never advances a service pending scale entry', async () => {
    const { service, repo, store } = build([
      makeService({ status: 'PENDIENTE_INGRESO', completedAt: new Date() }),
    ]);
    expect(
      driverAdvanceServiceSchema.safeParse({ from: 'PENDIENTE_INGRESO' })
        .success,
    ).toBe(true);

    await expect(
      service.advanceService('u', 's-1', { from: 'PENDIENTE_INGRESO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store.get('s-1')?.status).toBe('PENDIENTE_INGRESO');
    expect(repo.advanceStatus).not.toHaveBeenCalled();
  });

  it('reports a stale status when the service is already pending scale entry', async () => {
    const { service, repo } = build([
      makeService({ status: 'PENDIENTE_INGRESO', completedAt: new Date() }),
    ]);

    await expect(
      service.advanceService('u', 's-1', { from: 'RECOLECTANDO' }),
    ).rejects.toThrow(DRIVER_SERVICE_STALE_STATUS_MESSAGE);
    expect(repo.advanceStatus).not.toHaveBeenCalled();
  });

  it('rejects starting the route while another service is active', async () => {
    const { service, store } = build([
      makeService({ id: 's-1', status: 'CONFIRMADO' }),
      makeService({ id: 's-2', status: 'RECOLECTANDO' }),
    ]);
    await expect(
      service.advanceService('u', 's-1', { from: 'CONFIRMADO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(store.get('s-1')?.status).toBe('CONFIRMADO');
  });

  describe('recordCollection', () => {
    it('rejects recording again a service pending scale entry', async () => {
      const { service, repo } = build([
        makeService({ status: 'PENDIENTE_INGRESO', completedAt: new Date() }),
      ]);
      await expect(
        service.recordCollection('u', 's-1', validInput, [photo]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
    });

    it('rejects outside RECOLECTANDO', async () => {
      const { service } = build([makeService({ status: 'EN_RUTA' })]);
      await expect(
        service.recordCollection('u', 's-1', validInput, [photo]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('rejects without photos', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      await expect(
        service.recordCollection('u', 's-1', validInput, undefined),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
    });

    it('accepts several evidences including webp', async () => {
      const { service, repo } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { vehicleRequiresWeighing: false },
      );
      const evidences = [
        photo,
        {
          ...photo,
          filename: 'b.webp',
          mimetype: 'image/webp',
          path: '/uploads/b.webp',
        },
        {
          ...photo,
          filename: 'c.png',
          mimetype: 'image/png',
          path: '/uploads/c.png',
        },
      ] as Express.Multer.File[];

      const detail = await service.recordCollection(
        'u',
        's-1',
        validInput,
        evidences,
      );

      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({
          photos: [
            { storagePath: 'photo.jpg', mimeType: 'image/jpeg' },
            { storagePath: 'b.webp', mimeType: 'image/webp' },
            { storagePath: 'c.png', mimeType: 'image/png' },
          ],
        }),
      );
      expect(detail.collection?.photos).toHaveLength(3);
      expect(unlinkMock).not.toHaveBeenCalled();
    });

    it('rejects more than five evidences and deletes every upload', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      const evidences = Array.from({ length: 6 }, (_, i) => ({
        ...photo,
        filename: `p${i}.jpg`,
        path: `/uploads/p${i}.jpg`,
      })) as Express.Multer.File[];

      await expect(
        service.recordCollection('u', 's-1', validInput, evidences),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(unlinkMock).toHaveBeenCalledTimes(6);
    });

    it('rejects a disallowed type and deletes every upload', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      const pdf = {
        ...photo,
        filename: 'x.pdf',
        mimetype: 'application/pdf',
        path: '/uploads/x.pdf',
      } as Express.Multer.File;

      await expect(
        service.recordCollection('u', 's-1', validInput, [photo, pdf]),
      ).rejects.toThrow('Las evidencias deben ser imágenes JPG, PNG o WebP.');
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
      expect(unlinkMock).toHaveBeenCalledWith(pdf.path);
    });

    it('rejects without manifest', async () => {
      const { service } = build([makeService({ status: 'RECOLECTANDO' })]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          { ...validInput, manifestNumber: '  ' },
          [photo],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects without discharges', async () => {
      const { service } = build([makeService({ status: 'RECOLECTANDO' })]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          { ...validInput, discharges: [] },
          [photo],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects malformed discharges JSON and deletes the uploaded photo', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          { ...validInput, discharges: '[{' },
          [photo],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('accepts discharges sent as a JSON string', async () => {
      const { service } = build([makeService({ status: 'RECOLECTANDO' })], {
        vehicleRequiresWeighing: false,
      });
      const detail = await service.recordCollection(
        'u',
        's-1',
        { ...validInput, discharges: JSON.stringify(validInput.discharges) },
        [photo],
      );
      expect(detail.status).toBe('PENDIENTE_INGRESO');
    });

    it('rejects a wasteTypeId outside the organization catalog', async () => {
      const { service, repo, store } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          {
            ...validInput,
            discharges: [
              { wasteTypeId: 'wt-x', quantity: 3, measurementUnitId: 'mu-kg' },
            ],
          },
          [photo],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(store.get('s-1')?.status).toBe('RECOLECTANDO');
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('uses producto wording when the organization has no waste module', async () => {
      const { service } = build([makeService({ status: 'RECOLECTANDO' })], {
        modules: ['TMS_CORE'],
      });
      await expect(
        service.recordCollection(
          'u',
          's-1',
          {
            ...validInput,
            discharges: [
              { wasteTypeId: 'wt-x', quantity: 3, measurementUnitId: 'mu-kg' },
            ],
          },
          [photo],
        ),
      ).rejects.toThrow(
        'Uno o más productos no son válidos para tu organización.',
      );
    });

    it('rejects a duplicated wasteTypeId', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          {
            ...validInput,
            discharges: [
              { wasteTypeId: 'wt-1', quantity: 3, measurementUnitId: 'mu-kg' },
              { wasteTypeId: 'wt-1', quantity: 4, measurementUnitId: 'mu-kg' },
            ],
          },
          [photo],
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('rejects a discharge without measurement unit via the schema', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      await expect(
        service.recordCollection(
          'u',
          's-1',
          {
            ...validInput,
            discharges: JSON.stringify([{ wasteTypeId: 'wt-1', quantity: 3 }]),
          },
          [photo],
        ),
      ).rejects.toThrow(DRIVER_COLLECTION_UNIT_REQUIRED_MESSAGE);
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('rejects a measurementUnitId outside the organization catalog', async () => {
      const { service, repo, store } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      const attempt = service.recordCollection(
        'u',
        's-1',
        {
          ...validInput,
          discharges: [
            { wasteTypeId: 'wt-1', quantity: 3, measurementUnitId: 'wt-1' },
          ],
        },
        [photo],
      );
      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(attempt).rejects.toThrow(
        'Una o más unidades de medida no son válidas para tu organización.',
      );
      expect(repo.completeWithResult).not.toHaveBeenCalled();
      expect(store.get('s-1')?.status).toBe('RECOLECTANDO');
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('opens a scale trip and leaves the service pending entry with WEIGHING', async () => {
      const disposalTrips = { ensureOpenTripSafely: jest.fn() };
      const serviceCompletion = { onServicesCompleted: jest.fn() };
      const { service, repo } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { disposalTrips, serviceCompletion },
      );

      await service.recordCollection('u', 's-1', validInput, [photo]);

      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PENDIENTE_INGRESO' }),
      );
      expect(disposalTrips.ensureOpenTripSafely).toHaveBeenCalled();
      expect(serviceCompletion.onServicesCompleted).not.toHaveBeenCalled();
    });

    it('completes the service and notifies its order without WEIGHING', async () => {
      const disposalTrips = { ensureOpenTripSafely: jest.fn() };
      const serviceCompletion = {
        onServicesCompleted: jest.fn().mockResolvedValue(undefined),
      };
      const { service, repo, store } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { disposalTrips, serviceCompletion, modules: ['TMS_CORE'] },
      );

      await service.recordCollection('u', 's-1', validInput, [photo]);

      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'EJECUTADO' }),
      );
      expect(store.get('s-1')?.status).toBe('EJECUTADO');
      expect(disposalTrips.ensureOpenTripSafely).not.toHaveBeenCalled();
      expect(serviceCompletion.onServicesCompleted).toHaveBeenCalledWith({
        organizationId: ORG,
        serviceIds: ['s-1'],
        tripId: null,
        ticketNumber: null,
        reason: 'REGISTRO_CONDUCTOR',
      });
    });

    it('persists the measurement unit and returns its name', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      const detail = await service.recordCollection(
        'u',
        's-1',
        { ...validInput, discharges: JSON.stringify(validInput.discharges) },
        [photo],
      );
      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({
          discharges: [
            { wasteTypeId: 'wt-1', quantity: 12, measurementUnitId: 'mu-kg' },
          ],
        }),
      );
      expect(detail.collection?.discharges).toEqual([
        expect.objectContaining({
          measurementUnitId: 'mu-kg',
          measurementUnitName: 'Kilogramo',
        }),
      ]);
    });

    it('returns null unit fields for legacy discharges without unit', async () => {
      const { service, store } = build([makeService({ status: 'EJECUTADO' })]);
      store.get('s-1')!.result = {
        id: 'r-1',
        organizationId: ORG,
        scheduledServiceId: 's-1',
        executionResult: 'EJECUTADO',
        servicesAttendedCount: 1,
        manifestNumber: 'MAN-OLD',
        receivedByName: null,
        receivedByDocument: null,
        signature: null,
        recordedAt: new Date(),
        recordedByMemberId: null,
        createdAt: new Date(),
        photos: [],
        discharges: [
          {
            id: 'd-0',
            consecutive: 1,
            wasteTypeId: 'wt-1',
            quantity: 5,
            measurementUnitId: null,
          },
        ],
      };
      const detail = await service.getServiceDetail('u', 's-1');
      expect(detail.collection?.discharges).toEqual([
        {
          wasteTypeId: 'wt-1',
          wasteTypeName: 'Peligrosos',
          quantity: 5,
          measurementUnitId: null,
          measurementUnitName: null,
        },
      ]);
    });

    it('keeps the photo when getServiceDetail fails after the service was completed', async () => {
      const { service, repo, store } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { vehicleRequiresWeighing: false },
      );
      jest
        .spyOn(service, 'getServiceDetail')
        .mockRejectedValueOnce(new Error('detail failed'));
      await expect(
        service.recordCollection('u', 's-1', validInput, [photo]),
      ).rejects.toThrow('detail failed');
      expect(repo.completeWithResult).toHaveBeenCalledTimes(1);
      expect(store.get('s-1')?.status).toBe('PENDIENTE_INGRESO');
      expect(unlinkMock).not.toHaveBeenCalled();
    });

    it('deletes the photo when completeWithResult returns null', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      repo.completeWithResult.mockResolvedValueOnce(null);
      await expect(
        service.recordCollection('u', 's-1', validInput, [photo]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });

    it('deletes the photo when completeWithResult throws', async () => {
      const { service, repo } = build([
        makeService({ status: 'RECOLECTANDO' }),
      ]);
      repo.completeWithResult.mockRejectedValueOnce(new Error('tx failed'));
      await expect(
        service.recordCollection('u', 's-1', validInput, [photo]),
      ).rejects.toThrow('tx failed');
      expect(unlinkMock).toHaveBeenCalledWith(photo.path);
    });
  });

  describe('recordCollection with scale weighing', () => {
    it('leaves the service pending scale entry when the vehicle requires weighing', async () => {
      const { service, repo, store } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { vehicleRequiresWeighing: true },
      );

      const detail = await service.recordCollection('u', 's-1', validInput, [
        photo,
      ]);

      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'PENDIENTE_INGRESO',
          driverId: DRIVER.id,
        }),
      );
      expect(detail.status).toBe('PENDIENTE_INGRESO');
      expect(detail.completedAt).not.toBeNull();
      expect(detail.entryAt).toBeNull();
      expect(store.get('s-1')?.completedByDriverId).toBe(DRIVER.id);
    });

    it('leaves the service pending scale entry when the vehicle does not require exit weighing', async () => {
      const { service, repo } = build(
        [makeService({ status: 'RECOLECTANDO' })],
        { vehicleRequiresWeighing: false },
      );

      const detail = await service.recordCollection('u', 's-1', validInput, [
        photo,
      ]);

      expect(repo.completeWithResult).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PENDIENTE_INGRESO' }),
      );
      expect(detail.status).toBe('PENDIENTE_INGRESO');
    });
  });

  describe('getServiceDetail entryAt', () => {
    it('returns the scale entry time of the trip for a service executed at the scale', async () => {
      const entryAt = new Date('2026-09-28T17:30:00.000Z');
      const { service, prisma } = build([
        makeService({ status: 'EJECUTADO', completedAt: new Date() }),
      ]);
      prisma.weighingEntry.findFirst.mockResolvedValueOnce({
        trip: { entryAt },
      });

      const detail = await service.getServiceDetail('u', 's-1');

      expect(prisma.weighingEntry.findFirst).toHaveBeenCalledWith({
        where: { organizationId: ORG, scheduledServiceId: 's-1' },
        select: { trip: { select: { entryAt: true } } },
      });
      expect(detail.entryAt).toBe(entryAt.toISOString());
    });

    it('does not look for a scale entry while the service is pending', async () => {
      const { service, prisma } = build([
        makeService({ status: 'PENDIENTE_INGRESO', completedAt: new Date() }),
      ]);

      const detail = await service.getServiceDetail('u', 's-1');

      expect(detail.entryAt).toBeNull();
      expect(prisma.weighingEntry.findFirst).not.toHaveBeenCalled();
    });
  });

  it('returns 404 for a service owned by someone else', async () => {
    const { service } = build([makeService({ driverId: 'other-driver' })]);
    await expect(
      service.advanceService('u', 's-1', { from: 'PROGRAMADO' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.recordCollection('u', 's-1', validInput, [photo]),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

const TODAY = bogotaToday(new Date());
const TODAY_CODE = weekdayCodeOf(TODAY);
const OTHER_DAY_CODE = weekdayCodeOf(
  new Date(TODAY.getTime() + 24 * 60 * 60 * 1000),
);

function makeRoute(overrides: Partial<FixedRoute> = {}): FixedRoute {
  return {
    id: 'route-1',
    organizationId: ORG,
    vehicleId: 'v-1',
    driverId: DRIVER.id,
    disposalSiteId: null,
    zoneId: null,
    name: 'Ruta Norte',
    weekdays: [TODAY_CODE],
    startDate: null,
    endDate: null,
    isActive: true,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    stops: [],
    crew: [
      {
        id: 'crew-1',
        fixedRouteId: 'route-1',
        name: 'Luis',
        documentNumber: '123',
        role: 'Ayudante',
        email: null,
      },
    ],
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'v-1',
    organizationId: ORG,
    clientId: null,
    plate: 'ABC123',
    internalCode: null,
    kind: 'VEHICLE',
    usageUnit: 'KILOMETERS',
    capacityKg: null,
    capacityM3: null,
    name: 'Camión 1',
    codigoRunt: null,
    vehicleTypeId: null,
    axleConfigurationId: null,
    axleConfiguration: null,
    isActive: true,
    requiresExitWeighing: true,
    tareWeight: null,
    documents: {
      SOAT: {
        storagePath: 'soat.pdf',
        fileName: 'soat.pdf',
        mimeType: 'application/pdf',
        expiresAt: '2099-01-01',
        uploadedAt: '2026-01-01T00:00:00.000Z',
        uploadedBy: 'DRIVER',
        uploadedByUserId: 'u',
      },
    },
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeDeparture(
  overrides: Partial<RouteDeparture> = {},
): RouteDeparture {
  return {
    id: 'dep-0',
    organizationId: ORG,
    fixedRouteId: 'route-1',
    vehicleId: 'v-1',
    driverId: DRIVER.id,
    serviceDate: TODAY,
    departedAt: new Date(),
    lat: null,
    lng: null,
    crew: [],
    checklist: {
      documents: true,
      maintenance: true,
      fuel: true,
      safetyKit: true,
    },
    createdAt: new Date(),
    ...overrides,
  };
}

const ANY_STRING: unknown = expect.any(String);
const ANY_DATE: unknown = expect.any(Date);

const startInput: StartRoute = {
  crewConfirmed: true,
  checklist: {
    documents: true,
    maintenance: true,
    fuel: true,
    safetyKit: true,
  },
  lat: 4.65,
  lng: -74.05,
};

describe('DriverPortalService.recordCollection weighing trip', () => {
  it('creates the open disposal trip when the vehicle must go through the scale', async () => {
    const disposalTrips = { ensureOpenTripSafely: jest.fn() };
    const { service } = build([makeService({ status: 'RECOLECTANDO' })], {
      disposalTrips,
    });

    const detail = await service.recordCollection('u', 's-1', validInput, [
      photo,
    ]);

    expect(detail.status).toBe('PENDIENTE_INGRESO');
    expect(disposalTrips.ensureOpenTripSafely).toHaveBeenCalledWith(ORG, 'v-1');
  });

  it('creates a trip also for a vehicle without exit weighing', async () => {
    const disposalTrips = { ensureOpenTripSafely: jest.fn() };
    const { service } = build([makeService({ status: 'RECOLECTANDO' })], {
      vehicleRequiresWeighing: false,
      disposalTrips,
    });

    const detail = await service.recordCollection('u', 's-1', validInput, [
      photo,
    ]);

    expect(detail.status).toBe('PENDIENTE_INGRESO');
    expect(disposalTrips.ensureOpenTripSafely).toHaveBeenCalledWith(ORG, 'v-1');
  });

  it('does not create a trip when the service was no longer being collected', async () => {
    const disposalTrips = { ensureOpenTripSafely: jest.fn() };
    const { service, repo } = build([makeService({ status: 'RECOLECTANDO' })], {
      disposalTrips,
    });
    repo.completeWithResult.mockResolvedValueOnce(null);

    await expect(
      service.recordCollection('u', 's-1', validInput, [photo]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(disposalTrips.ensureOpenTripSafely).not.toHaveBeenCalled();
  });
});

describe('DriverPortalService.getProfile', () => {
  it('counts services pending scale entry as completed in the daily KPIs', async () => {
    const completedAt = new Date();
    const { service, prisma } = build([
      makeService({ id: 's-1', status: 'PENDIENTE_INGRESO', completedAt }),
      makeService({ id: 's-2', status: 'EJECUTADO', completedAt }),
      makeService({ id: 's-3', status: 'RECOLECTANDO' }),
    ]);
    Object.assign(prisma, {
      organization: { findUnique: jest.fn().mockResolvedValue(null) },
      organizationModule: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { module: 'TMS_CORE' },
            { module: 'WEIGHING' },
            { module: 'WASTE' },
          ]),
      },
    });
    const locateServices = jest.fn().mockResolvedValue({ candidates: [] });
    Object.assign(service['plannedRouteService'], { locateServices });

    const profile = await service.getProfile('u');

    expect(profile.kpis).toMatchObject({ assigned: 3, completed: 2 });
    expect(profile.organization.wasteEnabled).toBe(true);
    expect(profile.organization.modules).toEqual([
      'TMS_CORE',
      'WEIGHING',
      'WASTE',
    ]);
    expect(locateServices).toHaveBeenCalledWith(ORG, [
      expect.objectContaining({ id: 's-1' }),
      expect.objectContaining({ id: 's-2' }),
    ]);
  });

  it('returns the enabled modules and wasteEnabled false without WASTE', async () => {
    const { service, prisma } = build([], {
      modules: ['TMS_CORE', 'WEIGHING'],
    });
    Object.assign(prisma, {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: ORG,
          name: 'Empresa genérica',
          logo: null,
          metadata: null,
        }),
      },
    });

    const profile = await service.getProfile('u');

    expect(profile.organization.modules).toEqual(['TMS_CORE', 'WEIGHING']);
    expect(profile.organization.wasteEnabled).toBe(false);
  });
});

describe('DriverPortalService.getUpcomingAdHocServices', () => {
  it('asks the repository for ad hoc services from today for the driver scope', async () => {
    const { service, repo } = build([
      makeService({ id: 's-1', sourceType: 'AD_HOC', fixedRouteId: null }),
    ]);

    const items = await service.getUpcomingAdHocServices('u');

    expect(repo.findDriverUpcomingAdHoc).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG }),
      bogotaToday(new Date()),
    );
    expect(items).toEqual([
      expect.objectContaining({ id: 's-1', sourceType: 'AD_HOC' }),
    ]);
  });
});

describe('DriverPortalService.getDisposal', () => {
  const SITE = {
    id: 'site-1',
    name: 'Parque Ambiental',
    address: 'Km 5',
    schedule: '6:00 - 18:00',
    lat: 4.6,
    lng: -74.1,
  };

  it('rejects disposal and unload without the weighing module', async () => {
    const { service } = build([], { modules: ['TMS_CORE'] });

    await expect(service.getDisposal('u')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.confirmUnload('u', 'trip-1', {}),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns NONE while the driver still has open services today', async () => {
    const { service } = build([
      makeService({
        id: 's-1',
        status: 'PENDIENTE_INGRESO',
        completedAt: new Date(),
      }),
      makeService({ id: 's-2', status: 'CONFIRMADO' }),
    ]);

    await expect(service.getDisposal('u')).resolves.toEqual({
      status: 'NONE',
    });
  });

  it('tells the driver to go to the disposal sites once every service is pending scale entry', async () => {
    const { service, prisma } = build(
      [
        makeService({
          id: 's-1',
          status: 'PENDIENTE_INGRESO',
          fixedRouteId: 'route-1',
          completedAt: new Date('2026-09-28T13:00:00.000Z'),
        }),
        makeService({
          id: 's-2',
          status: 'PENDIENTE_INGRESO',
          completedAt: new Date('2026-09-28T14:00:00.000Z'),
        }),
      ],
      { routes: [makeRoute({ disposalSiteId: SITE.id })] },
    );
    prisma.location.findMany.mockResolvedValue([SITE]);
    prisma.weighing.findFirst.mockResolvedValueOnce({
      id: 'trip-1',
      tripNumber: 1,
      status: 'PENDIENTE_INGRESO',
      entryAt: null,
      exitAt: null,
      vehicleId: 'v-1',
      entries: [],
    });

    const disposal = await service.getDisposal('u');

    expect(disposal).toEqual({
      status: 'GO_TO_DISPOSAL',
      sites: [SITE],
      cells: [],
      vehicle: { id: 'v-1', plate: 'ABC123', name: 'Camión 1' },
      trip: {
        id: 'trip-1',
        tripNumber: 1,
        status: 'PENDIENTE_INGRESO',
        entryAt: null,
        exitAt: null,
        unloadedAt: null,
        requiresExitWeighing: true,
        unloadConfirmationRequired: true,
      },
      pendingServiceCount: 2,
    });
    expect(prisma.weighing.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: ORG,
          vehicleId: 'v-1',
          status: 'PENDIENTE_INGRESO',
        },
      }),
    );
  });

  it('reports the trip in plant without the instruction to go', async () => {
    const entryAt = new Date('2026-09-28T16:00:00.000Z');
    const { service, prisma } = build([
      makeService({ status: 'EJECUTADO', completedAt: new Date() }),
    ]);
    prisma.location.findMany.mockResolvedValue([SITE]);
    prisma.weighing.findFirst.mockResolvedValueOnce({
      id: 'trip-1',
      tripNumber: 1,
      status: 'EN_PLANTA',
      entryAt,
      exitAt: null,
      vehicleId: 'v-1',
      entries: [{ disposalSiteId: SITE.id }],
    });

    const disposal = await service.getDisposal('u');

    expect(disposal).toMatchObject({
      status: 'EN_PLANTA',
      sites: [SITE],
      trip: { status: 'EN_PLANTA', entryAt: entryAt.toISOString() },
      pendingServiceCount: 0,
    });
    expect(prisma.weighing.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          entries: { some: { scheduledServiceId: { in: ['s-1'] } } },
        }) as unknown,
      }),
    );
  });

  it('returns NONE for executed services that never went through the scale', async () => {
    const { service } = build([
      makeService({ status: 'EJECUTADO', completedAt: new Date() }),
    ]);

    await expect(service.getDisposal('u')).resolves.toEqual({
      status: 'NONE',
    });
  });
});

describe('DriverPortalService.getMeasurementUnits', () => {
  it('returns the organization measurement-unit catalog', async () => {
    const { service, prisma } = build([]);
    await expect(service.getMeasurementUnits('u')).resolves.toEqual([
      { id: 'mu-kg', code: 'KG', name: 'Kilogramo' },
    ]);
    expect(prisma.parameter.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: ORG,
          active: true,
          deletedAt: null,
          parameterType: {
            code: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
            deletedAt: null,
          },
        },
        orderBy: { name: 'asc' },
      }),
    );
  });
});

describe('DriverPortalService.startRoute', () => {
  it('returns 404 for a route that is not assigned to the driver', async () => {
    const { service, departures } = build([], { routes: [makeRoute()] });
    await expect(
      service.startRoute('u', 'route-other', startInput),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(departures.startRoute).not.toHaveBeenCalled();
  });

  it('returns 400 when the route does not run today', async () => {
    const { service, departures } = build([], {
      routes: [makeRoute({ weekdays: [OTHER_DAY_CODE] })],
    });
    const error = await service
      .startRoute('u', 'route-1', startInput)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(ROUTE_NOT_TODAY_MESSAGE);
    expect(departures.startRoute).not.toHaveBeenCalled();
  });

  it('returns 400 on a second start the same day', async () => {
    const { service, departures } = build([], {
      routes: [makeRoute()],
      departures: [makeDeparture()],
    });
    const error = await service
      .startRoute('u', 'route-1', startInput)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(ROUTE_ALREADY_STARTED_MESSAGE);
    expect(departures.startRoute).not.toHaveBeenCalled();
  });

  it('maps a concurrent double tap (unique violation) to 400', async () => {
    const { service, departures } = build([], { routes: [makeRoute()] });
    departures.startRoute.mockRejectedValueOnce(
      new RouteDepartureAlreadyExistsError(),
    );
    const error = await service
      .startRoute('u', 'route-1', startInput)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(ROUTE_ALREADY_STARTED_MESSAGE);
  });

  it('records the departure and confirms only the PROGRAMADO services of that route', async () => {
    const { service, store, departures, materializeForDate } = build(
      [
        makeService({
          id: 'fr-1',
          sourceType: 'FIXED_ROUTE',
          fixedRouteId: 'route-1',
        }),
        makeService({
          id: 'fr-2',
          sourceType: 'FIXED_ROUTE',
          fixedRouteId: 'route-1',
        }),
        makeService({
          id: 'fr-done',
          sourceType: 'FIXED_ROUTE',
          fixedRouteId: 'route-1',
          status: 'EN_RUTA',
        }),
        makeService({
          id: 'other-route',
          sourceType: 'FIXED_ROUTE',
          fixedRouteId: 'route-2',
        }),
        makeService({ id: 'adhoc', sourceType: 'AD_HOC' }),
      ],
      { routes: [makeRoute(), makeRoute({ id: 'route-2', crew: [] })] },
    );

    const result = await service.startRoute('u', 'route-1', startInput);

    expect(materializeForDate).toHaveBeenCalledWith(ORG, TODAY);
    expect(result).toEqual({
      id: 'dep-1',
      fixedRouteId: 'route-1',
      serviceDate: TODAY.toISOString().slice(0, 10),
      departedAt: ANY_STRING,
      lat: 4.65,
      lng: -74.05,
    });
    expect(departures.startRoute).toHaveBeenCalledWith({
      organizationId: ORG,
      fixedRouteId: 'route-1',
      vehicleId: 'v-1',
      driverId: DRIVER.id,
      serviceDate: TODAY,
      departedAt: ANY_DATE,
      lat: 4.65,
      lng: -74.05,
      crew: [
        { id: 'crew-1', name: 'Luis', documentNumber: '123', role: 'Ayudante' },
      ],
      checklist: startInput.checklist,
      serviceIdsToConfirm: ['fr-1', 'fr-2'],
      registerVehicleDeparture: false,
    });
    expect(store.get('fr-1')?.status).toBe('CONFIRMADO');
    expect(store.get('fr-1')?.confirmedAt).toBeInstanceOf(Date);
    expect(store.get('fr-2')?.status).toBe('CONFIRMADO');
    expect(store.get('fr-done')?.status).toBe('EN_RUTA');
    expect(store.get('other-route')?.status).toBe('PROGRAMADO');
    expect(store.get('other-route')?.confirmedAt).toBeNull();
    expect(store.get('adhoc')?.status).toBe('PROGRAMADO');
  });

  it('stores null coordinates when geolocation was denied', async () => {
    const { service, departures } = build([], { routes: [makeRoute()] });
    const result = await service.startRoute('u', 'route-1', {
      crewConfirmed: true,
      checklist: startInput.checklist,
    });
    expect(result.lat).toBeNull();
    expect(departures.startRoute).toHaveBeenCalledWith(
      expect.objectContaining({ lat: null, lng: null }),
    );
  });

  it('shows the departure and crew in the route detail and startedToday in the list', async () => {
    const { service } = build([], {
      routes: [makeRoute(), makeRoute({ id: 'route-2', crew: [] })],
      departures: [makeDeparture()],
    });
    const detail = await service.getRouteDetail('u', 'route-1');
    expect(detail.crew).toEqual([
      { id: 'crew-1', name: 'Luis', role: 'Ayudante' },
    ]);
    expect(detail.departure).toMatchObject({
      id: 'dep-0',
      fixedRouteId: 'route-1',
    });
    expect((await service.getRouteDetail('u', 'route-2')).departure).toBeNull();

    const routes = await service.getRoutes('u');
    expect(
      Object.fromEntries(routes.map((r) => [r.id, r.startedToday])),
    ).toEqual({ 'route-1': true, 'route-2': false });
  });
});

describe('startRouteSchema', () => {
  it('rejects a start without crew confirmation', () => {
    expect(
      startRouteSchema.safeParse({ ...startInput, crewConfirmed: false })
        .success,
    ).toBe(false);
    const withoutCrew: Record<string, unknown> = { ...startInput };
    delete withoutCrew.crewConfirmed;
    expect(startRouteSchema.safeParse(withoutCrew).success).toBe(false);
  });

  it('rejects an unchecked item or an empty checklist', () => {
    expect(
      startRouteSchema.safeParse({
        ...startInput,
        checklist: { ...startInput.checklist, documents: false },
      }).success,
    ).toBe(false);
    expect(
      startRouteSchema.safeParse({ ...startInput, checklist: {} }).success,
    ).toBe(false);
  });

  it('accepts custom checklist keys', () => {
    expect(
      startRouteSchema.safeParse({
        ...startInput,
        checklist: { luces: true, llantas: true },
      }).success,
    ).toBe(true);
  });

  it('accepts null coordinates and rejects out of range ones', () => {
    expect(
      startRouteSchema.safeParse({ ...startInput, lat: null, lng: null })
        .success,
    ).toBe(true);
    expect(startRouteSchema.safeParse({ ...startInput, lat: 91 }).success).toBe(
      false,
    );
  });
});

describe('DriverPortalService.advanceService crew confirmation', () => {
  it('rejects PROGRAMADO -> CONFIRMADO for a FIXED_ROUTE service', async () => {
    const { service, repo, store } = build(
      [makeService({ sourceType: 'FIXED_ROUTE', fixedRouteId: 'route-1' })],
      { routes: [makeRoute()] },
    );
    const error = await service
      .advanceService('u', 's-1', { from: 'PROGRAMADO' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe(DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE);
    expect(repo.advanceStatus).not.toHaveBeenCalled();
    expect(store.get('s-1')?.status).toBe('PROGRAMADO');
  });

  it('allows PROGRAMADO -> CONFIRMADO for an AD_HOC service', async () => {
    const { service } = build([makeService({ sourceType: 'AD_HOC' })]);
    const item = await service.advanceService('u', 's-1', {
      from: 'PROGRAMADO',
    });
    expect(item.status).toBe('CONFIRMADO');
  });

  it('allows it for a FIXED_ROUTE service added after the route was started today', async () => {
    const { service } = build(
      [makeService({ sourceType: 'FIXED_ROUTE', fixedRouteId: 'route-1' })],
      { routes: [makeRoute()], departures: [makeDeparture()] },
    );
    const item = await service.advanceService('u', 's-1', {
      from: 'PROGRAMADO',
    });
    expect(item.status).toBe('CONFIRMADO');
  });

  it('keeps the other FIXED_ROUTE transitions', async () => {
    const { service } = build(
      [
        makeService({
          sourceType: 'FIXED_ROUTE',
          fixedRouteId: 'route-1',
          status: 'CONFIRMADO',
        }),
      ],
      { routes: [makeRoute()] },
    );
    const item = await service.advanceService('u', 's-1', {
      from: 'CONFIRMADO',
    });
    expect(item.status).toBe('EN_RUTA');
  });
});

describe('DriverPortalService vehicle documents', () => {
  const docFile = {
    filename: 'new-soat.pdf',
    originalname: 'soat.pdf',
    mimetype: 'application/pdf',
    path: '/uploads/new-soat.pdf',
  } as Express.Multer.File;

  it('returns the vehicle of the route that runs today with all documents', async () => {
    const { service, vehicleRepo } = build([], {
      routes: [
        makeRoute({
          id: 'route-a',
          vehicleId: 'v-2',
          weekdays: [OTHER_DAY_CODE],
        }),
        makeRoute({ id: 'route-b', vehicleId: 'v-1' }),
      ],
      vehicles: [makeVehicle(), makeVehicle({ id: 'v-2', plate: 'XYZ999' })],
    });
    const vehicle = await service.getVehicle('u');
    expect(vehicleRepo.findById).toHaveBeenCalledWith('v-1');
    expect(vehicle.id).toBe('v-1');
    expect(vehicle.plate).toBe('ABC123');
    expect(vehicle.documents.map((d) => [d.type, d.status])).toEqual([
      ['SOAT', 'VIGENTE'],
      ['TECNOMECANICA', 'SIN_DOCUMENTO'],
      ['POLIZA_AMBIENTAL', 'SIN_DOCUMENTO'],
    ]);
  });

  it('falls back to the first active route when none runs today', async () => {
    const { service } = build([], {
      routes: [
        makeRoute({
          id: 'route-a',
          vehicleId: 'v-2',
          weekdays: [OTHER_DAY_CODE],
        }),
      ],
      vehicles: [makeVehicle({ id: 'v-2', plate: 'XYZ999' })],
    });
    expect((await service.getVehicle('u')).id).toBe('v-2');
  });

  it('returns 404 when the driver has no vehicle', async () => {
    const { service } = build([], { routes: [] });
    await expect(service.getVehicle('u')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('never exposes a vehicle from another organization', async () => {
    const { service } = build([], {
      routes: [makeRoute()],
      vehicles: [makeVehicle({ organizationId: 'org-2' })],
    });
    await expect(service.getVehicle('u')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.getVehicleDocumentFile('u', 'SOAT'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('serves only the file of the driver own vehicle', async () => {
    const { service, vehicleRepo } = build([], {
      routes: [makeRoute()],
      vehicles: [makeVehicle(), makeVehicle({ id: 'v-9' })],
    });
    await expect(service.getVehicleDocumentFile('u', 'SOAT')).resolves.toEqual({
      absolutePath: '/uploads/soat.pdf',
      mimeType: 'application/pdf',
      fileName: 'soat.pdf',
    });
    expect(vehicleRepo.findById).toHaveBeenCalledTimes(1);
    expect(vehicleRepo.findById).toHaveBeenCalledWith('v-1');
    await expect(
      service.getVehicleDocumentFile('u', 'TECNOMECANICA'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('uploads to the driver own vehicle as DRIVER', async () => {
    const vehicle = makeVehicle();
    const { service, vehicleRepo } = build([], {
      routes: [makeRoute()],
      vehicles: [vehicle],
    });
    vehicleRepo.setDocument.mockResolvedValueOnce({
      vehicle,
      previous: vehicle.documents.SOAT,
    });
    await service.uploadVehicleDocument('u', 'SOAT', docFile, '2027-05-01');
    expect(vehicleRepo.setDocument).toHaveBeenCalledWith(
      'v-1',
      'SOAT',
      expect.objectContaining({
        storagePath: 'new-soat.pdf',
        expiresAt: '2027-05-01',
        uploadedBy: 'DRIVER',
        uploadedByUserId: 'u',
      }),
    );
    expect(unlinkMock).toHaveBeenCalledWith('/uploads/soat.pdf');
    expect(unlinkMock).not.toHaveBeenCalledWith(docFile.path);
  });

  it('deletes the uploaded file when the driver has no vehicle', async () => {
    const { service, vehicleRepo } = build([], { routes: [] });
    await expect(
      service.uploadVehicleDocument('u', 'SOAT', docFile, '2027-05-01'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(vehicleRepo.setDocument).not.toHaveBeenCalled();
    expect(unlinkMock).toHaveBeenCalledWith(docFile.path);
  });
});

describe('DriverPortalService planned waste types', () => {
  const planned = [{ id: 'wt-planned', name: 'Aceites' }];

  it('exposes the planned waste types in the service detail', async () => {
    const { service } = build([makeService({ wasteTypes: planned })]);

    const detail = await service.getServiceDetail('u', 's-1');

    expect(detail.wasteTypes).toEqual(planned);
  });

  it('exposes the planned waste types in the service list', async () => {
    const { service } = build([makeService({ wasteTypes: planned })]);

    const items = await service.getTodayServices('u');

    expect(items[0].wasteTypes).toEqual(planned);
  });

  it('returns an empty list for services without planned types', async () => {
    const { service } = build([makeService({ wasteTypes: [] })]);

    const detail = await service.getServiceDetail('u', 's-1');

    expect(detail.wasteTypes).toEqual([]);
  });

  it('does not restrict the recorded waste types to the planned ones', async () => {
    const { service, repo } = build(
      [makeService({ status: 'RECOLECTANDO', wasteTypes: planned })],
      { vehicleRequiresWeighing: false },
    );

    const detail = await service.recordCollection('u', 's-1', validInput, [
      photo,
    ]);

    expect(detail.status).toBe('PENDIENTE_INGRESO');
    expect(repo.completeWithResult).toHaveBeenCalled();
  });
});

describe('DriverPortalService configurable driver app', () => {
  const signature = {
    filename: 'firma.png',
    mimetype: 'image/png',
    path: '/uploads/firma.png',
    size: 120,
  } as Express.Multer.File;

  const generic = (
    overrides: Partial<DriverAppSettings> = {},
  ): DriverAppSettings => ({
    ...DEFAULT_DRIVER_APP_SETTINGS,
    proofOfDelivery: {
      enabled: true,
      name: 'required',
      document: 'optional',
      signature: 'optional',
    },
    ...overrides,
  });

  it('records a generic stop without document, items or photos and stores the signature', async () => {
    const clientWasteTypes = {
      findAllowedWasteTypes: jest.fn().mockResolvedValue([]),
      describeRejection: jest.fn(),
    };
    const { service, repo } = build(
      [makeService({ status: 'RECOLECTANDO', clientId: 'client-1' })],
      {
        modules: ['TMS_CORE'],
        clientWasteTypes,
        driverApp: generic({
          photos: { min: 0 },
          proofOfDelivery: {
            enabled: true,
            name: 'required',
            document: 'optional',
            signature: 'optional',
          },
        }),
      },
    );

    const detail = await service.recordCollection(
      'u',
      's-1',
      { receivedByName: 'Laura', receivedByDocument: 'CC 123' },
      undefined,
      signature,
    );

    expect(clientWasteTypes.findAllowedWasteTypes).not.toHaveBeenCalled();
    expect(repo.completeWithResult).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'EJECUTADO',
        manifestNumber: null,
        receivedByName: 'Laura',
        receivedByDocument: 'CC 123',
        discharges: [],
        photos: [],
        signature: { storagePath: 'firma.png', mimeType: 'image/png' },
      }),
    );
    expect(detail.status).toBe('EJECUTADO');
    expect(detail.collection).toEqual(
      expect.objectContaining({
        manifestNumber: null,
        receivedByName: 'Laura',
        receivedByDocument: 'CC 123',
        signature: { id: 'sig-1', mimeType: 'image/png' },
        photos: [],
        discharges: [],
      }),
    );
  });

  it('requires the configured document label when document mode is required', async () => {
    const { service, repo } = build([makeService({ status: 'RECOLECTANDO' })], {
      modules: ['TMS_CORE'],
      driverApp: generic({
        document: { mode: 'required', label: 'Número de remesa' },
        photos: { min: 0 },
      }),
    });

    await expect(
      service.recordCollection(
        'u',
        's-1',
        { receivedByName: 'Laura' },
        undefined,
      ),
    ).rejects.toThrow('Número de remesa');
    expect(repo.completeWithResult).not.toHaveBeenCalled();
  });

  it('requires at least one item when items mode is required', async () => {
    const { service, repo } = build([makeService({ status: 'RECOLECTANDO' })], {
      modules: ['TMS_CORE'],
      driverApp: generic({
        items: 'required',
        photos: { min: 0 },
      }),
    });

    await expect(
      service.recordCollection(
        'u',
        's-1',
        { receivedByName: 'Laura', discharges: [] },
        undefined,
      ),
    ).rejects.toThrow('al menos un producto');
    expect(repo.completeWithResult).not.toHaveBeenCalled();
  });

  it('requires a PNG signature when signature mode is required', async () => {
    const { service, repo } = build([makeService({ status: 'RECOLECTANDO' })], {
      modules: ['TMS_CORE'],
      driverApp: generic({
        photos: { min: 0 },
        proofOfDelivery: {
          enabled: true,
          name: 'required',
          document: 'optional',
          signature: 'required',
        },
      }),
    });

    await expect(
      service.recordCollection(
        'u',
        's-1',
        { receivedByName: 'Laura' },
        undefined,
      ),
    ).rejects.toThrow('La firma es obligatoria.');
    await expect(
      service.recordCollection(
        'u',
        's-1',
        { receivedByName: 'Laura' },
        undefined,
        {
          ...signature,
          filename: 'firma.jpg',
          mimetype: 'image/jpeg',
          path: '/uploads/firma.jpg',
        },
      ),
    ).rejects.toThrow('La firma debe ser una imagen PNG.');
    expect(repo.completeWithResult).not.toHaveBeenCalled();
  });

  it('enforces the configured minimum photo count', async () => {
    const { service, repo } = build([makeService({ status: 'RECOLECTANDO' })], {
      modules: ['TMS_CORE'],
      driverApp: generic({ photos: { min: 2 } }),
    });

    await expect(
      service.recordCollection('u', 's-1', { receivedByName: 'Laura' }, [
        photo,
      ]),
    ).rejects.toThrow('al menos 2 evidencias');
    expect(repo.completeWithResult).not.toHaveBeenCalled();
  });

  it('returns every active product without WASTE and keeps client tariffs with WASTE', async () => {
    const clientWasteTypes = {
      findAllowedWasteTypes: jest.fn().mockResolvedValue([
        {
          id: 'wt-1',
          code: 'PEL',
          name: 'Peligrosos',
          hazardous: true,
          ordinary: false,
          disposalSiteIds: [],
        },
      ]),
      describeRejection: jest.fn(),
    };
    const genericBuild = build([makeService({ clientId: 'client-1' })], {
      modules: ['TMS_CORE'],
      clientWasteTypes,
    });
    const wasteBuild = build([makeService({ clientId: 'client-1' })], {
      modules: ['TMS_CORE', 'WASTE'],
      clientWasteTypes,
    });

    await expect(
      genericBuild.service.getServiceWasteTypes('u', 's-1'),
    ).resolves.toEqual(WASTE_TYPES);
    expect(clientWasteTypes.findAllowedWasteTypes).not.toHaveBeenCalled();

    invalidateOrganizationModules(ORG);
    await expect(
      wasteBuild.service.getServiceWasteTypes('u', 's-1'),
    ).resolves.toEqual([
      expect.objectContaining({ id: 'wt-1', name: 'Peligrosos' }),
    ]);
    expect(clientWasteTypes.findAllowedWasteTypes).toHaveBeenCalled();
  });

  it('accepts the configured departure checklist and rejects extra keys', async () => {
    const driverApp = generic({
      checklist: [
        { key: 'documents', label: 'Documentos al día' },
        { key: 'luces', label: 'Luces revisadas' },
      ],
    });
    const { service, departures, vehicleDepartures } = build([], {
      routes: [makeRoute()],
      driverApp,
    });
    const valid = { documents: true, luces: true };

    await expect(
      service.startRoute('u', 'route-1', {
        crewConfirmed: true,
        checklist: valid,
      }),
    ).resolves.toMatchObject({ id: 'dep-1' });
    expect(departures.startRoute).toHaveBeenCalledWith(
      expect.objectContaining({ checklist: valid }),
    );

    invalidateOrganizationSettings(ORG);
    const extraBuild = build([], { routes: [makeRoute()], driverApp });
    const extra = await extraBuild.service
      .startRoute('u', 'route-1', {
        crewConfirmed: true,
        checklist: { ...valid, extra: true },
      })
      .catch((error: unknown) => error);
    expect(extra).toBeInstanceOf(BadRequestException);
    expect((extra as Error).message).toContain('configuración');

    await expect(
      service.registerVehicleDeparture('u', 'v-1', { checklist: valid }),
    ).resolves.toMatchObject({ vehicleId: 'v-1' });
    expect(vehicleDepartures.create).toHaveBeenCalledWith(
      expect.objectContaining({ checklist: valid }),
    );

    await expect(
      service.registerVehicleDeparture('u', 'v-1', {
        checklist: { ...valid, extra: true },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns the configured driver app section in the profile', async () => {
    const driverApp = generic({ photos: { min: 3 } });
    const { service, prisma } = build([], {
      modules: ['TMS_CORE'],
      driverApp,
    });
    Object.assign(prisma, {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: ORG,
          name: 'Empresa genérica',
          logo: null,
          metadata: null,
        }),
      },
    });

    const profile = await service.getProfile('u');

    expect(profile.organization.driverApp).toEqual(driverApp);
  });
});
