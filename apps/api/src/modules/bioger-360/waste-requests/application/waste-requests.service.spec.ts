import { BadRequestException, ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { TreatmentsService } from '../../treatments/application/treatments.service';
import type { TariffsService } from '../../tariffs/application/tariffs.service';
import type { CarteraCheckPort } from '../domain/ports/cartera-check.port';
import { WasteRequestsService } from './waste-requests.service';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn(),
}));

const MISMATCH_MESSAGE =
  'La celda de disposición no corresponde al tipo de residuo seleccionado.';

const LINKS: Record<string, string | null> = {
  'T01:aceite': 'celda-04',
  'T02:aceite': 'celda-02',
  'T03:aceite': null,
};

type Resolver = (
  wasteTypeId: string,
  treatmentId: string | null,
  clientValue: string | null | undefined,
) => Promise<string | null>;

function build() {
  const findUnique = jest.fn(
    ({
      where,
    }: {
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: string;
          wasteTypeId: string;
        };
      };
    }) => {
      const { tratamientoId, wasteTypeId } = where.tratamientoId_wasteTypeId;
      const key = `${tratamientoId}:${wasteTypeId}`;
      return Promise.resolve(
        key in LINKS ? { disposalSiteId: LINKS[key] } : null,
      );
    },
  );
  const prisma = { tratamientoTipoResiduo: { findUnique } };
  const treatments = [
    { id: 'T01', disposalSite: { id: 'celda-04' } },
    { id: 'T02', disposalSite: { id: 'celda-02' } },
  ];
  const treatmentsService = {
    findByWasteType: jest.fn().mockResolvedValue(treatments),
  };
  const tariffs = [{ id: 'tar-1' }];
  const tariffsService = {
    findSelectableByTreatments: jest.fn().mockResolvedValue(tariffs),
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
    {} as never,
    tariffsService as unknown as TariffsService,
    treatmentsService as unknown as TreatmentsService,
    prisma as unknown as PrismaService,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const target = service as unknown as { resolveDisposalSiteId: Resolver };
  const resolveDisposalSiteId: Resolver = (
    wasteTypeId,
    treatmentId,
    clientValue,
  ) => target.resolveDisposalSiteId(wasteTypeId, treatmentId, clientValue);
  return {
    service,
    findUnique,
    resolveDisposalSiteId,
    treatments,
    tariffs,
    treatmentsService,
    tariffsService,
    carteraCheckPort,
  };
}

describe('WasteRequestsService.resolveDisposalSiteId', () => {
  it('derives celda-04 for Aceite + T01', async () => {
    const { resolveDisposalSiteId, findUnique } = build();

    await expect(resolveDisposalSiteId('aceite', 'T01', null)).resolves.toBe(
      'celda-04',
    );
    expect(findUnique).toHaveBeenCalledWith({
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: 'T01',
          wasteTypeId: 'aceite',
        },
      },
      select: { disposalSiteId: true },
    });
  });

  it('derives celda-02 for Aceite + T02', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(resolveDisposalSiteId('aceite', 'T02', null)).resolves.toBe(
      'celda-02',
    );
  });

  it('returns null and does not query without a treatment', async () => {
    const { resolveDisposalSiteId, findUnique } = build();

    await expect(
      resolveDisposalSiteId('aceite', null, undefined),
    ).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects with 400 when the client sends a different cell than the derived one', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(
      resolveDisposalSiteId('aceite', 'T01', 'celda-02'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      resolveDisposalSiteId('aceite', 'T01', 'celda-02'),
    ).rejects.toThrow(MISMATCH_MESSAGE);
  });

  it('rejects with 400 when the client sends a cell but there is no treatment', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(
      resolveDisposalSiteId('aceite', null, 'celda-04'),
    ).rejects.toThrow(MISMATCH_MESSAGE);
  });

  it('accepts a client cell equal to the derived one', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(
      resolveDisposalSiteId('aceite', 'T01', 'celda-04'),
    ).resolves.toBe('celda-04');
  });

  it.each([null, undefined])(
    'returns the derived cell when the client sends %s',
    async (clientValue) => {
      const { resolveDisposalSiteId } = build();

      await expect(
        resolveDisposalSiteId('aceite', 'T02', clientValue),
      ).resolves.toBe('celda-02');
    },
  );

  it('returns null for a pair without a cell when the client sends null', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(
      resolveDisposalSiteId('aceite', 'T03', null),
    ).resolves.toBeNull();
  });

  it('returns null when the treatment is not linked to the waste type', async () => {
    const { resolveDisposalSiteId } = build();

    await expect(
      resolveDisposalSiteId('aceite', 'T99', null),
    ).resolves.toBeNull();
  });
});

describe('WasteRequestsService.findCatalogByWasteType', () => {
  it('returns treatments from the treatments service and tariffs without a disposalSite key', async () => {
    const {
      service,
      treatments,
      tariffs,
      treatmentsService,
      tariffsService,
      carteraCheckPort,
    } = build();

    const result = await service.findCatalogByWasteType(
      'org-1',
      'aceite',
      '900123',
    );

    expect(carteraCheckPort.check).toHaveBeenCalledWith('org-1', '900123');
    expect(treatmentsService.findByWasteType).toHaveBeenCalledWith(
      'org-1',
      'aceite',
    );
    expect(tariffsService.findSelectableByTreatments).toHaveBeenCalledWith(
      'org-1',
      'client-1',
      ['T01', 'T02'],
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
  const base = {
    id: 'wr-1',
    organizationId: 'org-1',
    clientId: 'client-1',
    status: 'PENDIENTE',
    statusReason: null,
    statusChangedBy: null,
    pendienteDeProgramacion: false,
    carteraHasOverdue: false,
    carteraCheckFailed: false,
    carteraCheckedAt: CHECKED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
  const wasteRequestRepository = {
    findById: jest.fn().mockResolvedValue(base),
    updateCartera: jest.fn().mockResolvedValue(base),
    updateStatus: jest.fn(),
  };
  const carteraCheckPort = { check: jest.fn().mockResolvedValue(check) };
  const clientRepository = {
    findById: jest.fn().mockResolvedValue({ documentNumber: '900123' }),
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
    {} as never,
    catalogsService as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    prisma as unknown as PrismaService,
    clientRepository as never,
    {} as never,
    {} as never,
    {} as never,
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

  it('skips Siesa when the request has no client', async () => {
    const { service, wasteRequestRepository, carteraCheckPort } = buildCartera({
      clientId: null,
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

  it('confirmScheduling stores the snapshot before rejecting with 409', async () => {
    const { service, wasteRequestRepository } = buildCartera({
      status: 'PROGRAMADA',
      pendienteDeProgramacion: true,
    });

    await expect(
      service.confirmScheduling(
        'wr-1',
        'org-1',
        {
          vehicleId: 'v-1',
          driverName: 'Ana',
          pickupDate: '2026-03-01',
          pickupTime: '08:00',
          durationMinutes: 60,
        } as never,
        'user-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(wasteRequestRepository.updateCartera).toHaveBeenCalledWith(
      'wr-1',
      expect.objectContaining({ carteraHasOverdue: true }),
    );
  });
});
