export const CLIENT_PORTAL_PROVISIONING_PORT = Symbol(
  'CLIENT_PORTAL_PROVISIONING_PORT',
);

export interface ClientPortalProvisioningPort {
  ensureAccountAndInvite(
    organizationId: string,
    clientId: string,
    email: string,
    name: string,
  ): Promise<void>;
}
