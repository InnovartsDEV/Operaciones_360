export const CLIENT_CONTRACT_COVERAGE_PORT = Symbol(
  'CLIENT_CONTRACT_COVERAGE_PORT',
);

export type ContractWindow = { start: string; end: string };

export interface ClientContractCoveragePort {
  findContractWindows(
    organizationId: string,
    clientIds: string[],
  ): Promise<Map<string, ContractWindow[]>>;
}
