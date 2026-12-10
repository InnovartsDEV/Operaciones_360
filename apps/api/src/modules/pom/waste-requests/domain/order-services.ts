const CLOSE_BLOCKING_SERVICE_STATUSES = new Set<string>([
  'EN_RUTA',
  'RECOLECTANDO',
  'PENDIENTE_INGRESO',
]);

export type ServiceProgress = {
  readonly status: string;
  readonly disposalTripId: string | null;
  readonly disposalTripStatus: string | null;
};

export function findBusyService<T extends ServiceProgress>(
  services: readonly T[],
): T | undefined {
  return services.find(
    (service) =>
      CLOSE_BLOCKING_SERVICE_STATUSES.has(service.status) ||
      (service.disposalTripId !== null &&
        service.disposalTripStatus !== 'FINALIZADO'),
  );
}

export function hasActiveServices(
  services: readonly Pick<ServiceProgress, 'status'>[],
): boolean {
  return services.some((service) => service.status !== 'CANCELADO');
}
