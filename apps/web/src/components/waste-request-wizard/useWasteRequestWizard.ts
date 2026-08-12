import { useMemo, useState } from 'react';
import {
    isRutRequired,
    RUT_DOCUMENT_CODE,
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

function requiredDocumentCodesFor(
    form: CreateWasteRequest,
    precheck: WasteRequestPrecheckResult | null,
): string[] {
    const codes = new Set(precheck?.requiredDocumentCodes ?? []);
    if (form.requesterRut?.trim()) codes.add(RUT_DOCUMENT_CODE);
    return [...codes];
}

function canAdvanceFromStep(
    stepId: WizardStepId,
    form: CreateWasteRequest,
    catalogs: Catalogs,
    precheck: WasteRequestPrecheckResult | null,
    uploadedKinds: Set<string>,
    isChecking: boolean,
): boolean {
    switch (stepId) {
        case 'requester': {
            const docType = catalogs.documentType.find(
                (p) => p.id === form.requesterDocumentTypeId,
            );
            const rutOk = !isRutRequired(docType?.code) || !!form.requesterRut?.trim();
            return (
                !!form.requesterDocumentTypeId &&
                !!form.requesterDocumentNumber &&
                !!form.requesterName &&
                !!form.requesterEmail &&
                !!form.requesterPhone &&
                rutOk &&
                (!form.isPublicUtility || !!form.nuapCode) &&
                !isChecking &&
                precheck !== null
            );
        }
        case 'documents': {
            if (!precheck) return false;
            return requiredDocumentCodesFor(form, precheck).every((code) => uploadedKinds.has(code));
        }
        case 'wasteDetail': {
            const hasValidItem = form.items.some(
                (item) =>
                    !!item.wasteTypeId &&
                    !!item.measurementUnitId &&
                    item.approximateQuantity > 0,
            );
            return (
                hasValidItem &&
                (!form.requiresTransport ||
                    (!!form.pickupAddress &&
                        !!form.pickupFrequencyId &&
                        !!form.pickupStartDate &&
                        form.pickupWeekdays.length > 0))
            );
        }
        case 'authorizations':
            return (
                form.dataProcessingAccepted &&
                (form.paymentTerms === 'CONTADO' || form.creditStudyAuthorized)
            );
        default:
            return true;
    }
}

export function useWasteRequestWizard(
    catalogs: Catalogs,
    precheck: WasteRequestPrecheckResult | null,
    isChecking: boolean,
    uploadedKinds: Set<string>,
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

    const canAdvance = canAdvanceFromStep(
        stepId,
        form,
        catalogs,
        precheck,
        uploadedKinds,
        isChecking,
    );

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
        next,
        back,
        goTo,
        isLastStep: safeIndex === stepIds.length - 1,
        stepLabel: (id: WizardStepId) => STEP_META[id].label,
    };
}
