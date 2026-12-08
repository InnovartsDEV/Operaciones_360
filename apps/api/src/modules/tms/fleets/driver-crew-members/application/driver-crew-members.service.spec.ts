import { ConflictException, NotFoundException } from '@nestjs/common';
import type { DriverRepositoryPort } from '../../drivers/domain/ports/driver.repository.port';
import type { DriverCrewMember } from '../domain/entities/driver-crew-member.entity';
import type { DriverCrewMemberRepositoryPort } from '../domain/ports/driver-crew-member.repository.port';
import { DriverCrewMembersService } from './driver-crew-members.service';

function makeMember(
  overrides: Partial<DriverCrewMember> = {},
): DriverCrewMember {
  return {
    id: 'crew-1',
    organizationId: 'org-1',
    driverId: null,
    name: 'Pedro',
    documentNumber: '1020304050',
    role: null,
    email: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  };
}

function makeService(
  options: {
    byDocument?: DriverCrewMember | null;
    byId?: DriverCrewMember | null;
  } = {},
) {
  const repository = {
    create: jest
      .fn()
      .mockImplementation((organizationId: string, dto: object) =>
        Promise.resolve(makeMember({ organizationId, ...dto })),
      ),
    findAll: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(options.byId ?? null),
    findByDocument: jest.fn().mockResolvedValue(options.byDocument ?? null),
    update: jest
      .fn()
      .mockImplementation((id: string, dto: object) =>
        Promise.resolve(makeMember({ id, ...dto })),
      ),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const driverRepository = {
    findById: jest.fn().mockResolvedValue(null),
  };
  const service = new DriverCrewMembersService(
    repository as unknown as DriverCrewMemberRepositoryPort,
    driverRepository as unknown as DriverRepositoryPort,
  );
  return { service, repository };
}

describe('DriverCrewMembersService', () => {
  describe('create', () => {
    it('crea el auxiliar cuando el documento está libre', async () => {
      const { service, repository } = makeService();

      await service.create('org-1', {
        name: 'Pedro',
        documentNumber: '1020304050',
      });

      expect(repository.findByDocument).toHaveBeenCalledWith(
        'org-1',
        '1020304050',
      );
      expect(repository.create).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ documentNumber: '1020304050' }),
      );
    });

    it('rechaza con 409 si el documento ya existe en la organización', async () => {
      const { service, repository } = makeService({
        byDocument: makeMember(),
      });

      const attempt = service.create('org-1', {
        name: 'Otro',
        documentNumber: '1020304050',
      });

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un auxiliar con el documento 1020304050.',
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('recorta espacios alrededor y los usa para detectar el duplicado', async () => {
      const { service, repository } = makeService({
        byDocument: makeMember(),
      });

      await expect(
        service.create('org-1', {
          name: 'Otro',
          documentNumber: '  1020304050  ',
        }),
      ).rejects.toThrow('Ya existe un auxiliar con el documento 1020304050.');
      expect(repository.findByDocument).toHaveBeenCalledWith(
        'org-1',
        '1020304050',
      );
    });

    it('persiste el documento ya recortado', async () => {
      const { service, repository } = makeService();

      await service.create('org-1', {
        name: 'Pedro',
        documentNumber: ' 1020304050 ',
      });

      expect(repository.create).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ documentNumber: '1020304050' }),
      );
    });

    it('permite el mismo documento en otra organización', async () => {
      const { service, repository } = makeService({ byDocument: null });

      await service.create('org-2', {
        name: 'Pedro',
        documentNumber: '1020304050',
      });

      expect(repository.findByDocument).toHaveBeenCalledWith(
        'org-2',
        '1020304050',
      );
      expect(repository.create).toHaveBeenCalled();
    });

    it('traduce P2002 del repositorio a 409', async () => {
      const { service, repository } = makeService();
      repository.create.mockRejectedValue({ code: 'P2002' });

      const attempt = service.create('org-1', {
        name: 'Pedro',
        documentNumber: '1020304050',
      });

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un auxiliar con el documento 1020304050.',
      );
    });

    it('relanza errores del repositorio que no son de unicidad', async () => {
      const { service, repository } = makeService();
      const failure = new Error('boom');
      repository.create.mockRejectedValue(failure);

      await expect(
        service.create('org-1', {
          name: 'Pedro',
          documentNumber: '1020304050',
        }),
      ).rejects.toBe(failure);
    });
  });

  describe('update', () => {
    it('no valida unicidad si el documento no viene en el cuerpo', async () => {
      const { service, repository } = makeService({ byId: makeMember() });

      await service.update('crew-1', 'org-1', { name: 'Nuevo nombre' });

      expect(repository.findByDocument).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith('crew-1', {
        name: 'Nuevo nombre',
      });
    });

    it('no valida unicidad si el documento es el mismo', async () => {
      const { service, repository } = makeService({ byId: makeMember() });

      await service.update('crew-1', 'org-1', { documentNumber: '1020304050' });

      expect(repository.findByDocument).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalled();
    });

    it('no choca consigo mismo cuando reenvía su documento con espacios', async () => {
      const { service, repository } = makeService({
        byId: makeMember(),
        byDocument: makeMember(),
      });

      await service.update('crew-1', 'org-1', {
        documentNumber: ' 1020304050 ',
      });

      expect(repository.update).toHaveBeenCalledWith('crew-1', {
        documentNumber: '1020304050',
      });
    });

    it('rechaza con 409 si el nuevo documento pertenece a otro auxiliar', async () => {
      const { service, repository } = makeService({
        byId: makeMember(),
        byDocument: makeMember({ id: 'crew-2', documentNumber: '999' }),
      });

      const attempt = service.update('crew-1', 'org-1', {
        documentNumber: '999',
      });

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un auxiliar con el documento 999.',
      );
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('permite cambiar a un documento libre y lo persiste recortado', async () => {
      const { service, repository } = makeService({ byId: makeMember() });

      await service.update('crew-1', 'org-1', { documentNumber: ' 555 ' });

      expect(repository.findByDocument).toHaveBeenCalledWith('org-1', '555');
      expect(repository.update).toHaveBeenCalledWith('crew-1', {
        documentNumber: '555',
      });
    });

    it('traduce P2002 del repositorio a 409', async () => {
      const { service, repository } = makeService({ byId: makeMember() });
      repository.update.mockRejectedValue({ code: 'P2002' });

      const attempt = service.update('crew-1', 'org-1', {
        documentNumber: '555',
      });

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un auxiliar con el documento 555.',
      );
    });

    it('responde 404 si el auxiliar es de otra organización', async () => {
      const { service } = makeService({
        byId: makeMember({ organizationId: 'org-2' }),
      });

      await expect(
        service.update('crew-1', 'org-1', { documentNumber: '555' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('elimina un auxiliar existente de la organización', async () => {
      const { service, repository } = makeService({ byId: makeMember() });

      await service.remove('crew-1', 'org-1');

      expect(repository.remove).toHaveBeenCalledWith('crew-1');
    });

    it('responde 404 si el auxiliar no existe', async () => {
      const { service, repository } = makeService({ byId: null });

      await expect(service.remove('crew-1', 'org-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.remove).not.toHaveBeenCalled();
    });
  });
});
