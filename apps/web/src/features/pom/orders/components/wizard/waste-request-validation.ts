import {
    isRutRequired,
    type CreateWasteRequest,
    type WasteRequestPrecheckResult,
} from '@repo/shared';
import type { Catalogs } from './types';

export type WasteRequestValidationStep =
    | 'requester'
    | 'documents'
    | 'wasteDetail'
    | 'authorizations';

type ValidationOptions = {
    requiresPrecheck?: boolean;
    precheck?: WasteRequestPrecheckResult | null;
    isChecking?: boolean;
    documentsMissing?: string[];
    requireAxleConfiguration?: boolean;
    weighingEnabled?: boolean;
    wasteEnabled?: boolean;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getWasteRequestStepErrors(
    stepId: WasteRequestValidationStep,
    form: CreateWasteRequest,
    catalogs: Catalogs,
    options: ValidationOptions = {},
): string[] {
    switch (stepId) {
        case 'requester': {
            const errors: string[] = [];
            const docType = catalogs.documentType.find(
                (parameter) => parameter.id === form.requesterDocumentTypeId,
            );

            if (!form.requesterDocumentTypeId) errors.push('Selecciona el tipo de documento.');
            if (!form.requesterDocumentNumber.trim()) {
                errors.push('El cliente no tiene número de identificación registrado.');
            }
            if (isRutRequired(docType?.code) && !form.requesterRut?.trim()) {
                errors.push('Ingresa el RUT porque el tipo de documento es NIT.');
            }
            if (!form.requesterName.trim()) errors.push('Ingresa la razón social o el nombre.');
            if (!form.requesterEmail.trim()) {
                errors.push('Ingresa el correo del solicitante.');
            } else if (!EMAIL_PATTERN.test(form.requesterEmail.trim())) {
                errors.push('El correo del solicitante no tiene un formato válido.');
            }
            if (!form.requesterPhone.trim()) errors.push('Ingresa el teléfono de contacto.');
            if (!form.legalRepresentative?.trim()) errors.push('Ingresa el nombre del representante legal.');
            if (!form.legalRepresentativeDocument?.trim()) {
                errors.push('Ingresa la cédula del representante legal.');
            }
            if (!form.legalRepresentativeDocumentPlace?.trim()) {
                errors.push('Ingresa el lugar de expedición de la cédula.');
            }
            if ((options.wasteEnabled ?? true) && form.isPublicUtility && !form.nuapCode?.trim()) {
                errors.push('Ingresa el código NUAP para continuar.');
            }
            if ((options.wasteEnabled ?? true) && !form.contractType) {
                errors.push('Selecciona el tipo de recurso (público, privado o ambos).');
            }

            if (
                errors.length === 0 &&
                options.requiresPrecheck &&
                (options.isChecking || !options.precheck)
            ) {
                errors.push('Espera a que termine la validación del documento.');
            }
            return errors;
        }
        case 'documents':
            return (options.documentsMissing ?? []).map(
                (documentName) => `Adjunta el documento obligatorio: ${documentName}.`,
            );
        case 'wasteDetail': {
            const errors: string[] = [];
            const wasteEnabled = options.wasteEnabled ?? true;
            const label = wasteEnabled ? 'Residuo' : 'Producto';
            const noun = wasteEnabled ? 'residuo' : 'producto';
            if (form.items.length === 0) errors.push(`Agrega al menos un ${noun}.`);

            form.items.forEach((item, index) => {
                const itemNumber = index + 1;
                if (!item.wasteTypeId) {
                    errors.push(`${label} ${itemNumber}: selecciona el tipo de ${noun}.`);
                }
                if (!Number.isFinite(item.approximateQuantity) || item.approximateQuantity <= 0) {
                    errors.push(`${label} ${itemNumber}: ingresa una cantidad mayor que cero.`);
                }
                if (!item.measurementUnitId) {
                    errors.push(`${label} ${itemNumber}: selecciona la unidad de medida.`);
                }
            });

            if (!form.requiresTransport && !form.delivery) {
                errors.push(
                    wasteEnabled
                        ? 'Selecciona los vehículos de tu flota que llevarán los residuos a planta.'
                        : 'Selecciona los vehículos de tu flota que llevarán la carga.',
                );
            }

            if (form.requiresTransport) {
                if (!form.vehicleTypeId) errors.push('Selecciona el tipo de vehículo.');
                if (
                    (options.requireAxleConfiguration ?? true) &&
                    !form.manualTrips &&
                    !((options.weighingEnabled ?? true) && form.axleConfigurationId)
                ) {
                    errors.push(
                        (options.weighingEnabled ?? true)
                            ? 'Selecciona la configuración de ejes.'
                            : 'Ingresa la cantidad de viajes.',
                    );
                }
                const pickup = wasteEnabled ? 'recolección' : 'recogida';
                if (!form.pickupDepartment) errors.push(`Selecciona el departamento de ${pickup}.`);
                if (!form.pickupCity) errors.push(`Selecciona la ciudad de ${pickup}.`);
                if (!form.pickupAddress?.trim()) errors.push(`Ingresa la dirección de ${pickup}.`);
                if (!form.pickupStartDate) errors.push(`Selecciona la fecha de inicio de ${pickup}.`);
                if (!wasteEnabled) {
                    if (!form.dropoffDepartment) errors.push('Selecciona el departamento de entrega.');
                    if (!form.dropoffCity) errors.push('Selecciona la ciudad de entrega.');
                    if (!form.dropoffAddress?.trim()) errors.push('Ingresa la dirección de entrega.');
                }
            }
            return errors;
        }
        case 'authorizations': {
            const errors: string[] = [];
            if (!form.dataProcessingAccepted) {
                errors.push('Acepta la Política de Tratamiento de Datos Personales.');
            }
            if (!form.creditStudyAuthorized) {
                errors.push('Autoriza el estudio de crédito para continuar.');
            }
            return errors;
        }
    }
}
