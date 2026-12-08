import type { StoredVehicleDocument } from '../../domain/vehicle-documents';
import { PrismaVehicleRepository } from './prisma-vehicle.repository';

const OLD: StoredVehicleDocument = {
  storagePath: 'old.pdf',
  fileName: 'old.pdf',
  mimeType: 'application/pdf',
  expiresAt: '2026-01-01',
  uploadedAt: '2025-01-01T00:00:00.000Z',
  uploadedBy: 'STAFF',
  uploadedByUserId: null,
};
const NEW: StoredVehicleDocument = {
  ...OLD,
  storagePath: 'new.pdf',
  expiresAt: '2027-01-01',
};

type DocumentRow = {
  type: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  expiresAt: Date | null;
  uploadedAt: Date | null;
  uploadedBy: 'STAFF' | 'DRIVER';
  uploadedByUserId: string | null;
};

function toRow(type: string, document: StoredVehicleDocument): DocumentRow {
  return {
    type,
    storagePath: document.storagePath,
    fileName: document.fileName,
    mimeType: document.mimeType,
    expiresAt: new Date(`${document.expiresAt}T00:00:00.000Z`),
    uploadedAt: new Date(document.uploadedAt),
    uploadedBy: document.uploadedBy,
    uploadedByUserId: document.uploadedByUserId,
  };
}

function build(
  locked: unknown[],
  initial: Record<string, StoredVehicleDocument>,
) {
  let rows = Object.entries(initial).map(([type, document]) =>
    toRow(type, document),
  );
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(locked),
    resourceDocument: {
      findMany: jest.fn(() => Promise.resolve([...rows])),
      upsert: jest.fn(
        ({
          where,
          create,
        }: {
          where: { vehicleId_type: { type: string } };
          create: DocumentRow;
        }) => {
          rows = [
            ...rows.filter((row) => row.type !== where.vehicleId_type.type),
            { ...create, type: where.vehicleId_type.type },
          ];
          return Promise.resolve();
        },
      ),
      deleteMany: jest.fn(({ where }: { where: { type: string } }) => {
        rows = rows.filter((row) => row.type !== where.type);
        return Promise.resolve();
      }),
    },
    vehicle: {
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({
          id: 'veh-1',
          organizationId: 'org-1',
          plate: 'ABC123',
          name: null,
          vehicleTypeId: null,
          isActive: true,
          documents: [...rows],
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
    },
  };
  const prisma = {
    $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  return { repository: new PrismaVehicleRepository(prisma as never), tx };
}

describe('PrismaVehicleRepository documents', () => {
  it('replaces one type under a row lock and returns the previous document', async () => {
    const { repository, tx } = build([{ organization_id: 'org-1' }], {
      SOAT: OLD,
      TECNOMECANICA: OLD,
    });
    const change = await repository.setDocument('veh-1', 'SOAT', NEW);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.resourceDocument.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { vehicleId_type: { vehicleId: 'veh-1', type: 'SOAT' } },
      }),
    );
    expect(change?.previous).toEqual(OLD);
    expect(change?.vehicle.documents).toEqual({
      SOAT: NEW,
      TECNOMECANICA: OLD,
    });
  });

  it('removes one type and returns what was removed', async () => {
    const { repository, tx } = build([{ organization_id: 'org-1' }], {
      SOAT: OLD,
      TECNOMECANICA: OLD,
    });
    const change = await repository.removeDocument('veh-1', 'SOAT');
    expect(tx.resourceDocument.deleteMany).toHaveBeenCalledWith({
      where: { vehicleId: 'veh-1', type: 'SOAT' },
    });
    expect(change?.previous).toEqual(OLD);
    expect(change?.vehicle.documents).toEqual({ TECNOMECANICA: OLD });
  });

  it('returns null for a missing or deleted vehicle', async () => {
    const { repository, tx } = build([], {});
    await expect(repository.setDocument('veh-1', 'SOAT', NEW)).resolves.toBe(
      null,
    );
    expect(tx.resourceDocument.upsert).not.toHaveBeenCalled();
  });
});
