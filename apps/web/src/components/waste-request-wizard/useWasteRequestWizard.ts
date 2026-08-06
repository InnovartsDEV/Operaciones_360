import { useState } from 'react';
import type { CreateWasteRequest } from '@repo/shared';

export const BASE_STEP_LABELS = [
    'Solicitante',
    'Detalle del residuo',
    'Transporte y recolección',
    'Autorizaciones',
] as const;
export const BASE_STEP_COUNT = BASE_STEP_LABELS.length;

const emptyForm: CreateWasteRequest = {
    requesterDocumentTypeId: '',
    requesterDocumentNumber: '',
    requesterName: '',
    requesterEmail: '',
    requesterPhone: '',
    isPublicUtility: false,
    nuapCode: null,
    wasteTypeId: '',
    approximateQuantity: 0,
    measurementUnitId: '',
    requiresTransport: false,
    vehicleTypeId: null,
    pickupAddress: null,
    pickupFrequencyId: null,
    observations: null,
    dataProcessingAccepted: false,
    creditStudyAuthorized: false,
};

// Gates wizard navigation only — the full createWasteRequestSchema (RN-01/RN-02
// superRefine included) still runs server-side on submit, this is just enough
// to stop the user from reaching "Enviar solicitud" with obviously missing data.
function canAdvanceFromStep(step: number, form: CreateWasteRequest): boolean {
    switch (step) {
        case 0:
            return (
                !!form.requesterDocumentTypeId &&
                !!form.requesterDocumentNumber &&
                !!form.requesterName &&
                !!form.requesterEmail &&
                !!form.requesterPhone &&
                (!form.isPublicUtility || !!form.nuapCode)
            );
        case 1:
            return !!form.wasteTypeId && !!form.measurementUnitId && form.approximateQuantity > 0;
        case 2:
            return !form.requiresTransport || (!!form.pickupAddress && !!form.pickupFrequencyId);
        case 3:
            return form.dataProcessingAccepted;
        default:
            return true;
    }
}

export function useWasteRequestWizard() {
    const [step, setStep] = useState(0);
    const [form, setForm] = useState<CreateWasteRequest>(emptyForm);

    const canAdvance = canAdvanceFromStep(step, form);

    function next() {
        if (canAdvance && step < BASE_STEP_COUNT - 1) setStep((s) => s + 1);
    }
    function back() {
        if (step > 0) setStep((s) => s - 1);
    }
    // Only lets you jump to a step you've already passed through — no skipping ahead.
    function goTo(target: number) {
        if (target <= step) setStep(target);
    }

    return {
        step,
        form,
        setForm,
        canAdvance,
        next,
        back,
        goTo,
        isLastStep: step === BASE_STEP_COUNT - 1,
    };
}
