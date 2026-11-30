import { ConflictException } from '@nestjs/common';
import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
import type { TransportationCompany } from '../domain/entities/transportation-company.entity';
import type { TransportationCompanyRepositoryPort } from '../domain/ports/transportation-company.repository.port';
import { TransportationCompaniesService } from './transportation-companies.service';

const ORG = 'org-1';

function makeCompany(
  overrides: Partial<TransportationCompany> = {},
): TransportationCompany {
  return {
    id: 'comp-1',
    organizationId: ORG,
    name: 'Transportes SA',
    typeDocument: 'NIT',
    numberDocument: '900123456',
    country: 'Colombia',
    deparment: 'Antioquia',
    city: 'Medellín',
    address: 'Calle 1',
    isOwnFleet: false,
    isActive: true,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    phones: [],
    emails: [],
    ...overrides,
  };
}

const createDto: CreateTransportationCompany = {
  name: 'Transportes SA',
  typeDocument: 'NIT',
  numberDocument: ' 900123456 ',
  country: 'Colombia',
  deparment: 'Antioquia',
  city: 'Medellín',
  address: 'Calle 1',
  phones: [{ type: 'CELULAR', countryCode: '57', phone: '3001234567' }],
  emails: [{ type: 'PRINCIPAL', email: 'a@b.co' }],
};

function makeService() {
  const repo = {
    create: jest.fn((_org: string, dto: CreateTransportationCompany) =>
      Promise.resolve(makeCompany({ numberDocument: dto.numberDocument })),
    ),
    findAll: jest.fn(),
    findById: jest.fn(),
    findByDocument: jest.fn().mockResolvedValue(null),
    update: jest.fn((id: string, dto: UpdateTransportationCompany) =>
      Promise.resolve(
        makeCompany({ id, ...dto } as Partial<TransportationCompany>),
      ),
    ),
    setActive: jest.fn(),
    remove: jest.fn(),
  };
  const service = new TransportationCompaniesService(
    repo as unknown as TransportationCompanyRepositoryPort,
  );
  return { service, repo };
}

describe('TransportationCompaniesService', () => {
  describe('create', () => {
    it('crea con el número recortado cuando la llave está libre', async () => {
      const { service, repo } = makeService();

      await service.create(ORG, createDto);

      expect(repo.findByDocument).toHaveBeenCalledWith(ORG, 'NIT', '900123456');
      expect(repo.create).toHaveBeenCalledWith(
        ORG,
        expect.objectContaining({ numberDocument: '900123456' }),
      );
    });

    it('rechaza con 409 si ya existe una empresa con el mismo documento', async () => {
      const { service, repo } = makeService();
      repo.findByDocument.mockResolvedValue(makeCompany());

      const promise = service.create(ORG, createDto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe una empresa transportadora con el documento NIT 900123456.',
      );
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('indica que la empresa existente está inactiva', async () => {
      const { service, repo } = makeService();
      repo.findByDocument.mockResolvedValue(makeCompany({ isActive: false }));

      await expect(service.create(ORG, createDto)).rejects.toThrow(/inactiva/);
    });

    it('permite el mismo documento en otra organización', async () => {
      const { service, repo } = makeService();
      repo.findByDocument.mockImplementation((org: string) =>
        Promise.resolve(org === ORG ? makeCompany() : null),
      );

      await expect(service.create('org-2', createDto)).resolves.toBeDefined();
      expect(repo.findByDocument).toHaveBeenCalledWith(
        'org-2',
        'NIT',
        '900123456',
      );
    });

    it('convierte P2002 en 409 con el mismo mensaje', async () => {
      const { service, repo } = makeService();
      repo.create.mockRejectedValue({ code: 'P2002' });

      const promise = service.create(ORG, createDto);

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe una empresa transportadora con el documento NIT 900123456.',
      );
    });

    it('relanza errores distintos de P2002', async () => {
      const { service, repo } = makeService();
      const failure = new Error('boom');
      repo.create.mockRejectedValue(failure);

      await expect(service.create(ORG, createDto)).rejects.toBe(failure);
    });
  });

  describe('update', () => {
    it('no valida unicidad si la llave no cambia', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());

      await service.update('comp-1', ORG, {
        name: 'Nuevo nombre',
        typeDocument: 'NIT',
        numberDocument: ' 900123456 ',
      });

      expect(repo.findByDocument).not.toHaveBeenCalled();
      expect(repo.update).toHaveBeenCalledWith(
        'comp-1',
        expect.objectContaining({ numberDocument: '900123456' }),
      );
    });

    it('completa la llave con el número actual cuando solo cambia el tipo', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());

      await service.update('comp-1', ORG, { typeDocument: 'CC' });

      expect(repo.findByDocument).toHaveBeenCalledWith(ORG, 'CC', '900123456');
    });

    it('completa la llave con el tipo actual cuando solo cambia el número', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());

      await service.update('comp-1', ORG, { numberDocument: ' 900999999 ' });

      expect(repo.findByDocument).toHaveBeenCalledWith(ORG, 'NIT', '900999999');
      expect(repo.update).toHaveBeenCalledWith('comp-1', {
        numberDocument: '900999999',
      });
    });

    it('rechaza con 409 si la nueva llave pertenece a otra empresa', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());
      repo.findByDocument.mockResolvedValue(
        makeCompany({ id: 'comp-2', numberDocument: '900999999' }),
      );

      const promise = service.update('comp-1', ORG, {
        numberDocument: '900999999',
      });

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe una empresa transportadora con el documento NIT 900999999.',
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('excluye a la propia empresa de la validación', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());
      repo.findByDocument.mockResolvedValue(makeCompany({ id: 'comp-1' }));

      await expect(
        service.update('comp-1', ORG, { numberDocument: '900999999' }),
      ).resolves.toBeDefined();
    });

    it('convierte P2002 en 409 con el mismo mensaje', async () => {
      const { service, repo } = makeService();
      repo.findById.mockResolvedValue(makeCompany());
      repo.update.mockRejectedValue({ code: 'P2002' });

      const promise = service.update('comp-1', ORG, {
        numberDocument: '900999999',
      });

      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Ya existe una empresa transportadora con el documento NIT 900999999.',
      );
    });
  });
});
