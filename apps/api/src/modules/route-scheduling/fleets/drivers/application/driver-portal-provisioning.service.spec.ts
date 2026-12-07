import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AuthService } from '@thallesp/nestjs-better-auth';
import type { PrismaService } from '../../../../platform/prisma/prisma.service';
import type { Auth } from '../../../../../lib/Auth';
import type { SchedulingNotificationPort } from '../../../domain/ports/scheduling-notification.port';
import { DriverPortalProvisioningService } from './driver-portal-provisioning.service';

jest.mock('@thallesp/nestjs-better-auth', () => ({ AuthService: class {} }));
jest.mock('../../../../../lib/system-settings-cache', () => ({
  getSystemSettings: jest.fn().mockResolvedValue({ passwordMinLength: 8 }),
}));

const baseDriver = {
  id: 'drv-1',
  organizationId: 'org-1',
  name: 'Juan',
  email: 'Juan@Example.com',
  isActive: true,
  userId: null as string | null,
};

function makeService(options: {
  driver?: Partial<typeof baseDriver>;
  existingUser?: { id: string; role: string | null } | null;
  accounts?: { id: string; providerId: string }[];
}) {
  const prisma = {
    driver: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ ...baseDriver, ...options.driver }),
      update: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(0),
    },
    member: { count: jest.fn().mockResolvedValue(0) },
    clientPortalAccount: { count: jest.fn().mockResolvedValue(0) },
    user: {
      findUnique: jest.fn().mockResolvedValue(options.existingUser ?? null),
      update: jest.fn().mockResolvedValue({}),
    },
    verification: { create: jest.fn().mockResolvedValue({}) },
  };
  const createUser = jest.fn().mockResolvedValue({ user: { id: 'user-new' } });
  const hash = jest.fn().mockResolvedValue('hashed-password');
  const findAccounts = jest.fn().mockResolvedValue(options.accounts ?? []);
  const updateAccount = jest.fn().mockResolvedValue({});
  const linkAccount = jest.fn().mockResolvedValue({});
  const authService = {
    api: { createUser },
    instance: {
      $context: Promise.resolve({
        password: { hash },
        internalAdapter: { findAccounts, updateAccount, linkAccount },
      }),
    },
  } as unknown as AuthService<Auth>;
  const config = { get: jest.fn() } as unknown as ConfigService;
  const notifyDriverPortalInvitation = jest.fn().mockResolvedValue(undefined);
  const notifications = {
    notifyDriverPortalInvitation,
  } as unknown as SchedulingNotificationPort;

  const service = new DriverPortalProvisioningService(
    authService,
    prisma as unknown as PrismaService,
    config,
    notifications,
  );
  return {
    service,
    prisma,
    createUser,
    notifyDriverPortalInvitation,
    hash,
    findAccounts,
    updateAccount,
    linkAccount,
  };
}

describe('DriverPortalProvisioningService.grantAccess', () => {
  it('creates a driver user, links it and sends the invitation', async () => {
    const { service, prisma, createUser, notifyDriverPortalInvitation } =
      makeService({});

    const result = await service.grantAccess('drv-1', 'org-1');

    const [[{ body }]] = createUser.mock.calls as [
      [{ body: { email: string } }],
    ];
    expect(body.email).toBe('juan@example.com');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-new' },
      data: { role: 'driver', emailVerified: true },
    });
    expect(prisma.driver.update).toHaveBeenCalledWith({
      where: { id: 'drv-1' },
      data: { userId: 'user-new' },
    });
    expect(notifyDriverPortalInvitation).toHaveBeenCalledWith(
      'juan@example.com',
      expect.stringContaining('/api/auth/reset-password/'),
      'org-1',
    );
    expect(result).toEqual({ userId: 'user-new', resent: false });
  });

  it('only resends the invitation when the driver already has access', async () => {
    const { service, prisma, createUser, notifyDriverPortalInvitation } =
      makeService({ driver: { userId: 'user-1' } });

    const result = await service.grantAccess('drv-1', 'org-1');

    expect(createUser).not.toHaveBeenCalled();
    expect(prisma.driver.update).not.toHaveBeenCalled();
    expect(notifyDriverPortalInvitation).toHaveBeenCalled();
    expect(result).toEqual({ userId: 'user-1', resent: true });
  });

  it('rejects an email that belongs to a staff or client account', async () => {
    const { service, notifyDriverPortalInvitation } = makeService({
      existingUser: { id: 'user-2', role: 'client' },
    });

    await expect(service.grantAccess('drv-1', 'org-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(notifyDriverPortalInvitation).not.toHaveBeenCalled();
  });

  it('reuses an existing driver user from another organization', async () => {
    const { service, createUser, prisma } = makeService({
      existingUser: { id: 'user-3', role: 'driver' },
    });

    await service.grantAccess('drv-1', 'org-1');

    expect(createUser).not.toHaveBeenCalled();
    expect(prisma.driver.update).toHaveBeenCalledWith({
      where: { id: 'drv-1' },
      data: { userId: 'user-3' },
    });
  });
});

describe('DriverPortalProvisioningService.setPassword', () => {
  it('creates a driver user and sets its password when there is no access yet', async () => {
    const { service, prisma, createUser, hash, updateAccount, linkAccount } =
      makeService({ accounts: [{ id: 'acc-1', providerId: 'credential' }] });

    const result = await service.setPassword('drv-1', 'org-1', 'S3cret123');

    expect(createUser).toHaveBeenCalled();
    expect(prisma.driver.update).toHaveBeenCalledWith({
      where: { id: 'drv-1' },
      data: { userId: 'user-new' },
    });
    expect(hash).toHaveBeenCalledWith('S3cret123');
    expect(updateAccount).toHaveBeenCalledWith('acc-1', {
      password: 'hashed-password',
    });
    expect(linkAccount).not.toHaveBeenCalled();
    expect(result).toEqual({ userId: 'user-new', created: true });
  });

  it('links a credential account when an existing driver user has none', async () => {
    const { service, prisma, createUser, linkAccount, updateAccount } =
      makeService({
        driver: { userId: 'user-1' },
        existingUser: { id: 'user-1', role: 'driver' },
        accounts: [],
      });

    const result = await service.setPassword('drv-1', 'org-1', 'S3cret123');

    expect(createUser).not.toHaveBeenCalled();
    expect(prisma.driver.update).not.toHaveBeenCalled();
    expect(linkAccount).toHaveBeenCalledWith({
      userId: 'user-1',
      providerId: 'credential',
      accountId: 'user-1',
      password: 'hashed-password',
    });
    expect(updateAccount).not.toHaveBeenCalled();
    expect(result).toEqual({ userId: 'user-1', created: false });
  });

  it('rejects an inactive driver', async () => {
    const { service } = makeService({ driver: { isActive: false } });

    await expect(
      service.setPassword('drv-1', 'org-1', 'S3cret123'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
