export const CLIENT_PORTAL_PROVISIONING_PORT = Symbol(
  'CLIENT_PORTAL_PROVISIONING_PORT',
);

export type ClientPortalProvisioningIntent = 'PORTAL_ACCESS' | 'QUOTATION';

export interface ClientPortalProvisioningPort {
  ensureAccountAndInvite(
    organizationId: string,
    clientId: string,
    email: string,
    name: string,
    intent: ClientPortalProvisioningIntent,
  ): Promise<void>;
}
