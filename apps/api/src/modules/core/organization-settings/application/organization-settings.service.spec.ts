import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DEFAULT_SEQUENCES_SETTINGS } from '@repo/shared';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import { invalidateOrganizationModules } from '../../../../lib/organization-modules';
import { invalidateOrganizationSettings } from '../../../../lib/organization-settings';
import { OrganizationSettingsService } from './organization-settings.service';

function createService(overrides: {
  findUnique?: jest.Mock;
  upsert?: jest.Mock;
  findManyModules?: jest.Mock;
}) {
  const prisma = {
    organizationSetting: {
      findUnique: overrides.findUnique ?? jest.fn().mockResolvedValue(null),
      upsert: overrides.upsert ?? jest.fn(),
    },
    organizationModule: {
      findMany:
        overrides.findManyModules ??
        jest.fn().mockResolvedValue([{ module: 'TMS_CORE' }]),
    },
  };
  return {
    prisma,
    service: new OrganizationSettingsService(
      prisma as unknown as PrismaService,
    ),
  };
}

describe('OrganizationSettingsService', () => {
  const orgId = 'org-1';

  beforeEach(() => {
    invalidateOrganizationSettings(orgId);
  });

  it('devuelve los valores genéricos cuando no hay fila', async () => {
    const { service } = createService({});
    await expect(service.get(orgId, 'SEQUENCES')).resolves.toEqual(
      DEFAULT_SEQUENCES_SETTINGS,
    );
  });

  it('completa un JSON incompleto con los valores por defecto', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      config: { orderFolio: { prefix: 'GD' } },
    });
    const { service } = createService({ findUnique });
    await expect(service.get(orgId, 'SEQUENCES')).resolves.toEqual({
      ...DEFAULT_SEQUENCES_SETTINGS,
      orderFolio: { ...DEFAULT_SEQUENCES_SETTINGS.orderFolio, prefix: 'GD' },
    });
  });

  it('rechaza una sección inválida', async () => {
    const { service } = createService({});
    await expect(service.get(orgId, 'OTRA' as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.update(orgId, 'OTRA' as never, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza tiquete sin el módulo de báscula', async () => {
    const findManyModules = jest
      .fn()
      .mockResolvedValue([{ module: 'TMS_CORE' }]);
    const { service } = createService({ findManyModules });
    await expect(service.get(orgId, 'TICKET')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('guarda vacío el encabezado del tiquete sin texto', async () => {
    const findManyModules = jest
      .fn()
      .mockResolvedValue([{ module: 'TMS_CORE' }, { module: 'WEIGHING' }]);
    const { service } = createService({
      findManyModules,
      upsert: jest.fn().mockResolvedValue({}),
    });
    invalidateOrganizationModules(orgId);
    const updated = await service.update(orgId, 'TICKET', {
      header: { legalName: '   ', taxId: '', address: ' Calle 1 ' },
    });
    expect(updated.header).toEqual({
      legalName: null,
      taxId: null,
      facilityName: null,
      address: 'Calle 1',
      phone: null,
    });
  });

  it('guarda el prefijo en mayúsculas', async () => {
    const { service } = createService({
      upsert: jest.fn().mockResolvedValue({}),
    });
    const updated = await service.update(orgId, 'SEQUENCES', {
      orderFolio: { prefix: ' gd ' },
    });
    expect(updated.orderFolio.prefix).toBe('GD');
  });

  it('valida y normaliza la sección antes de guardarla', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    const { service } = createService({ upsert });
    await expect(
      service.update(orgId, 'SEQUENCES', {
        orderFolio: { prefix: 'GD', resetYearly: true, includeYear: false },
      }),
    ).rejects.toThrow('El reinicio anual requiere incluir el año.');
    expect(upsert).not.toHaveBeenCalled();

    const updated = await service.update(orgId, 'SEQUENCES', {
      orderFolio: {
        prefix: 'GD',
        digits: 5,
        includeYear: true,
        resetYearly: true,
        startAt: 10,
      },
    });
    expect(updated.orderFolio).toMatchObject({
      prefix: 'GD',
      includeYear: true,
      resetYearly: true,
      startAt: 10,
    });
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
