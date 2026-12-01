import type { Prisma } from '@prisma/client';

type ClientLookup = Pick<Prisma.TransactionClient, 'client'>;

export type ClientTariffKeys = {
  organizationId: string;
  clientId: string;
  tariffId: string;
};

export async function clientTariffKeys(
  db: ClientLookup,
  clientId: string,
  tariffId: string,
): Promise<ClientTariffKeys> {
  const { organizationId } = await db.client.findUniqueOrThrow({
    where: { id: clientId },
    select: { organizationId: true },
  });
  return { organizationId, clientId, tariffId };
}
