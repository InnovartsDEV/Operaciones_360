import type { PrismaService } from '../../../prisma/prisma.service';
import { WasteRequestsService } from './waste-requests.service';

jest.mock('../../../../lib/role-permissions', () => ({
  getEffectiveRoles: jest.fn(),
}));

function build(account: unknown) {
  const findFirst = jest.fn().mockResolvedValue(account);
  const prisma = { clientPortalAccount: { findFirst } };
  const service = new WasteRequestsService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    prisma as unknown as PrismaService,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, findFirst };
}

describe('WasteRequestsService.findPortalClientProfile', () => {
  it('returns the client data linked to the user in the organization', async () => {
    const profile = {
      name: 'ACME SAS',
      documentNumber: '900123456',
      email: 'acme@example.com',
      phone: '3001234567',
    };
    const { service, findFirst } = build({ client: profile });

    const result = await service.findPortalClientProfile('org-1', 'user-1');

    expect(result).toEqual(profile);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          userId: 'user-1',
          client: { deletedAt: null },
        },
      }),
    );
  });

  it('returns null when the user has no portal account in the organization', async () => {
    const { service } = build(null);

    await expect(
      service.findPortalClientProfile('org-2', 'user-1'),
    ).resolves.toBeNull();
  });

  it('keeps null fields of a client without document, email or phone', async () => {
    const profile = {
      name: 'ACME SAS',
      documentNumber: null,
      email: null,
      phone: null,
    };
    const { service } = build({ client: profile });

    await expect(
      service.findPortalClientProfile('org-1', 'user-1'),
    ).resolves.toEqual(profile);
  });
});
