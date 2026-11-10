import { z } from 'zod';

export const DELIVERY_WINDOW_STATUSES = ['ACTIVA', 'COMPLETADA', 'VENCIDA', 'CANCELADA'] as const;
export type DeliveryWindowStatus = (typeof DELIVERY_WINDOW_STATUSES)[number];

export const DELIVERY_WINDOW_STATUS_LABELS: Record<DeliveryWindowStatus, string> = {
    ACTIVA: 'Activa',
    COMPLETADA: 'Completada',
    VENCIDA: 'Vencida',
    CANCELADA: 'Cancelada',
};

export const DELIVERY_WINDOW_END_DATE_MESSAGE = 'La fecha hasta no puede ser anterior a la fecha desde.';
export const DELIVERY_WINDOW_END_TIME_MESSAGE = 'La hora fin debe ser posterior a la hora inicio.';
export const DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE = 'La franja ya no se puede cambiar.';
export const DELIVERY_WINDOW_VEHICLE_IN_PLANT_MESSAGE =
    'El vehículo sigue en planta. Registra la salida (o confirma la descarga) antes de una nueva llegada.';
export const DELIVERY_WINDOW_COMPLETED_REASON = 'Cantidad de la solicitud completada';
export const DELIVERY_WINDOW_EXPIRED_REASON = 'Franja vencida';
export const DELIVERY_WINDOW_HELP_TEXT =
    'El vehículo podrá ingresar a báscula las veces que necesite dentro de estas fechas y este horario, hasta completar la cantidad de la solicitud.';
export const DELIVERY_WINDOW_OUTSIDE_LABEL = 'Fuera de franja';

export function deliveryWindowOverlapMessage(plate: string, startDate: string, endDate: string): string {
    return `El vehículo ${plate} ya tiene una franja de ingreso del ${startDate} al ${endDate}.`;
}

export function deliveryWindowReplacedReason(proposalFolio: string): string {
    return `Reemplazada por la programación ${proposalFolio}`;
}

export function deliveryWindowBeforeStartReason(startDate: string): string {
    return `Antes de la fecha de inicio (${startDate})`;
}

export function deliveryWindowOutsideHoursReason(startTime: string, endTime: string): string {
    return `Fuera del horario ${startTime}–${endTime}`;
}

export function deliveryWindowApprovedTimelineText(
    startDate: string,
    endDate: string,
    startTime: string,
    endTime: string,
): string {
    return `Franja aprobada: puedes ingresar del ${startDate} al ${endDate}, de ${startTime} a ${endTime}.`;
}

export function deliveryWindowExpiredNotice(plate: string, shortfallKg: number, requestFolio: string): string {
    return `Tu franja de ingreso del vehículo ${plate} venció. Faltan ${shortfallKg} kg de la solicitud ${requestFolio}. Programa una nueva franja.`;
}

export function scheduledVehicleCount(
    services: readonly { status: string; deliveryWindowId: string | null }[],
): number {
    const active = services.filter((service) => service.status !== 'CANCELADO');
    const windowIds = new Set(active.flatMap((service) => (service.deliveryWindowId ? [service.deliveryWindowId] : [])));
    return active.filter((service) => !service.deliveryWindowId).length + windowIds.size;
}

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).');
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:mm).');

export function refineDeliveryWindowRange(
    data: { startDate?: string | null; endDate?: string | null; startTime?: string | null; endTime?: string | null },
    ctx: z.RefinementCtx,
    path: (string | number)[] = [],
): void {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
        ctx.addIssue({ code: 'custom', message: DELIVERY_WINDOW_END_DATE_MESSAGE, path: [...path, 'endDate'] });
    }
    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
        ctx.addIssue({ code: 'custom', message: DELIVERY_WINDOW_END_TIME_MESSAGE, path: [...path, 'endTime'] });
    }
}

export const deliveryWindowRangeFieldsSchema = z.object({
    vehicleId: z.string().min(1, 'Selecciona el vehículo.'),
    driverId: z.string().min(1, 'Selecciona el conductor.'),
    startDate: dateOnlySchema,
    endDate: dateOnlySchema,
    startTime: timeSchema,
    endTime: timeSchema,
});

export const updateDeliveryWindowSchema = deliveryWindowRangeFieldsSchema.superRefine((data, ctx) =>
    refineDeliveryWindowRange(data, ctx),
);
export type UpdateDeliveryWindow = z.infer<typeof updateDeliveryWindowSchema>;

export const cancelDeliveryWindowSchema = z.object({
    reason: z.string().trim().min(1, 'Escribe el motivo de la cancelación.').max(1000),
});
export type CancelDeliveryWindow = z.infer<typeof cancelDeliveryWindowSchema>;
