import { BadRequestException, ConflictException } from '@nestjs/common';
import type { CreateVehicle, FleetSettings } from '@repo/shared';
import type { VehicleRepositoryPort } from '../domain/ports/vehicle.repository.port';
import { VehiclesService } from './vehicles.service';

const ORG = 'org-1';
const VEHICLE_ID = 'vehicle-1';

interface BuildOptions {
  currentPlate?: string;
  existing?: { id: string; isActive: boolean } | null;
  createError?: unknown;
  updateError?: unknown;
  settings?: FleetSettings;
  currentInternalCode?: string | null;
}

const STRICT: FleetSettings = {
  requiresPlate: true,
  requiresAxleConfiguration: true,
  requiresTareWeight: true,
};
const FLEXIBLE: FleetSettings = {
  requiresPlate: false,
  requiresAxleConfiguration: false,
  requiresTareWeight: false,
};

function build(options: BuildOptions = {}) {
  const { currentPlate = 'ABC123', existing = null } = options;
  const repository = {
    create: options.createError
      ? jest.fn().mockRejectedValue(options.createError)
      : jest
          .fn()
          .mockImplementation((organizationId: string, dto: object) =>
            Promise.resolve({ id: VEHICLE_ID, organizationId, ...dto }),
          ),
    update: options.updateError
      ? jest.fn().mockRejectedValue(options.updateError)
      : jest
          .fn()
          .mockImplementation((id: string, dto: object) =>
            Promise.resolve({ id, ...dto }),
          ),
    findById: jest.fn().mockResolvedValue({
      id: VEHICLE_ID,
      organizationId: ORG,
      plate: currentPlate,
      internalCode: options.currentInternalCode ?? null,
      isActive: true,
      tareWeight: 12340,
      vehicleTypeId: 'type-1',
    }),
    findFleetSettings: jest.fn().mockResolvedValue(options.settings ?? STRICT),
    findByPlate: jest.fn().mockResolvedValue(existing),
    findAxleConfiguration: jest
      .fn()
      .mockResolvedValue({ id: 'axle-1', vehicleTypeId: 'type-1' }),
    findAll: jest.fn().mockResolvedValue([]),
    remove: jest.fn(),
    setActive: jest.fn(),
  };
  const service = new VehiclesService(
    repository as unknown as VehicleRepositoryPort,
  );
  return { service, repository };
}

const baseDto: CreateVehicle = {
  plate: 'abc-123',
  axleConfigurationId: 'axle-1',
  requiresExitWeighing: true,
  tareWeight: 12340,
};

describe('VehiclesService plate uniqueness', () => {
  describe('create', () => {
    it('stores the normalized plate when the key is free', async () => {
      const { service, repository } = build();

      const result = await service.create(ORG, baseDto);

      expect(repository.findByPlate).toHaveBeenCalledWith(ORG, 'ABC123');
      expect(repository.create).toHaveBeenCalledWith(
        ORG,
        expect.objectContaining({ plate: 'ABC123' }),
      );
      expect(result.plate).toBe('ABC123');
    });

    it('throws Conflict when the normalized plate is taken', async () => {
      const { service, repository } = build({
        existing: { id: 'other', isActive: true },
      });

      const attempt = service.create(ORG, { ...baseDto, plate: 'abc-123' });

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un vehículo con la placa "ABC123".',
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('mentions the inactive state when the existing vehicle is inactive', async () => {
      const { service } = build({ existing: { id: 'other', isActive: false } });

      await expect(service.create(ORG, baseDto)).rejects.toThrow(/inactivo/);
    });

    it('throws BadRequest when the plate is empty after normalizing', async () => {
      const { service, repository } = build();

      await expect(
        service.create(ORG, { ...baseDto, plate: ' - - ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.findByPlate).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('allows the plate when it only exists in another organization', async () => {
      const { service, repository } = build({ existing: null });

      await service.create('org-2', baseDto);

      expect(repository.findByPlate).toHaveBeenCalledWith('org-2', 'ABC123');
      expect(repository.create).toHaveBeenCalledTimes(1);
    });

    it('maps a P2002 from the repository to Conflict', async () => {
      const { service } = build({
        createError: Object.assign(new Error('unique'), { code: 'P2002' }),
      });

      const attempt = service.create(ORG, baseDto);

      await expect(attempt).rejects.toBeInstanceOf(ConflictException);
      await expect(attempt).rejects.toThrow(
        'Ya existe un vehículo con la placa "ABC123".',
      );
    });

    it('rethrows other repository errors', async () => {
      const boom = new Error('boom');
      const { service } = build({ createError: boom });

      await expect(service.create(ORG, baseDto)).rejects.toBe(boom);
    });
  });

  describe('update', () => {
    it('does not validate uniqueness when the plate is not sent', async () => {
      const { service, repository } = build();

      await service.update(VEHICLE_ID, ORG, { name: 'Camion' });

      expect(repository.findByPlate).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        name: 'Camion',
      });
    });

    it('does not validate uniqueness when the plate keeps its value in another format', async () => {
      const { service, repository } = build({
        existing: { id: VEHICLE_ID, isActive: true },
      });

      await service.update(VEHICLE_ID, ORG, { plate: 'abc 123' });

      expect(repository.findByPlate).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        plate: 'ABC123',
      });
    });

    it('throws Conflict when changing to a plate owned by another vehicle', async () => {
      const { service, repository } = build({
        existing: { id: 'other', isActive: true },
      });

      await expect(
        service.update(VEHICLE_ID, ORG, { plate: 'xyz-999' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.findByPlate).toHaveBeenCalledWith(ORG, 'XYZ999');
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('does not conflict with itself when the lookup returns the same vehicle', async () => {
      const { service, repository } = build({
        currentPlate: 'OLD111',
        existing: { id: VEHICLE_ID, isActive: true },
      });

      await service.update(VEHICLE_ID, ORG, { plate: 'xyz-999' });

      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        plate: 'XYZ999',
      });
    });

    it('allows changing to a free plate', async () => {
      const { service, repository } = build({ existing: null });

      await service.update(VEHICLE_ID, ORG, { plate: 'xyz-999' });

      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        plate: 'XYZ999',
      });
    });

    it('throws BadRequest when the new plate is empty after normalizing', async () => {
      const { service, repository } = build();

      await expect(
        service.update(VEHICLE_ID, ORG, { plate: '  ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('maps a P2002 from the repository to Conflict', async () => {
      const { service } = build({
        existing: null,
        updateError: Object.assign(new Error('unique'), { code: 'P2002' }),
      });

      await expect(
        service.update(VEHICLE_ID, ORG, { plate: 'xyz-999' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('fleet settings', () => {
    it('keeps requiring tare and axle configuration where the company asks for them', async () => {
      const { service } = build();

      await expect(
        service.create(ORG, { ...baseDto, tareWeight: null }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.create(ORG, { ...baseDto, axleConfigurationId: null }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('creates equipment without plate, axle configuration or tare when the company does not require them', async () => {
      const { service, repository } = build({ settings: FLEXIBLE });

      await service.create(ORG, {
        internalCode: ' EQ-01 ',
        vehicleTypeId: 'type-9',
        usageUnit: 'HOURS',
        requiresExitWeighing: false,
      });

      expect(repository.findByPlate).not.toHaveBeenCalled();
      expect(repository.findAxleConfiguration).not.toHaveBeenCalled();
      expect(repository.create).toHaveBeenCalledWith(
        ORG,
        expect.objectContaining({
          plate: null,
          internalCode: 'EQ-01',
          vehicleTypeId: 'type-9',
          usageUnit: 'HOURS',
        }),
      );
    });

    it('requires a plate or an internal code', async () => {
      const { service, repository } = build({ settings: FLEXIBLE });

      await expect(
        service.create(ORG, { plate: ' ', requiresExitWeighing: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('requires the plate when the company asks for it, even with an internal code', async () => {
      const { service } = build();

      await expect(
        service.create(ORG, { ...baseDto, plate: null, internalCode: 'EQ-01' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lets a flexible company remove the plate when the equipment has an internal code', async () => {
      const { service, repository } = build({
        settings: FLEXIBLE,
        currentInternalCode: 'EQ-01',
      });

      await service.update(VEHICLE_ID, ORG, { plate: null });

      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        plate: null,
      });
    });

    it('does not leave equipment without plate and internal code', async () => {
      const { service, repository } = build({ settings: FLEXIBLE });

      await expect(
        service.update(VEHICLE_ID, ORG, { plate: null }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('drops the axle configuration of the old type when a flexible company changes the type', async () => {
      const { service, repository } = build({ settings: FLEXIBLE });

      await service.update(VEHICLE_ID, ORG, { vehicleTypeId: 'type-2' });

      expect(repository.update).toHaveBeenCalledWith(VEHICLE_ID, {
        vehicleTypeId: 'type-2',
        axleConfigurationId: null,
      });
    });
  });
});
