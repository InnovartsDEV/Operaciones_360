import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Driver } from '../domain/entities/driver.entity';
import type { DriverRepositoryPort } from '../domain/ports/driver.repository.port';
import { DriversService } from './drivers.service';

const ORG = 'org-1';

function makeDriver(overrides: Partial<Driver> = {}): Driver {
  return {
    id: 'drv-1',
    organizationId: ORG,
    clientId: null,
    name: 'Juan',
    email: 'juan@example.com',
    phone: null,
    typeDocument: 'CC',
    numberDocument: '1020304050',
    isActive: true,
    companyId: null,
    userId: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    crewMembers: [],
    ...overrides,
  };
}

function makeService(
  options: { byId?: Driver | null; byDocument?: Driver | null } = {},
) {
  const repository = {
    create: jest
      .fn()
      .mockImplementation((organizationId: string, dto: Partial<Driver>) =>
        Promise.resolve(makeDriver({ ...dto, organizationId, id: 'drv-new' })),
      ),
    findAll: jest.fn(),
    findById: jest.fn().mockResolvedValue(options.byId ?? null),
    findByDocument: jest.fn().mockResolvedValue(options.byDocument ?? null),
    update: jest
      .fn()
      .mockImplementation((id: string, dto: Partial<Driver>) =>
        Promise.resolve(makeDriver({ ...dto, id })),
      ),
    setActive: jest.fn(),
    remove: jest.fn(),
  };
  const service = new DriversService(
    repository as unknown as DriverRepositoryPort,
  );
  return { service, repository };
}

const createDto = {
  name: 'Ana',
  email: 'ana@example.com',
  typeDocument: 'CC',
  numberDocument: ' 1020304050 ',
} as never;

describe('DriversService', () => {
  describe('create', () => {
    it('crea cuando la llave está libre y guarda el número normalizado', async () => {
      const { service, repository } = makeService();

      await service.create(ORG, createDto);

      expect(repository.findByDocument).toHaveBeenCalledWith(
        ORG,
        'CC',
        '1020304050',
      );
      expect(repository.create).toHaveBeenCalledWith(
        ORG,
        expect.objectContaining({ numberDocument: '1020304050' }),
      );
    });

    it('rechaza con 409 cuando ya existe el mismo tipo y número', async () => {
      const { service, repository } = makeService({
        byDocument: makeDriver(),
      });

      const promise = service.create(ORG, createDto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe un conductor con el documento CC 1020304050.',
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('permite el mismo número con otro tipo de documento', async () => {
      const { service, repository } = makeService();
      repository.findByDocument.mockImplementation(
        (_org: string, type: string) =>
          Promise.resolve(type === 'CC' ? makeDriver() : null),
      );

      await service.create(ORG, {
        ...(createDto as object),
        typeDocument: 'CE',
      } as never);

      expect(repository.findByDocument).toHaveBeenCalledWith(
        ORG,
        'CE',
        '1020304050',
      );
      expect(repository.create).toHaveBeenCalled();
    });

    it('indica que el existente está inactivo', async () => {
      const { service } = makeService({
        byDocument: makeDriver({ isActive: false }),
      });

      await expect(service.create(ORG, createDto)).rejects.toThrow(
        'Ya existe un conductor con el documento CC 1020304050. Está inactivo; reactívalo en lugar de crear uno nuevo.',
      );
    });

    it('normaliza el pasaporte a mayúsculas y choca con el existente', async () => {
      const { service, repository } = makeService();
      repository.findByDocument.mockImplementation(
        (_org: string, type: string, number: string) =>
          Promise.resolve(
            type === 'PASAPORTE' && number === 'AB123456'
              ? makeDriver({
                  typeDocument: 'PASAPORTE',
                  numberDocument: 'AB123456',
                })
              : null,
          ),
      );

      await expect(
        service.create(ORG, {
          ...(createDto as object),
          typeDocument: 'PASAPORTE',
          numberDocument: ' ab123456 ',
        } as never),
      ).rejects.toThrow(
        'Ya existe un conductor con el documento PASAPORTE AB123456.',
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('responde 409 cuando la base rechaza con P2002', async () => {
      const { service, repository } = makeService();
      repository.create.mockRejectedValue({ code: 'P2002' });

      const promise = service.create(ORG, createDto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe un conductor con el documento CC 1020304050.',
      );
    });

    it('relanza errores distintos de P2002', async () => {
      const { service, repository } = makeService();
      const boom = new Error('boom');
      repository.create.mockRejectedValue(boom);

      await expect(service.create(ORG, createDto)).rejects.toBe(boom);
    });

    it('la misma llave en otra organización no bloquea (consulta scoped)', async () => {
      const { service, repository } = makeService();

      await service.create('org-2', createDto);

      expect(repository.findByDocument).toHaveBeenCalledWith(
        'org-2',
        'CC',
        '1020304050',
      );
      expect(repository.create).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('no valida unicidad cuando la llave no cambia', async () => {
      const { service, repository } = makeService({ byId: makeDriver() });

      await service.update('drv-1', ORG, { name: 'Nuevo' } as never);

      expect(repository.findByDocument).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith('drv-1', {
        name: 'Nuevo',
      });
    });

    it('no valida cuando se envía la misma llave', async () => {
      const { service, repository } = makeService({ byId: makeDriver() });

      await service.update('drv-1', ORG, {
        typeDocument: 'CC',
        numberDocument: '1020304050',
      } as never);

      expect(repository.findByDocument).not.toHaveBeenCalled();
    });

    it('al cambiar solo el tipo completa la llave con el número actual', async () => {
      const { service, repository } = makeService({ byId: makeDriver() });

      await service.update('drv-1', ORG, { typeDocument: 'CE' } as never);

      expect(repository.findByDocument).toHaveBeenCalledWith(
        ORG,
        'CE',
        '1020304050',
      );
    });

    it('al cambiar solo el número completa la llave con el tipo actual', async () => {
      const { service, repository } = makeService({ byId: makeDriver() });

      await service.update('drv-1', ORG, {
        numberDocument: ' 999 ',
      } as never);

      expect(repository.findByDocument).toHaveBeenCalledWith(ORG, 'CC', '999');
      expect(repository.update).toHaveBeenCalledWith('drv-1', {
        numberDocument: '999',
      });
    });

    it('al pasar a PASAPORTE normaliza el número actual y lo persiste', async () => {
      const { service, repository } = makeService({
        byId: makeDriver({ numberDocument: 'ab123456' }),
      });

      await service.update('drv-1', ORG, {
        typeDocument: 'PASAPORTE',
      } as never);

      expect(repository.findByDocument).toHaveBeenCalledWith(
        ORG,
        'PASAPORTE',
        'AB123456',
      );
      expect(repository.update).toHaveBeenCalledWith('drv-1', {
        typeDocument: 'PASAPORTE',
        numberDocument: 'AB123456',
      });
    });

    it('rechaza con 409 si la llave pertenece a otro conductor', async () => {
      const { service, repository } = makeService({
        byId: makeDriver(),
        byDocument: makeDriver({ id: 'drv-2', numberDocument: '999' }),
      });

      const promise = service.update('drv-1', ORG, {
        numberDocument: '999',
      } as never);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe un conductor con el documento CC 999.',
      );
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('excluye al propio conductor de la comparación', async () => {
      const { service, repository } = makeService({
        byId: makeDriver({ numberDocument: ' 1020304050' }),
        byDocument: makeDriver({ id: 'drv-1' }),
      });

      await service.update('drv-1', ORG, { name: 'X' } as never);

      expect(repository.update).toHaveBeenCalledWith('drv-1', {
        name: 'X',
        numberDocument: '1020304050',
      });
    });

    it('indica inactivo cuando el otro conductor está inactivo', async () => {
      const { service } = makeService({
        byId: makeDriver(),
        byDocument: makeDriver({ id: 'drv-2', isActive: false }),
      });

      await expect(
        service.update('drv-1', ORG, { typeDocument: 'CE' } as never),
      ).rejects.toThrow('Está inactivo; reactívalo');
    });

    it('responde 409 cuando la base rechaza con P2002', async () => {
      const { service, repository } = makeService({ byId: makeDriver() });
      repository.update.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.update('drv-1', ORG, { numberDocument: '999' } as never),
      ).rejects.toThrow('Ya existe un conductor con el documento CC 999.');
    });

    it('lanza 404 si el conductor no pertenece a la organización', async () => {
      const { service } = makeService({
        byId: makeDriver({ organizationId: 'otra' }),
      });

      await expect(
        service.update('drv-1', ORG, { name: 'X' } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
