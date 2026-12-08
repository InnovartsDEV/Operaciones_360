export const CARTERA_CHECK_PORT = Symbol('CARTERA_CHECK_PORT');

export type CarteraCheckResult = {
  found: boolean;
  hasOverdue: boolean;
  clientId: string | null;
  checkFailed: boolean;
};

export type CarteraCheckOptions = {
  fresh?: boolean;
};

export interface CarteraCheckPort {
  check(
    organizationId: string,
    documentNumber: string,
    options?: CarteraCheckOptions,
  ): Promise<CarteraCheckResult>;
}
