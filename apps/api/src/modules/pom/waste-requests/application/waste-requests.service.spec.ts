import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { OrderLineRulesPort } from '../domain/ports/order-line-rules.port';
import type { TarifasResiduoService } from '../../../tms/tariffs/application/tarifas-residuo.service';
import type { TarifasVehiculoService } from '../../../tms/tariffs/application/tarifas-vehiculo.service';
import type { CarteraCheckPort } from '../domain/ports/cartera-check.port';
import { WasteRequestsService } from './waste-requests.service';
import {
  templateManualOption,
  templateOffers,
  withTemplateStage,
} from '../../order-workflow/testing/template-workflow';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn(),
}));

function build() {
  const prisma = {
    organizationModule: {
      findMany: jest.fn().mockResolvedValue([{ module: 'WASTE' }]),
    },
  };
  const treatments = [
    { id: 'T01', disposalSite: { id: 'celda-04' } },
    { id: 'T02', disposalSite: { id: 'celda-02' } },
  ];
  const treatmentsService = {
    findByWasteType: jest.fn().mockResolvedValue(treatments),
  };
  const tariffs = [{ id: 'tar-1' }];
  const tariffsService = {
    findSelectable: jest.fn().mockResolvedValue(tariffs),
  };
  const vehicleTariffsService = {
    findSelectable: jest.fn().mockResolvedValue([]),
  };
  const carteraCheckPort = {
    check: jest.fn().mockResolvedValue({ clientId: 'client-1' }),
  };
  const service = new WasteRequestsService(
    {} as never,
    {} as never,
    carteraCheckPort as unknown as CarteraCheckPort,
    {} as never,
    {} as never,
    {} as never,
    tariffsService as unknown as TarifasResiduoService,
    vehicleTariffsService as unknown as TarifasVehiculoService,
    {
      lineCatalog: (organizationId: string, wasteTypeId: string) =>
        treatmentsService.findByWasteType(organizationId, wasteTypeId),
    } as unknown as OrderLineRulesPort,
    prisma as unknown as PrismaService,
    {
      findById: jest
        .fn()
        .mockResolvedValue({ id: 'client-1', organizationId: 'org-1' }),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {
      currentRequestProposal: jest.fn().mockResolvedValue(null),
      listForRequest: jest.fn().mockResolvedValue([]),
    } as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return {
    service,
    treatments,
    tariffs,
    treatmentsService,
    tariffsService,
    carteraCheckPort,
  };
}

describe('WasteRequestsService.findCatalogByWasteType', () => {
  it('returns treatments from the treatments service and tariffs without a disposalSite key', async () => {
    const { service, treatments, tariffs, treatmentsService, tariffsService } =
      build();

    const result = await service.findCatalogByWasteType(
      'org-1',
      'aceite',
      'client-1',
    );

    expect(treatmentsService.findByWasteType).toHaveBeenCalledWith(
      'org-1',
      'aceite',
    );
    expect(tariffsService.findSelectable).toHaveBeenCalledWith(
      'org-1',
      'client-1',
      { wasteTypeId: 'aceite' },
    );
    expect(result.treatments).toBe(treatments);
    expect(result.tariffs).toBe(tariffs);
    expect(Object.keys(result).sort()).toEqual(['tariffs', 'treatments']);
    expect(result).not.toHaveProperty('disposalSite');
  });
});

const CHECKED_AT = new Date('2026-01-01T00:00:00Z');
const UPDATED_AT = new Date('2026-02-02T00:00:00Z');

function buildCartera(
  overrides: Record<string, unknown> = {},
  check: Record<string, unknown> = {
    found: true,
    hasOverdue: true,
    clientId: 'client-1',
    checkFailed: false,
  },
) {
  const base = withTemplateStage({
    id: 'wr-1',
    organizationId: 'org-1',
    clientId: 'client-1',
    clientSiesaVerified: true,
    status: 'PENDIENTE',
    statusReason: null,
    statusChangedBy: null,
    pendienteDeProgramacion: false,
    carteraHasOverdue: false,
    carteraCheckFailed: false,
    carteraCheckedAt: CHECKED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  });
  const wasteRequestRepository = {
    findById: jest.fn().mockResolvedValue(base),
    updateCartera: jest.fn().mockResolvedValue(base),
    updateStatus: jest.fn(),
  };
  const carteraCheckPort = { check: jest.fn().mockResolvedValue(check) };
  const clientRepository = {
    findById: jest
      .fn()
      .mockResolvedValue({ documentNumber: '900123', siesaVerified: true }),
  };
  const prisma = { user: { findUnique: jest.fn() } };
  const catalogsService = {
    forOrganization: jest.fn().mockResolvedValue({}),
    requiredDocumentCodes: jest.fn().mockReturnValue([]),
  };
  const service = new WasteRequestsService(
    wasteRequestRepository as never,
    {} as never,
    carteraCheckPort as unknown as CarteraCheckPort,
    catalogsService as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    prisma as unknown as PrismaService,
    clientRepository as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {
      currentRequestProposal: jest.fn().mockResolvedValue(null),
      listForRequest: jest.fn().mockResolvedValue([]),
    } as never,
    {} as never,
    {} as never,
    TRANSITIONS as never,
  );
  return {
    service,
    wasteRequestRepository,
    carteraCheckPort,
    clientRepository,
  };
}

describe('WasteRequestsService.refreshCartera', () => {
  it('stores an overdue result with a fresh check and does not touch the status', async () => {
    const { service, wasteRequestRepository, carteraCheckPort } =
      buildCartera();

    await service.refreshCartera('wr-1', 'org-1');

    expect(carteraCheckPort.check).toHaveBeenCalledWith('org-1', '900123', {
      fresh: true,
    });
    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith('wr-1', {
      carteraHasOverdue: true,
      carteraCheckFailed: false,
      carteraCheckedAt: expect.any(Date) as Date,
      updatedAt: UPDATED_AT,
    });
    expect(wasteRequestRepository.updateStatus).not.toHaveBeenCalled();
  });

  it('stores a clear result', async () => {
    const { service, wasteRequestRepository } = buildCartera(
      { carteraHasOverdue: true },
      {
        found: true,
        hasOverdue: false,
        clientId: 'client-1',
        checkFailed: false,
      },
    );

    await service.refreshCartera('wr-1', 'org-1');

    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith(
      'wr-1',
      expect.objectContaining({
        carteraHasOverdue: false,
        carteraCheckFailed: false,
      }),
    );
  });

  it('keeps the previous overdue flag and check date when Siesa fails', async () => {
    const { service, wasteRequestRepository } = buildCartera(
      {},
      {
        found: true,
        hasOverdue: false,
        clientId: 'client-1',
        checkFailed: true,
      },
    );

    await service.refreshCartera('wr-1', 'org-1');

    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith('wr-1', {
      carteraCheckFailed: true,
      updatedAt: UPDATED_AT,
    });
  });

  it('does not overwrite the overdue flag when the client is not found', async () => {
    const { service, wasteRequestRepository } = buildCartera(
      {},
      { found: false, hasOverdue: false, clientId: null, checkFailed: false },
    );

    await service.refreshCartera('wr-1', 'org-1');

    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith('wr-1', {
      carteraCheckFailed: false,
      updatedAt: UPDATED_AT,
    });
  });

  it('skips Siesa when the client is not verified in Siesa', async () => {
    const { service, wasteRequestRepository, carteraCheckPort } = buildCartera({
      clientSiesaVerified: false,
    });

    await service.refreshCartera('wr-1', 'org-1');

    expect(carteraCheckPort.check).not.toHaveBeenCalled();
    expect(wasteRequestRepository.updateCartera).not.toHaveBeenCalled();
  });

  it.each(['CERRADA', 'RECHAZADA'])(
    'skips Siesa when the request is %s',
    async (status) => {
      const { service, wasteRequestRepository, carteraCheckPort } =
        buildCartera({ status });

      await service.refreshCartera('wr-1', 'org-1');

      expect(carteraCheckPort.check).not.toHaveBeenCalled();
      expect(wasteRequestRepository.updateCartera).not.toHaveBeenCalled();
    },
  );
});

describe('WasteRequestsService scheduling cartera write-through', () => {
  it('checkCarteraForScheduling stores the snapshot and keeps its response shape', async () => {
    const { service, wasteRequestRepository } = buildCartera({
      status: 'PROGRAMADA',
    });

    await expect(
      service.checkCarteraForScheduling('wr-1', 'org-1'),
    ).resolves.toEqual({ hasOverdue: true, checkFailed: false });
    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith(
      'wr-1',
      expect.objectContaining({ carteraHasOverdue: true }),
    );
  });
});

function buildClosing(
  services: Record<string, unknown>[],
  status = 'EN_EJECUCION',
  overrides: Record<string, unknown> = {},
) {
  const base = withTemplateStage({
    id: 'wr-1',
    organizationId: 'org-1',
    folio: 'SOL-0001',
    clientId: 'client-1',
    clientSiesaVerified: true,
    status,
    statusReason: null,
    statusChangedBy: null,
    pendienteDeProgramacion: false,
    services,
    ...overrides,
  });
  const wasteRequestRepository = {
    findById: jest.fn().mockResolvedValue(base),
    updateStatus: jest
      .fn()
      .mockImplementation((_id: string, data: Record<string, unknown>) =>
        Promise.resolve({ ...base, ...data }),
      ),
  };
  const scheduledServicesService = {
    cancelRequestService: jest.fn().mockResolvedValue(undefined),
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    organizationModule: {
      findMany: jest.fn().mockResolvedValue([{ module: 'WASTE' }]),
    },
  };
  const service = new WasteRequestsService(
    wasteRequestRepository as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    prisma as unknown as PrismaService,
    {} as never,
    {} as never,
    scheduledServicesService as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {
      currentRequestProposal: jest.fn().mockResolvedValue(null),
      listForRequest: jest.fn().mockResolvedValue([]),
    } as never,
    {} as never,
    {} as never,
    TRANSITIONS as never,
  );
  return { service, wasteRequestRepository, scheduledServicesService };
}

const TRANSITIONS = {
  offers: templateOffers,
  manualOption: templateManualOption,
  resolve: jest.fn((input: { action?: string }) =>
    Promise.resolve({
      action: input.action ?? 'CLOSE',
      to: 'CERRADA',
      category: 'COMPLETED',
      record: {
        action: input.action ?? 'CLOSE',
        trigger: 'MANUAL',
        requirementsSnapshot: {},
        effect: {
          cancelProposals: 'CERRADA',
          cancelReceivingWindows: true,
          schedulingPending: null,
        },
      },
    }),
  ),
};

function vehicle(overrides: Record<string, unknown>) {
  return {
    id: 'ss-1',
    serviceNumber: 'SRV-1',
    vehiclePlate: 'ABC123',
    status: 'PROGRAMADO',
    disposalTripId: null,
    disposalTripStatus: null,
    ...overrides,
  };
}

describe('WasteRequestsService.closeManually', () => {
  it('closes with the reason and cancels the vehicles that did not start', async () => {
    const { service, wasteRequestRepository, scheduledServicesService } =
      buildClosing([
        vehicle({
          id: 'ss-1',
          status: 'EJECUTADO',
          disposalTripId: 'trip-1',
          disposalTripStatus: 'FINALIZADO',
        }),
        vehicle({ id: 'ss-2', status: 'PROGRAMADO' }),
        vehicle({ id: 'ss-3', status: 'CONFIRMADO' }),
        vehicle({ id: 'ss-4', status: 'CANCELADO' }),
      ]);

    await service.closeManually(
      'wr-1',
      'org-1',
      '  Cliente no entrega más  ',
      'user-1',
    );

    expect(wasteRequestRepository.updateStatus).toHaveBeenCalledWith(
      'wr-1',
      expect.objectContaining({
        status: 'CERRADA',
        statusReason: 'Cliente no entrega más',
        statusChangedBy: 'user-1',
        pendienteDeProgramacion: false,
      }),
    );
    expect(
      scheduledServicesService.cancelRequestService.mock.calls.map(
        (call: unknown[]) => call[0],
      ),
    ).toEqual(['ss-2', 'ss-3']);
  });

  it.each([
    ['EN_RUTA', null, null],
    ['RECOLECTANDO', null, null],
    ['PENDIENTE_INGRESO', null, null],
    ['EJECUTADO', 'trip-1', 'EN_PLANTA'],
  ])(
    'rejects closing while a vehicle is %s',
    async (status, disposalTripId, disposalTripStatus) => {
      const { service, wasteRequestRepository } = buildClosing([
        vehicle({ status, disposalTripId, disposalTripStatus }),
      ]);

      await expect(
        service.closeManually('wr-1', 'org-1', 'Motivo válido', 'user-1'),
      ).rejects.toThrow(/el vehículo ABC123 está en curso o en báscula/);
      expect(wasteRequestRepository.updateStatus).not.toHaveBeenCalled();
    },
  );

  it('requires a reason', async () => {
    const { service } = buildClosing([]);

    await expect(
      service.closeManually('wr-1', 'org-1', ' ok ', 'user-1'),
    ).rejects.toThrow('Indica el motivo del cierre (mínimo 5 caracteres).');
  });

  it('only closes programmed or in-progress requests', async () => {
    const { service } = buildClosing([], 'COTIZADA');

    await expect(
      service.closeManually('wr-1', 'org-1', 'Motivo válido', 'user-1'),
    ).rejects.toThrow(
      'Solo se pueden cerrar solicitudes programadas o en ejecución.',
    );
  });

  it('closes through the manual status change too', async () => {
    const { service, scheduledServicesService } = buildClosing(
      [vehicle({ id: 'ss-9', status: 'PROGRAMADO' })],
      'PROGRAMADA',
    );

    await service.changeStatus(
      'wr-1',
      'org-1',
      { status: 'CERRADA', reason: 'Cierre por cliente' },
      'user-1',
    );

    expect(scheduledServicesService.cancelRequestService).toHaveBeenCalledWith(
      'ss-9',
      'org-1',
      'wr-1',
    );
  });

  it('does not allow choosing EN_EJECUCION manually', async () => {
    const { service } = buildClosing([], 'PROGRAMADA');

    await expect(
      service.changeStatus(
        'wr-1',
        'org-1',
        { status: 'EN_EJECUCION', reason: 'Forzar' },
        'user-1',
      ),
    ).rejects.toThrow(
      'Transición de estado no permitida: PROGRAMADA → EN_EJECUCION.',
    );
  });
});

describe('WasteRequestsService contract validity on Bioger scheduling', () => {
  const contract = {
    requiresTransport: true,
    pendienteDeProgramacion: true,
    contractStartDate: new Date('2098-01-01T00:00:00.000Z'),
    contractEndDate: new Date('2098-12-31T00:00:00.000Z'),
  };
  const row = {
    driverName: 'Pedro',
    pickupTime: '08:00',
  };

  it('rejects confirming a vehicle outside the contract, naming the row', async () => {
    const { service } = buildClosing([], 'PROGRAMADA', contract);

    await expect(
      service.confirmScheduling('wr-1', 'org-1', {
        vehicles: [
          { ...row, vehicleId: 'veh-1', pickupDate: '2098-06-01' },
          { ...row, vehicleId: 'veh-2', pickupDate: '2099-01-02' },
        ],
      }),
    ).rejects.toThrow(
      'Vehículo 2: La fecha de recolección debe estar dentro de la vigencia del contrato (01/01/2098 – 31/12/2098).',
    );
  });

  it('rejects adding a vehicle outside the contract', async () => {
    const { service } = buildClosing([], 'EN_EJECUCION', contract);

    await expect(
      service.addVehicle('wr-1', 'org-1', {
        ...row,
        vehicleId: 'veh-1',
        pickupDate: '2099-03-01',
      }),
    ).rejects.toThrow(
      'La fecha de recolección debe estar dentro de la vigencia del contrato (01/01/2098 – 31/12/2098).',
    );
  });

  it('rejects rescheduling a vehicle outside the contract', async () => {
    const { service } = buildClosing(
      [vehicle({ id: 'ss-1', status: 'PROGRAMADO' })],
      'PROGRAMADA',
      contract,
    );

    await expect(
      service.rescheduleVehicle('wr-1', 'org-1', 'ss-1', {
        ...row,
        vehicleId: 'veh-1',
        pickupDate: '2099-03-01',
      }),
    ).rejects.toThrow(/dentro de la vigencia del contrato/);
  });
});
