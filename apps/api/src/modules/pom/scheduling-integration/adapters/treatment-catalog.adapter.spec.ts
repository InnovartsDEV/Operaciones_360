import { TreatmentCatalogAdapter } from './treatment-catalog.adapter';
import type { TreatmentsService } from '../../../bioger-360/treatments/application/treatments.service';

const ORG = 'org-1';
const WASTE_WITH_CELL = '11111111-1111-4111-8111-111111111111';
const WASTE_WITHOUT_CELL = '22222222-2222-4222-8222-222222222222';
const CELL = { id: 'site-1', code: 'C-01', name: 'Celda Norte' };

function makeAdapter(findByWasteType: jest.Mock) {
  const treatmentsService = {
    findByWasteType,
  } as unknown as TreatmentsService;
  return new TreatmentCatalogAdapter(treatmentsService);
}

describe('TreatmentCatalogAdapter', () => {
  it('returns the disposal site configured for the waste type and treatment pair', async () => {
    const findByWasteType = jest.fn().mockResolvedValue([
      {
        id: 'treat-a',
        name: 'Compostaje',
        code: 'TR-A',
        disposalSite: CELL,
      },
    ]);

    const result = await makeAdapter(
      findByWasteType,
    ).findTreatmentsByWasteTypes(ORG, [WASTE_WITH_CELL]);

    expect(findByWasteType).toHaveBeenCalledWith(ORG, WASTE_WITH_CELL);
    expect(result).toEqual({
      [WASTE_WITH_CELL]: [
        { id: 'treat-a', name: 'Compostaje', disposalSite: CELL },
      ],
    });
  });

  it('returns a null disposal site when the pair has no cell', async () => {
    const findByWasteType = jest.fn().mockResolvedValue([
      {
        id: 'treat-b',
        name: 'Aprovechamiento',
        code: 'TR-B',
        disposalSite: null,
      },
    ]);

    const result = await makeAdapter(
      findByWasteType,
    ).findTreatmentsByWasteTypes(ORG, [WASTE_WITHOUT_CELL]);

    expect(result).toEqual({
      [WASTE_WITHOUT_CELL]: [
        { id: 'treat-b', name: 'Aprovechamiento', disposalSite: null },
      ],
    });
  });

  it('returns an empty list without querying for a non-UUID waste type id', async () => {
    const findByWasteType = jest.fn();

    const result = await makeAdapter(
      findByWasteType,
    ).findTreatmentsByWasteTypes(ORG, ['not-a-uuid']);

    expect(findByWasteType).not.toHaveBeenCalled();
    expect(result).toEqual({ 'not-a-uuid': [] });
  });
});
