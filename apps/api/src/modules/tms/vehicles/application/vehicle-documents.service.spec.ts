import { unlink } from 'fs/promises';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Vehicle } from '../domain/entities/vehicle.entity';
import type { VehicleRepositoryPort } from '../domain/ports/vehicle.repository.port';
import type { StoredVehicleDocument } from '../domain/vehicle-documents';
import { VehicleDocumentsService } from './vehicle-documents.service';
import type { VehicleDocumentCatalogService } from './vehicle-document-catalog.service';

jest.mock('fs/promises', () => ({
  ...jest.requireActual<typeof import('fs/promises')>('fs/promises'),
  unlink: jest.fn(() => Promise.resolve()),
}));

const unlinkMock = jest.mocked(unlink);

const ORG = 'org-1';
const CATALOG = [
  {
    code: 'SOAT',
    label: 'SOAT',
    active: true,
    required: true,
    requiresExpiry: true,
  },
  {
    code: 'TECNOMECANICA',
    label: 'Revisión técnico-mecánica',
    active: true,
    required: true,
    requiresExpiry: true,
  },
  {
    code: 'POLIZA_AMBIENTAL',
    label: 'Póliza ambiental',
    active: true,
    required: true,
    requiresExpiry: true,
  },
];
const OLD_DOC: StoredVehicleDocument = {
  storagePath: 'old.pdf',
  fileName: 'soat-viejo.pdf',
  mimeType: 'application/pdf',
  expiresAt: '2026-01-10',
  uploadedAt: '2025-01-10T10:00:00.000Z',
  uploadedBy: 'STAFF',
  uploadedByUserId: 'staff-1',
};

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    organizationId: ORG,
    clientId: null,
    plate: 'ABC123',
    internalCode: null,
    kind: 'VEHICLE',
    usageUnit: 'KILOMETERS',
    capacityKg: null,
    capacityM3: null,
    name: 'Camión 1',
    codigoRunt: null,
    vehicleTypeId: null,
    axleConfigurationId: null,
    axleConfiguration: null,
    isActive: true,
    requiresExitWeighing: true,
    tareWeight: null,
    documents: { SOAT: OLD_DOC },
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const newFile = {
  filename: 'new.pdf',
  originalname: 'soat 2026.pdf',
  mimetype: 'application/pdf',
  path: '/uploads/new.pdf',
} as Express.Multer.File;

function build(vehicle: Vehicle | null = makeVehicle()) {
  const repo = {
    findById: jest.fn(() => Promise.resolve(vehicle)),
    setDocument: jest.fn(
      (_id: string, type: string, document: StoredVehicleDocument) => {
        const current = vehicle!;
        return Promise.resolve({
          vehicle: {
            ...current,
            documents: { ...current.documents, [type]: document },
          },
          previous:
            (current.documents as Record<string, StoredVehicleDocument>)[
              type
            ] ?? null,
        });
      },
    ),
    removeDocument: jest.fn((_id: string, type: string) => {
      const current = vehicle!;
      const documents = { ...current.documents } as Record<
        string,
        StoredVehicleDocument
      >;
      const previous = documents[type] ?? null;
      delete documents[type];
      return Promise.resolve({
        vehicle: { ...current, documents },
        previous,
      });
    }),
  };
  const fileStorage = { resolvePath: jest.fn((p: string) => `/uploads/${p}`) };
  const catalog = {
    findActive: jest.fn(() => Promise.resolve(CATALOG)),
    findAll: jest.fn(() => Promise.resolve(CATALOG)),
  };
  const service = new VehicleDocumentsService(
    repo as unknown as VehicleRepositoryPort,
    fileStorage as never,
    catalog as unknown as VehicleDocumentCatalogService,
  );
  return { service, repo, catalog };
}

function uploadInput(overrides: Record<string, unknown> = {}) {
  return {
    vehicleId: 'veh-1',
    organizationId: ORG,
    type: 'SOAT',
    file: newFile,
    expiresAt: '2027-01-10',
    uploadedBy: 'STAFF' as const,
    userId: 'staff-2',
    ...overrides,
  };
}

beforeEach(() => {
  unlinkMock.mockClear();
});

describe('VehicleDocumentsService.upload', () => {
  it('replaces the document and deletes the old file only after the DB update succeeded', async () => {
    const { service, repo } = build();
    const vehicle = await service.upload(uploadInput());
    const anyString: unknown = expect.any(String);

    expect(repo.setDocument).toHaveBeenCalledWith('veh-1', 'SOAT', {
      storagePath: 'new.pdf',
      fileName: 'soat 2026.pdf',
      mimeType: 'application/pdf',
      expiresAt: '2027-01-10',
      uploadedAt: anyString,
      uploadedBy: 'STAFF',
      uploadedByUserId: 'staff-2',
    });
    expect(vehicle.documents.SOAT?.storagePath).toBe('new.pdf');
    expect(unlinkMock).toHaveBeenCalledTimes(1);
    expect(unlinkMock).toHaveBeenCalledWith('/uploads/old.pdf');
    expect(repo.setDocument.mock.invocationCallOrder[0]).toBeLessThan(
      unlinkMock.mock.invocationCallOrder[0],
    );
  });

  it('does not delete anything when there was no previous file', async () => {
    const { service } = build(makeVehicle({ documents: {} }));
    await service.upload(uploadInput({ type: 'TECNOMECANICA' }));
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('deletes the new file and keeps the old one when the DB update fails', async () => {
    const { service, repo } = build();
    repo.setDocument.mockRejectedValueOnce(new Error('db down'));
    await expect(service.upload(uploadInput())).rejects.toThrow('db down');
    expect(unlinkMock).toHaveBeenCalledTimes(1);
    expect(unlinkMock).toHaveBeenCalledWith(newFile.path);
    expect(unlinkMock).not.toHaveBeenCalledWith('/uploads/old.pdf');
  });

  it('deletes the new file when the vehicle disappears during the update', async () => {
    const { service, repo } = build();
    repo.setDocument.mockResolvedValueOnce(null as never);
    await expect(service.upload(uploadInput())).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(unlinkMock).toHaveBeenCalledWith(newFile.path);
    expect(unlinkMock).not.toHaveBeenCalledWith('/uploads/old.pdf');
  });

  it.each([
    ['an unknown type', { type: 'LICENCIA' }],
    [
      'a disallowed mime type',
      { file: { ...newFile, mimetype: 'text/plain' } },
    ],
    ['an impossible date', { expiresAt: '2026-02-30' }],
    ['a date before 2000', { expiresAt: '1999-12-31' }],
    ['a malformed date', { expiresAt: '10/01/2027' }],
    ['a missing date', { expiresAt: undefined }],
  ])('rejects %s and deletes the new file', async (_label, overrides) => {
    const { service, repo } = build();
    await expect(service.upload(uploadInput(overrides))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.setDocument).not.toHaveBeenCalled();
    expect(unlinkMock).toHaveBeenCalledTimes(1);
    expect(unlinkMock).toHaveBeenCalledWith(newFile.path);
  });

  it('rejects a missing file', async () => {
    const { service, repo } = build();
    await expect(
      service.upload(uploadInput({ file: undefined })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.setDocument).not.toHaveBeenCalled();
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('rejects a vehicle from another organization and deletes the new file', async () => {
    const { service, repo } = build(makeVehicle({ organizationId: 'org-2' }));
    await expect(service.upload(uploadInput())).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repo.setDocument).not.toHaveBeenCalled();
    expect(unlinkMock).toHaveBeenCalledWith(newFile.path);
  });
});

describe('VehicleDocumentsService.remove', () => {
  it('deletes the stored file after the DB update', async () => {
    const { service, repo } = build();
    const vehicle = await service.remove('veh-1', ORG, 'SOAT');
    expect(vehicle.documents.SOAT).toBeUndefined();
    expect(unlinkMock).toHaveBeenCalledWith('/uploads/old.pdf');
    expect(repo.removeDocument.mock.invocationCallOrder[0]).toBeLessThan(
      unlinkMock.mock.invocationCallOrder[0],
    );
  });

  it('returns 404 when the document does not exist', async () => {
    const { service, repo } = build();
    await expect(
      service.remove('veh-1', ORG, 'TECNOMECANICA'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.removeDocument).not.toHaveBeenCalled();
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('keeps the file when the DB update fails', async () => {
    const { service, repo } = build();
    repo.removeDocument.mockRejectedValueOnce(new Error('db down'));
    await expect(service.remove('veh-1', ORG, 'SOAT')).rejects.toThrow(
      'db down',
    );
    expect(unlinkMock).not.toHaveBeenCalled();
  });
});

describe('VehicleDocumentsService.resolveFile', () => {
  it('resolves the stored file of the organization vehicle', async () => {
    const { service } = build();
    await expect(service.resolveFile('veh-1', ORG, 'SOAT')).resolves.toEqual({
      absolutePath: '/uploads/old.pdf',
      mimeType: 'application/pdf',
      fileName: 'soat-viejo.pdf',
    });
  });

  it('returns 404 for another organization or a missing document', async () => {
    await expect(
      build(makeVehicle({ organizationId: 'org-2' })).service.resolveFile(
        'veh-1',
        ORG,
        'SOAT',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      build().service.resolveFile('veh-1', ORG, 'POLIZA_AMBIENTAL'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('VehicleDocumentsService views', () => {
  it('exposes catalog documents without storage paths', async () => {
    const { service } = build();
    const response = await service.toResponse(
      makeVehicle(),
      new Date('2026-09-26T15:00:00.000Z'),
    );
    expect(response.documents).toHaveLength(3);
    expect(response.documents[0]).toMatchObject({
      type: 'SOAT',
      label: 'SOAT',
      required: true,
      requiresExpiry: true,
      status: 'VENCIDO',
      hasFile: true,
    });
    expect(JSON.stringify(response)).not.toContain('old.pdf');
  });

  it('uses the active catalog of the organization and allows optional expiry', async () => {
    const { service, repo, catalog } = build(makeVehicle({ documents: {} }));
    catalog.findActive.mockResolvedValueOnce([
      {
        code: 'CUSTOM',
        label: 'Documento propio',
        active: true,
        required: false,
        requiresExpiry: false,
      },
    ]);
    repo.setDocument.mockResolvedValueOnce({
      vehicle: makeVehicle(),
      previous: null,
    } as never);

    await service.upload(uploadInput({ type: 'CUSTOM', expiresAt: undefined }));
    expect(repo.setDocument).toHaveBeenCalledWith(
      'veh-1',
      'CUSTOM',
      expect.objectContaining({ expiresAt: null }),
    );
  });

  it('rejects a catalog document that is inactive when uploading', async () => {
    const { service, repo, catalog } = build();
    catalog.findActive.mockResolvedValueOnce([]);
    await expect(service.upload(uploadInput())).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repo.setDocument).not.toHaveBeenCalled();
  });
});
