export const CLIENT_PORTAL_PROVISIONING_PORT = Symbol(
  'CLIENT_PORTAL_PROVISIONING_PORT',
);

// Implemented by the client-portal module (see ClientPortalProvisioningService)
// and injected here so WasteRequestsService can trigger the client's portal
// invite on COTIZADA without WasteRequestsModule depending on ClientPortalModule
// directly (the two modules import each other via forwardRef instead).
export interface ClientPortalProvisioningPort {
  ensureAccountAndInvite(
    organizationId: string,
    clientId: string,
    email: string,
    name: string,
  ): Promise<void>;
}
