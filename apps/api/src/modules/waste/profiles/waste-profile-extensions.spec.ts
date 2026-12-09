import type { Prisma } from '@prisma/client';
import { WasteClientExtension } from './waste-client-extension';
import { WasteItemExtension } from './waste-item-extension';
import { NEUTRAL_CLIENT_EXTENSION } from '../../tms/clients/domain/neutral-client-extension';
import { NEUTRAL_ITEM_EXTENSION } from '../../tms/waste-types/domain/neutral-item-extension';

function db(found: object | null, references = 0) {
  return {
    clientWasteProfile: { findUnique: jest.fn().mockResolvedValue(found) },
    itemTypeWasteProfile: { findUnique: jest.fn().mockResolvedValue(found) },
    wasteTreatmentRule: { count: jest.fn().mockResolvedValue(references) },
  } as unknown as Prisma.TransactionClient;
}

describe('WasteClientExtension', () => {
  const extension = new WasteClientExtension();

  it('creates the profile only with data different from the defaults', () => {
    expect(extension.create({ isHospital: false, validationType: 1 })).toEqual({
      wasteProfile: undefined,
    });
    expect(extension.create({ isShip: true })).toEqual({
      wasteProfile: { create: { isShip: true } },
    });
  });

  it('updates an existing profile and creates a missing one only with data', async () => {
    await expect(
      extension.update(db({ clientId: 'c1' }), 'c1', { isHospital: false }),
    ).resolves.toEqual({ wasteProfile: { update: { isHospital: false } } });
    await expect(
      extension.update(db(null), 'c1', { isHospital: false }),
    ).resolves.toEqual({ wasteProfile: undefined });
    await expect(
      extension.update(db(null), 'c1', { domiciliary: true }),
    ).resolves.toEqual({ wasteProfile: { create: { domiciliary: true } } });
    await expect(extension.update(db(null), 'c1', {})).resolves.toEqual({
      wasteProfile: undefined,
    });
  });

  it('answers the profile fields, or the same defaults as the neutral version', () => {
    const profile = {
      isHospital: true,
      isShip: false,
      domiciliary: true,
      environmentalAuthorityNum: 'A-1',
      isRouteSheet: true,
      validationType: 2,
    };
    expect(extension.fields({ wasteProfile: profile })).toEqual(profile);
    expect(extension.fields({ wasteProfile: null })).toEqual(
      NEUTRAL_CLIENT_EXTENSION.fields({}),
    );
  });
});

describe('WasteItemExtension', () => {
  const extension = new WasteItemExtension();

  it('creates the profile only with waste data', () => {
    expect(extension.create({ peligroso: false })).toEqual({
      wasteProfile: undefined,
    });
    expect(extension.create({ codigoRespel: 'Y1', peligroso: true })).toEqual({
      wasteProfile: { create: { respelCode: 'Y1', hazardous: true } },
    });
  });

  it('updates an existing profile and creates a missing one only with data', async () => {
    await expect(
      extension.update(db({ itemTypeId: 'i1' }), 'i1', { ordinario: false }),
    ).resolves.toEqual({ wasteProfile: { update: { ordinary: false } } });
    await expect(
      extension.update(db(null), 'i1', { ordinario: false }),
    ).resolves.toEqual({ wasteProfile: undefined });
  });

  it('maps the profile to the item fields, or the neutral defaults', () => {
    expect(
      extension.fields({
        wasteProfile: { respelCode: 'Y1', hazardous: true, ordinary: false },
      }),
    ).toEqual({ codigoRespel: 'Y1', peligroso: true, ordinario: false });
    expect(extension.fields({})).toEqual(NEUTRAL_ITEM_EXTENSION.fields({}));
  });

  it('counts the treatment rules that use the item', async () => {
    await expect(extension.countReferences(db(null, 3), 'i1')).resolves.toBe(3);
  });
});

describe('neutral client and item extensions', () => {
  it('read and write nothing of waste', async () => {
    expect(NEUTRAL_CLIENT_EXTENSION.include).toEqual({});
    expect(NEUTRAL_CLIENT_EXTENSION.create({ isShip: true })).toEqual({});
    await expect(
      NEUTRAL_CLIENT_EXTENSION.update(db(null), 'c1', { isShip: true }),
    ).resolves.toEqual({});
    expect(NEUTRAL_ITEM_EXTENSION.include).toEqual({});
    expect(NEUTRAL_ITEM_EXTENSION.create({ peligroso: true })).toEqual({});
    await expect(
      NEUTRAL_ITEM_EXTENSION.countReferences(db(null, 3), 'i1'),
    ).resolves.toBe(0);
  });
});
