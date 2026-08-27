export const RECURRING_DEMAND_PORT = Symbol('RECURRING_DEMAND_PORT');

export interface ClientRecurringReference {
  weekdays: string[];
  startDate: string | null;
  frequencyLabel: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}

export interface RecurringDemandPort {
  findClientRecurringReference(
    organizationId: string,
    clientId: string,
  ): Promise<ClientRecurringReference | null>;
}
