import { z } from 'zod';
import { normalizeVehiclePlate } from '../const/vehicle-technical-sheet';
import { isRealIsoDate } from './vehicle-document';

const textField = z
    .string()
    .trim()
    .max(120, 'Máximo 120 caracteres.')
    .transform((value) => (value === '' ? null : value))
    .nullish();

const plateField = z
    .string()
    .trim()
    .max(20, 'Máximo 20 caracteres.')
    .transform((value) => {
        const normalized = normalizeVehiclePlate(value);
        return normalized === '' ? null : normalized;
    })
    .nullish();

const integerField = z.number().int('Debe ser un número entero.').positive('Debe ser mayor que 0.').nullish();

const modelYearField = z
    .number()
    .int('Debe ser un año válido.')
    .min(1900, 'Debe ser un año válido.')
    .max(2100, 'Debe ser un año válido.')
    .nullish();

const dateField = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD).')
    .refine(isRealIsoDate, 'Fecha inválida.')
    .nullish();

export const vehicleTechnicalSheetFieldsSchema = z.object({
    licenseNumber: textField,
    plate: plateField,
    brand: textField,
    line: textField,
    modelYear: modelYearField,
    engineDisplacementCc: integerField,
    color: textField,
    serviceType: textField,
    vehicleClass: textField,
    bodyType: textField,
    fuelType: textField,
    capacity: textField,
    engineNumber: textField,
    vin: textField,
    serialNumber: textField,
    chassisNumber: textField,
    powerHp: integerField,
    doors: integerField,
    ownerName: textField,
    ownerIdentification: textField,
    registrationDate: dateField,
    issueDate: dateField,
    transitAuthority: textField,
});
export type VehicleTechnicalSheetFields = z.infer<typeof vehicleTechnicalSheetFieldsSchema>;

export const saveVehicleTechnicalSheetSchema = vehicleTechnicalSheetFieldsSchema.extend({
    extractedByOcr: z.boolean().default(false),
});
export type SaveVehicleTechnicalSheet = z.infer<typeof saveVehicleTechnicalSheetSchema>;
