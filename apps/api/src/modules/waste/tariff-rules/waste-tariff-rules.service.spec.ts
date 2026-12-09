import { BadRequestException } from '@nestjs/common';
import { WasteTariffRulesService } from './waste-tariff-rules.service';
import { NEUTRAL_TARIFF_ITEM_RULES } from '../../tms/tariffs/domain/neutral-tariff-item-rules';
import type { PrismaService } from '../../platform/prisma/prisma.service';

function build({
  wasteEnabled = true,
  treatment = { id: 't1' } as object | null,
  pair = { id: 'r1' } as object | null,
} = {}) {
  const prisma = {
    organizationModule: {
      findMany: jest
        .fn()
        .mockResolvedValue(wasteEnabled ? [{ module: 'WASTE' }] : []),
    },
    wasteTreatment: { findFirst: jest.fn().mockResolvedValue(treatment) },
    wasteTreatmentRule: { findUnique: jest.fn().mockResolvedValue(pair) },
  };
  return {
    prisma,
    rules: new WasteTariffRulesService(prisma as unknown as PrismaService),
  };
}

describe('WasteTariffRulesService', () => {
  it('requires a treatment on a new tariff when WASTE is on', async () => {
    const { rules } = build();
    await expect(
      rules.scopeTreatment(
        `org-${Math.random()}`,
        { name: 'A', tratamientoId: null },
        true,
      ),
    ).rejects.toThrow(new BadRequestException('Seleccione un tratamiento.'));
  });

  it('keeps the treatment when WASTE is on, and does not require it on edit', async () => {
    const { rules } = build();
    await expect(
      rules.scopeTreatment(
        `org-${Math.random()}`,
        { tratamientoId: 't1' },
        true,
      ),
    ).resolves.toEqual({ tratamientoId: 't1' });
    await expect(
      rules.scopeTreatment(
        `org-${Math.random()}`,
        { name: 'B', tratamientoId: undefined },
        false,
      ),
    ).resolves.toEqual({ name: 'B', tratamientoId: undefined });
  });

  it('drops the treatment when WASTE is off, like the neutral version', async () => {
    const { rules } = build({ wasteEnabled: false });
    const dto = { name: 'A', tratamientoId: 't1' };
    await expect(
      rules.scopeTreatment(`org-${Math.random()}`, dto, true),
    ).resolves.toEqual({ name: 'A', tratamientoId: undefined });
    await expect(
      NEUTRAL_TARIFF_ITEM_RULES.scopeTreatment('org', dto, true),
    ).resolves.toEqual({ name: 'A', tratamientoId: undefined });
  });

  it('checks that the treatment belongs to the organization', async () => {
    const found = build();
    await expect(found.rules.treatmentExists('org', 't1')).resolves.toBe(true);
    expect(found.prisma.wasteTreatment.findFirst).toHaveBeenCalledWith({
      where: { id: 't1', organizationId: 'org', deletedAt: null },
      select: { id: true },
    });
    await expect(
      build({ treatment: null }).rules.treatmentExists('org', 't1'),
    ).resolves.toBe(false);
  });

  it('checks that the treatment applies to the item', async () => {
    const linked = build();
    await expect(linked.rules.treatmentAppliesTo('t1', 'i1')).resolves.toBe(
      true,
    );
    expect(linked.prisma.wasteTreatmentRule.findUnique).toHaveBeenCalledWith({
      where: {
        tratamientoId_wasteTypeId: { tratamientoId: 't1', wasteTypeId: 'i1' },
      },
      select: { id: true },
    });
    await expect(
      build({ pair: null }).rules.treatmentAppliesTo('t1', 'i1'),
    ).resolves.toBe(false);
  });
});

describe('NEUTRAL_TARIFF_ITEM_RULES', () => {
  it('never blocks a tariff for a treatment', async () => {
    await expect(
      NEUTRAL_TARIFF_ITEM_RULES.treatmentExists('org', 't1'),
    ).resolves.toBe(true);
    await expect(
      NEUTRAL_TARIFF_ITEM_RULES.treatmentAppliesTo('t1', 'i1'),
    ).resolves.toBe(true);
  });
});
