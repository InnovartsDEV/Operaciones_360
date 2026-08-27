export const CLIENT_FINAL_DESTINATION_PORT = Symbol(
  'CLIENT_FINAL_DESTINATION_PORT',
);

export interface ClientFinalDestinationPort {
  findClientFinalDestinationSiteIds(
    organizationId: string,
    clientIds: string[],
  ): Promise<Record<string, string[]>>;
}
