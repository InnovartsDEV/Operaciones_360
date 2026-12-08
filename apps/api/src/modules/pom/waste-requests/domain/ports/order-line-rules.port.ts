import type {
  CreateWasteRequest,
  TreatmentWithDisposalSite,
} from '@repo/shared';
import type { TarifaResiduoSelectableFilter } from '../../../../tms/tariffs/domain/ports/tarifa-residuo.repository.port';

export const ORDER_LINE_RULES = Symbol('ORDER_LINE_RULES');

export type OrderLineInput = {
  wasteTypeId: string;
  treatmentId?: string | null;
  disposalSiteId?: string | null;
};

export type OrderLineProfile = {
  treatmentId: string | null;
  disposalSiteId: string | null;
};

export interface OrderLineRulesPort {
  scopeRequest<T extends CreateWasteRequest>(
    organizationId: string,
    dto: T,
  ): Promise<T>;
  resolveGenerators(
    organizationId: string,
    clientId: string,
    ids: readonly string[] | undefined,
  ): Promise<string[]>;
  resolveLine(
    organizationId: string,
    line: OrderLineInput,
  ): Promise<OrderLineProfile>;
  tariffFilter(
    organizationId: string,
    line: OrderLineInput,
  ): Promise<TarifaResiduoSelectableFilter>;
  lineCatalog(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentWithDisposalSite[]>;
  completeFromTariff(
    line: OrderLineInput,
    tariffTreatmentId: string | null,
  ): Promise<OrderLineProfile>;
}
