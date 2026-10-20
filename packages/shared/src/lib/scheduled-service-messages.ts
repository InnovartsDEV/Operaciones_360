export const SCHEDULED_SERVICE_INVALID_DATE_MESSAGE = 'La fecha no es válida.';

export const SCHEDULED_SERVICE_NOT_EDITABLE_MESSAGE =
    'Solo se pueden editar servicios programados o confirmados.';

export const SCHEDULED_SERVICE_LOCKED_MESSAGE =
    'El servicio ya tiene la recolección registrada y no se puede modificar ni eliminar.';

export const SCHEDULED_SERVICE_FIXED_ROUTE_CLIENT_LOCKED_MESSAGE =
    'El cliente no se puede editar en servicios de ruta fija.';

export const SCHEDULED_SERVICE_REQUEST_FIELDS_LOCKED_MESSAGE =
    'El cliente, la etiqueta y la carga provienen de la solicitud y no se pueden editar.';

export const SCHEDULED_SERVICE_FIXED_ROUTE_NO_WASTE_TYPES_MESSAGE =
    'Los servicios de ruta fija no admiten tipos de residuo.';

export const FIXED_ROUTE_WASTE_TYPE_INVALID_MESSAGE =
    'Alguno de los tipos de residuo de la parada no existe o está inactivo.';

export const SCHEDULED_SERVICE_REQUEST_WASTE_TYPES_LOCKED_MESSAGE =
    'Los tipos de residuo provienen de la solicitud y no se pueden editar.';

export const SCHEDULED_SERVICE_INVALID_VEHICLE_MESSAGE = 'Vehículo no válido para esta organización.';

export const SCHEDULED_SERVICE_INVALID_DRIVER_MESSAGE = 'Conductor no válido para esta organización.';

export const SCHEDULED_SERVICE_WASTE_TYPES_OUTDATED_MESSAGE =
    'Los tipos de residuo ya no son válidos para el cliente o la fecha. Vuelve a elegirlos.';

export const SCHEDULED_SERVICE_CLIENT_REQUIRED_FOR_WASTE_TYPES_MESSAGE = 'Se requiere cliente para elegir residuo.';

export const SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE = 'Selecciona al menos un tipo de residuo.';

export const SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE = 'Hay tipos de residuo duplicados.';

export const SCHEDULED_SERVICE_WASTE_TYPES_NOT_ALLOWED_MESSAGE =
    'Alguno de los tipos de residuo no pertenece al cliente para la fecha del servicio.';

export const SCHEDULED_SERVICE_RESCHEDULE_SAME_DATE_MESSAGE =
    'La nueva fecha debe ser distinta de la fecha actual del servicio.';

export const SCHEDULED_SERVICE_RESCHEDULE_PAST_DATE_MESSAGE =
    'No se puede reprogramar un servicio a una fecha pasada.';

export const SCHEDULED_SERVICE_RESCHEDULE_NO_STOP_MESSAGE =
    'El servicio de ruta fija no tiene parada asociada.';

export const SCHEDULED_SERVICE_STALE_MESSAGE =
    'El servicio cambió mientras lo editabas. Recarga e intenta de nuevo.';

export const SCHEDULED_SERVICE_HAS_RESULT_MESSAGE =
    'No se puede mover un servicio que ya tiene la recolección registrada.';

export const SCHEDULED_SERVICE_EXCLUDE_HAS_COLLECTION_MESSAGE =
    'No se puede excluir un servicio que ya tiene la recolección registrada.';

export const SCHEDULED_SERVICE_ALREADY_EXCLUDED_MESSAGE = 'Este servicio ya está excluido para esa fecha.';

export const SCHEDULED_SERVICE_ROUTE_CONFLICT_PREFIX = 'La ruta ya tiene programada esta parada el ';

export const SCHEDULED_SERVICE_STOP_OCCUPIED_PREFIX = 'Ya hay otro servicio de esta parada el ';

export const SCHEDULED_SERVICE_RESCHEDULE_REASON_PREFIX = 'Reprogramado al ';

export const SCHEDULED_SERVICE_TIME_CONFLICT_PREFIX = 'El vehículo ya tiene la recolección ';

export const FIXED_ROUTE_STOP_HAS_HISTORY_PREFIX = 'No se puede quitar de la ruta ';

export function fixedRouteStopHasHistoryMessage(clientNames: string[]): string {
    const plural = clientNames.length > 1;
    const who =
        clientNames.length === 0
            ? 'una parada'
            : `a ${clientNames.length > 1 ? `${clientNames.slice(0, -1).join(', ')} y ${clientNames[clientNames.length - 1]}` : clientNames[0]}`;
    return (
        `${FIXED_ROUTE_STOP_HAS_HISTORY_PREFIX}${who}: ${plural ? 'ya tienen' : 'ya tiene'} servicios en la programación. ` +
        'Agrega al nuevo cliente como otra parada.'
    );
}

export function scheduledServiceRouteConflictMessage(formattedDay: string): string {
    return `${SCHEDULED_SERVICE_ROUTE_CONFLICT_PREFIX}${formattedDay}. Exclúyela primero para mover este servicio.`;
}

export function scheduledServiceStopOccupiedMessage(formattedDay: string, serviceNumber: string | null): string {
    const reference = serviceNumber ? ` (${serviceNumber})` : '';
    return `${SCHEDULED_SERVICE_STOP_OCCUPIED_PREFIX}${formattedDay}${reference}. Muévelo o exclúyelo primero.`;
}

export function scheduledServiceRescheduleReason(formattedDay: string): string {
    return `${SCHEDULED_SERVICE_RESCHEDULE_REASON_PREFIX}${formattedDay}`;
}

export function scheduledServiceTimeConflictMessage(label: string, pickupTime: string): string {
    return `${SCHEDULED_SERVICE_TIME_CONFLICT_PREFIX}${label} programada a las ${pickupTime}. Elige otra hora o vehículo.`;
}

export const SCHEDULED_SERVICE_FIXED_MESSAGES: readonly string[] = [
    SCHEDULED_SERVICE_NOT_EDITABLE_MESSAGE,
    SCHEDULED_SERVICE_LOCKED_MESSAGE,
    SCHEDULED_SERVICE_FIXED_ROUTE_CLIENT_LOCKED_MESSAGE,
    SCHEDULED_SERVICE_REQUEST_FIELDS_LOCKED_MESSAGE,
    SCHEDULED_SERVICE_FIXED_ROUTE_NO_WASTE_TYPES_MESSAGE,
    FIXED_ROUTE_WASTE_TYPE_INVALID_MESSAGE,
    SCHEDULED_SERVICE_REQUEST_WASTE_TYPES_LOCKED_MESSAGE,
    SCHEDULED_SERVICE_INVALID_VEHICLE_MESSAGE,
    SCHEDULED_SERVICE_INVALID_DRIVER_MESSAGE,
    SCHEDULED_SERVICE_WASTE_TYPES_OUTDATED_MESSAGE,
    SCHEDULED_SERVICE_CLIENT_REQUIRED_FOR_WASTE_TYPES_MESSAGE,
    SCHEDULED_SERVICE_WASTE_TYPES_REQUIRED_MESSAGE,
    SCHEDULED_SERVICE_WASTE_TYPES_DUPLICATED_MESSAGE,
    SCHEDULED_SERVICE_WASTE_TYPES_NOT_ALLOWED_MESSAGE,
    SCHEDULED_SERVICE_RESCHEDULE_SAME_DATE_MESSAGE,
    SCHEDULED_SERVICE_RESCHEDULE_PAST_DATE_MESSAGE,
    SCHEDULED_SERVICE_RESCHEDULE_NO_STOP_MESSAGE,
    SCHEDULED_SERVICE_STALE_MESSAGE,
    SCHEDULED_SERVICE_HAS_RESULT_MESSAGE,
    SCHEDULED_SERVICE_EXCLUDE_HAS_COLLECTION_MESSAGE,
    SCHEDULED_SERVICE_ALREADY_EXCLUDED_MESSAGE,
    SCHEDULED_SERVICE_INVALID_DATE_MESSAGE,
];

export const SCHEDULED_SERVICE_MESSAGE_PREFIXES: readonly string[] = [
    SCHEDULED_SERVICE_ROUTE_CONFLICT_PREFIX,
    SCHEDULED_SERVICE_STOP_OCCUPIED_PREFIX,
    SCHEDULED_SERVICE_TIME_CONFLICT_PREFIX,
    FIXED_ROUTE_STOP_HAS_HISTORY_PREFIX,
];
