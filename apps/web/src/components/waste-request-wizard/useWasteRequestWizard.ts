import { useEffect, useMemo, useState } from 'react';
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
        title: 'Documentos requeridos',
        description: 'Este NIT no está registrado como cliente. Carga los documentos obligatorios.',
    },
    wasteDetail: {
        label: 'Detalle del residuo',
        title: 'Detalle del residuo',
        description: 'Indica el tipo y la cantidad aproximada del residuo.',
    },
    tariff: {
        label: 'Tarifa',
        title: 'Tarifa del servicio',
        description: 'Elige el servicio o tratamiento y su tarifa.',
    },
    transport: {
        label: 'Transporte y recolección',
        title: 'Transporte y recolección',
        description: 'Dinos si necesitas que RCH recoja el residuo.',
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
    wasteTypeId: '',
    approximateQuantity: 0,
    measurementUnitId: '',
    tariffId: null,
    requiresTransport: false,
    vehicleTypeId: null,
    pickupAddress: null,
    pickupFrequencyId: null,
    observations: null,
    dataProcessingAccepted: false,
    creditStudyAuthorized: false,
};

function buildStepIds(isNewClient: boolean): WizardStepId[] {
    const steps: WizardStepId[] = ['requester'];
    if (isNewClient) steps.push('documents');
    steps.push('wasteDetail', 'tariff', 'transport', 'authorizations');
    return steps;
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
            return precheck.requiredDocumentCodes.every((code) => uploadedKinds.has(code));
        }
        case 'wasteDetail':
            return !!form.wasteTypeId && !!form.measurementUnitId && form.approximateQuantity > 0;
        case 'tariff':
            // Optional for now — an empty catalog or "decide later" must not
            // block the flow; comercial can still quote manually.
            return true;
        case 'transport':
            return !form.requiresTransport || (!!form.pickupAddress && !!form.pickupFrequencyId);
        case 'authorizations':
            return form.dataProcessingAccepted;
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

    // INTERNAL channel only — precheck.existingClient is always null on the
    // anonymous public wizard, so this is a no-op there.
    const existingClient = precheck?.existingClient ?? null;
    useEffect(() => {
        if (!existingClient) return;
        setForm((prev) => ({
            ...prev,
            requesterName: existingClient.name,
            requesterEmail: existingClient.email ?? prev.requesterEmail,
            requesterPhone: existingClient.phone ?? prev.requesterPhone,
        }));
    }, [existingClient]);

    const stepIds = useMemo(
        () => buildStepIds(precheck?.isNewClient === true),
        [precheck?.isNewClient],
    );

    // Clamp index if documents step disappears (precheck flipped).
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

    // Navigation is gated by the caller (button disabled={!canAdvance}); these
    // only clamp the index so a stale click can't skip ahead.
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
