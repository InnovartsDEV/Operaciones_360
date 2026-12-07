export const SERVICE_LOCATION_PORT = Symbol('SERVICE_LOCATION_PORT');

export interface ExternalServicePoint {
  lat: number | null;
  lng: number | null;
  address: string | null;
}

export interface ExternalServiceLocation extends ExternalServicePoint {
  delivery?: ExternalServicePoint | null;
}

export interface ServiceLocationPort {
  findServiceLocations(
    organizationId: string,
    externalIds: string[],
  ): Promise<Record<string, ExternalServiceLocation>>;
}
