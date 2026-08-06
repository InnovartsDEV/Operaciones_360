export const CARTERA_CHECK_PORT = Symbol('CARTERA_CHECK_PORT');

export type CarteraCheckResult = {
  found: boolean;
  hasOverdue: boolean;
  clientId: string | null;
  // Wired now so RN-07 is ready; local adapter always returns false until
  // SIESA invoice lookup lands.
  checkFailed: boolean;
};

export interface CarteraCheckPort {
  check(
    organizationId: string,
    documentNumber: string,
  ): Promise<CarteraCheckResult>;
}
