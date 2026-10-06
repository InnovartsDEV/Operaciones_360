import { BadRequestException } from '@nestjs/common';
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
