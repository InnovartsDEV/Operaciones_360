import { z } from 'zod';
import { VEHICLE_DOCUMENT_MIN_EXPIRY_DATE } from '../const/vehicle-documents';

export function isRealIsoDate(value: string): boolean {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export const expiryDateSchema = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de vencimiento debe tener el formato AAAA-MM-DD.')
    .refine(isRealIsoDate, 'La fecha de vencimiento no es una fecha válida.')
    .refine(
        (value) => value >= VEHICLE_DOCUMENT_MIN_EXPIRY_DATE,
        'La fecha de vencimiento no puede ser anterior al año 2000.',
    );

export const uploadVehicleDocumentSchema = z.object({
    expiresAt: expiryDateSchema,
});
export type UploadVehicleDocument = z.infer<typeof uploadVehicleDocumentSchema>;
