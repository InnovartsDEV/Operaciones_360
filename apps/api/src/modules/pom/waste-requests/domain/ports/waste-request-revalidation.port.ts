export const WASTE_REQUEST_REVALIDATION_PORT = Symbol(
  'WASTE_REQUEST_REVALIDATION_PORT',
);

export interface WasteRequestRevalidationPort {
  revalidateClient(
    id: string,
    organizationId: string,
    actorUserId: string | null,
    source?: 'manual' | 'siesa-sync',
  ): Promise<unknown>;
}
