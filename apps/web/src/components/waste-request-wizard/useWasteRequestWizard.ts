import { useMemo, useState } from 'react';
import {
    isRutRequired,
    type CreateWasteRequest,
    type WasteRequestPrecheckResult,
} from '@repo/shared';
import type { Catalogs, WizardStepId } from './types';

const STEP_META: Record<
    WizardStepId,
    { label: string; title: string; description: string }
> = {
    requester: {
        label: 'Solicitante',
        title: 'Datos del solicitante',
        description: 'Completa los datos de quien solicita la recolección.',
    },
    documents: {
        label: 'Documentos',
        title: 'Documentos',
        description: 'Carga los documentos obligatorios y, si lo deseas, documentos de soporte adicionales.',
    },
    wasteDetail: {
        label: 'Detalle del residuo',
        title: 'Detalle del residuo',
        description:
            'Indica el tipo y la cantidad aproximada del residuo, la tarifa del servicio y si RCH debe transportarlo.',
    },
    authorizations: {
        label: 'Autorizaciones',
        title: 'Autorizaciones',
        description: 'Confirma las autorizaciones para enviar tu solicitud.',
    },
};

const emptyForm: CreateWasteRequest = {
    requesterDocumentTypeId: '',
    requesterDocumentNumber: '',
    requesterRut: null,
    requesterName: '',
    requesterEmail: '',
    requesterPhone: '',
    isPublicUtility: false,
    nuapCode: null,
    items: [
        {
            wasteTypeId: '',
            approximateQuantity: 0,
            measurementUnitId: '',
            tariffId: null,
            treatmentId: null,
            disposalSiteId: null,
        },
    ],
    requiresTransport: false,
    vehicleTypeId: null,
    pickupAddress: null,
    pickupDepartment: null,
    pickupCity: null,
    pickupLat: null,
    pickupLng: null,
    pickupFrequencyId: null,
    pickupStartDate: null,
    pickupWeekdays: [],
    observations: null,
    dataProcessingAccepted: false,
    paymentTerms: 'CONTADO',
    creditStudyAuthorized: false,
};

function buildStepIds(): WizardStepId[] {
    return ['requester', 'documents', 'wasteDetail', 'authorizations'];
}

function missingFieldsForStep(
    stepId: WizardStepId,
    form: CreateWasteRequest,
    catalogs: Catalogs,
    precheck: WasteRequestPrecheckResult | null,
    isChecking: boolean,
): string[] {
    switch (stepId) {
        case 'requester': {
            const missing: string[] = [];
            if (!form.requesterDocumentTypeId) missing.push('Tipo de documento');
            if (!form.requesterDocumentNumber) missing.push('Número de documento');
            const docType = catalogs.documentType.find(
                (p) => p.id === form.requesterDocumentTypeId,
            );
            if (isRutRequired(docType?.code) && !form.requesterRut?.trim()) missing.push('RUT (número)');
            if (!form.requesterName) missing.push('Razón social / Nombre');
            if (!form.requesterEmail) missing.push('Correo electrónico');
            if (!form.requesterPhone) missing.push('Teléfono de contacto');
            if (form.isPublicUtility && !form.nuapCode) missing.push('Código NUAP');
            if (missing.length === 0 && (isChecking || precheck === null)) {
                missing.push('Espera a que termine la validación del documento');
            }
            return missing;
        }
        case 'documents':
            // Driven separately in WasteRequestWizard.tsx from the draft upload state,
            // which this hook doesn't have access to.
            return [];
        case 'wasteDetail': {
            const missing: string[] = [];
            const hasValidItem = form.items.some(
                (item) =>
                    !!item.wasteTypeId &&
                    !!item.measurementUnitId &&
                    item.approximateQuantity > 0,
            );
            if (!hasValidItem) {
                missing.push('Tipo de residuo, unidad y cantidad de al menos un residuo');
            }
            if (form.requiresTransport) {
                if (!form.pickupDepartment) missing.push('Departamento de recolección');
                if (!form.pickupCity) missing.push('Ciudad de recolección');
                if (!form.pickupAddress) missing.push('Dirección de recolección');
                if (!form.pickupFrequencyId) missing.push('Frecuencia de recolección');
                if (!form.pickupStartDate) missing.push('Fecha de inicio de recolección');
                if (form.pickupWeekdays.length === 0) missing.push('Días de la semana de recolección');
            }
            return missing;
        }
        case 'authorizations': {
            const missing: string[] = [];
            if (!form.dataProcessingAccepted) {
                missing.push('Aceptar la Política de Tratamiento de Datos Personales');
            }
            if (form.paymentTerms !== 'CONTADO' && !form.creditStudyAuthorized) {
                missing.push('Autorizar el estudio de crédito');
            }
            return missing;
        }
        default:
            return [];
    }
}

export function useWasteRequestWizard(
    catalogs: Catalogs,
    precheck: WasteRequestPrecheckResult | null,
    isChecking: boolean,
) {
    const [stepIndex, setStepIndex] = useState(0);
    const [form, setForm] = useState<CreateWasteRequest>(emptyForm);

    const existingClient = precheck?.existingClient ?? null;
    const [appliedExistingClient, setAppliedExistingClient] = useState(existingClient);
    if (existingClient && existingClient !== appliedExistingClient) {
        setAppliedExistingClient(existingClient);
        setForm((prev) => ({
            ...prev,
            requesterName: existingClient.name,
            requesterEmail: existingClient.email ?? prev.requesterEmail,
            requesterPhone: existingClient.phone ?? prev.requesterPhone,
        }));
    }

    const stepIds = useMemo(() => buildStepIds(), []);

    const safeIndex = Math.min(stepIndex, stepIds.length - 1);
    const stepId = stepIds[safeIndex];
    const meta = STEP_META[stepId];

    const missingFields = missingFieldsForStep(
        stepId,
        form,
        catalogs,
        precheck,
        isChecking,
    );
    const canAdvance = missingFields.length === 0;

    function next() {
        if (safeIndex < stepIds.length - 1) setStepIndex(safeIndex + 1);
    }
    function back() {
        if (safeIndex > 0) setStepIndex(safeIndex - 1);
    }
    function goTo(targetIndex: number) {
        if (targetIndex >= 0 && targetIndex <= safeIndex) setStepIndex(targetIndex);
    }

    return {
        stepIndex: safeIndex,
        stepId,
        stepIds,
        stepMeta: meta,
        form,
        setForm,
        canAdvance,
        missingFields,
        next,
        back,
        goTo,
        isLastStep: safeIndex === stepIds.length - 1,
        stepLabel: (id: WizardStepId) => STEP_META[id].label,
    };
}
