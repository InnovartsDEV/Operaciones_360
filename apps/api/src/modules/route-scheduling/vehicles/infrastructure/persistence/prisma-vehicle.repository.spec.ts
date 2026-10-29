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

function row(documents: unknown) {
  return {
    id: 'veh-1',
    organizationId: 'org-1',
    plate: 'ABC123',
    name: null,
    vehicleTypeId: null,
    isActive: true,
    documents,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function build(locked: unknown[]) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue(locked),
    vehicle: {
      update: jest.fn(({ data }: { data: { documents: unknown } }) =>
        Promise.resolve(row(data.documents)),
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
    const { repository, tx } = build([
      { documents: { SOAT: OLD, TECNOMECANICA: OLD } },
    ]);
    const change = await repository.setDocument('veh-1', 'SOAT', NEW);
    expect(tx.vehicle.update).toHaveBeenCalledWith({
      where: { id: 'veh-1' },
      data: { documents: { SOAT: NEW, TECNOMECANICA: OLD } },
      include: expect.any(Object) as unknown,
    });
    expect(change?.previous).toEqual(OLD);
    expect(change?.vehicle.documents).toEqual({
      SOAT: NEW,
      TECNOMECANICA: OLD,
    });
  });

  it('removes one type and returns what was removed', async () => {
    const { repository, tx } = build([
      { documents: { SOAT: OLD, TECNOMECANICA: OLD } },
    ]);
    const change = await repository.removeDocument('veh-1', 'SOAT');
    expect(tx.vehicle.update).toHaveBeenCalledWith({
      where: { id: 'veh-1' },
      data: { documents: { TECNOMECANICA: OLD } },
      include: expect.any(Object) as unknown,
    });
    expect(change?.previous).toEqual(OLD);
  });

  it('returns null for a missing or deleted vehicle', async () => {
    const { repository, tx } = build([]);
    await expect(repository.setDocument('veh-1', 'SOAT', NEW)).resolves.toBe(
      null,
    );
    expect(tx.vehicle.update).not.toHaveBeenCalled();
  });
});
