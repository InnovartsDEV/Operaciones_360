import { useCallback, useMemo, useState } from 'react';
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

export const emptyWasteRequestForm: CreateWasteRequest = {
    requesterDocumentTypeId: '',
    requesterDocumentNumber: '',
    requesterRut: null,
    requesterName: '',
    requesterEmail: '',
    requesterPhone: '',
    legalRepresentative: '',
    legalRepresentativeDocument: '',
    legalRepresentativeDocumentPlace: '',
    isPublicUtility: false,
    nuapCode: null,
    contractType: null,
    generatorIds: [],
    items: [],
    requiresTransport: false,
    vehicleTypeId: null,
    axleConfigurationId: null,
    tarifaVehiculoId: null,
    manualTrips: null,
    pickupAddress: null,
    pickupDepartment: null,
    pickupCity: null,
    pickupLat: null,
    pickupLng: null,
    pickupFrequencyId: null,
    pickupStartDate: null,
    pickupWeekdays: [],
    dropoffAddress: null,
    dropoffDepartment: null,
    dropoffCity: null,
    dropoffLat: null,
    dropoffLng: null,
    observations: null,
    dataProcessingAccepted: false,
    paymentTerms: 'CONTADO',
    creditStudyAuthorized: false,
};

const GENERIC_STEP_META: Partial<typeof STEP_META> = {
    requester: {
        ...STEP_META.requester,
        description: 'Completa los datos de quien hace la solicitud.',
    },
    wasteDetail: {
        label: 'Detalle de la carga',
        title: 'Detalle de la carga',
        description:
            'Indica el producto, la cantidad aproximada, la tarifa del servicio y si necesitas transporte.',
    },
};

function stepMetaFor(id: WizardStepId, wasteEnabled: boolean) {
    return (!wasteEnabled && GENERIC_STEP_META[id]) || STEP_META[id];
}

function buildStepIds(): WizardStepId[] {
    return ['requester', 'documents', 'wasteDetail', 'authorizations'];
}

export function useWasteRequestWizard(
    form: CreateWasteRequest,
    setForm: (
        next: CreateWasteRequest | ((prev: CreateWasteRequest) => CreateWasteRequest),
    ) => void,
    catalogs: Catalogs,
    precheck: WasteRequestPrecheckResult | null,
    isChecking: boolean,
    requireAxleConfiguration = true,
    wasteEnabled = true,
    weighingEnabled = true,
) {
    const [stepIndex, setStepIndex] = useState(0);

    const existingClient = precheck?.existingClient ?? null;
    const [appliedExistingClient, setAppliedExistingClient] = useState(existingClient);
    if (existingClient && existingClient !== appliedExistingClient) {
        setAppliedExistingClient(existingClient);
        setForm((prev) => ({
            ...prev,
            requesterName: existingClient.name,
            requesterEmail: existingClient.email ?? prev.requesterEmail,
            requesterPhone: existingClient.phone ?? prev.requesterPhone,
            legalRepresentative: prev.legalRepresentative || existingClient.legalRepresentative || '',
            legalRepresentativeDocument:
                prev.legalRepresentativeDocument || existingClient.legalRepresentativeDocument || '',
            legalRepresentativeDocumentPlace:
                prev.legalRepresentativeDocumentPlace || existingClient.legalRepresentativeDocumentPlace || '',
        }));
    }

    const stepIds = useMemo(() => buildStepIds(), []);

    const safeIndex = Math.min(stepIndex, stepIds.length - 1);
    const stepId = stepIds[safeIndex];
    const meta = stepMetaFor(stepId, wasteEnabled);
    const stepLabelFor = useCallback(
        (id: WizardStepId) => stepMetaFor(id, wasteEnabled).label,
        [wasteEnabled],
    );

    const missingFields = useMemo(
        () =>
            getWasteRequestStepErrors(stepId, form, catalogs, {
                requiresPrecheck: true,
                precheck,
                isChecking,
                requireAxleConfiguration,
                weighingEnabled,
                wasteEnabled,
            }),
        [stepId, form, catalogs, precheck, isChecking, requireAxleConfiguration, wasteEnabled, weighingEnabled],
    );
    const canAdvance = missingFields.length === 0;

    const next = useCallback(() => {
        setStepIndex((current) =>
            current < stepIds.length - 1 ? current + 1 : current,
        );
    }, [stepIds.length]);
    const back = useCallback(() => {
        setStepIndex((current) => (current > 0 ? current - 1 : current));
    }, []);
    const goTo = useCallback((targetIndex: number) => {
        setStepIndex((current) =>
            targetIndex >= 0 && targetIndex <= current ? targetIndex : current,
        );
    }, []);

    return {
        stepIndex: safeIndex,
        stepId,
        stepIds,
        stepMeta: meta,
        canAdvance,
        missingFields,
        next,
        back,
        goTo,
        isLastStep: safeIndex === stepIds.length - 1,
        stepLabel: stepLabelFor,
    };
}
