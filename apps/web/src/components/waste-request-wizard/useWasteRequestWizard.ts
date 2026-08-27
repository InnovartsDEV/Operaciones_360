import { useMemo, useState } from 'react';
import {
    type CreateWasteRequest,
    type WasteRequestPrecheckResult,
} from '@repo/shared';
import type { Catalogs, WizardStepId } from './types';
import { getWasteRequestStepErrors } from './waste-request-validation';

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
    contractType: null,
    isWasteGenerator: false,
    wasteGeneratorName: null,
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

    const missingFields = getWasteRequestStepErrors(
        stepId,
        form,
        catalogs,
        { requiresPrecheck: true, precheck, isChecking },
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
