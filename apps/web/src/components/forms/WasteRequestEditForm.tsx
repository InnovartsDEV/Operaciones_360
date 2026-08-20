import { useMemo, useState } from 'react';
import { useMutation, useQueryClient, useQueries } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
    isRutRequired,
    type CreateWasteRequest,
    type SelectableTariff,
    type WasteRequest,
    type WasteTypeCatalog,
} from '@repo/shared';
import { AlertCircle, ClipboardList, Package, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiClient } from '../../lib/api-client';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '../../lib/waste-request-catalogs';
import { fadeUp, staggerContainer } from '../../lib/motion';
import { Stepper, type StepperStep } from '../waste-request-wizard/Stepper';
import { RequesterStep } from '../waste-request-wizard/steps/RequesterStep';
import { WasteDetailStep } from '../waste-request-wizard/steps/WasteDetailStep';
import { AuthorizationsStep } from '../waste-request-wizard/steps/AuthorizationsStep';
import type { Catalogs } from '../waste-request-wizard/types';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Alert, AlertDescription } from '../ui/alert';
import { Skeleton } from '../ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

type EditStepId = 'requester' | 'wasteDetail' | 'authorizations';

const STEP_META: Record<EditStepId, { label: string; title: string; description: string }> = {
    requester: {
        label: 'Solicitante',
        title: 'Datos del solicitante',
        description: 'Edita los datos de quien solicita la recolección.',
    },
    wasteDetail: {
        label: 'Detalle del residuo',
        title: 'Detalle del residuo',
        description:
            'Ajusta el tipo y la cantidad del residuo, la tarifa del servicio y el transporte.',
    },
    authorizations: {
        label: 'Autorizaciones',
        title: 'Autorizaciones',
        description: 'Confirma las autorizaciones para actualizar la solicitud.',
    },
};

const STEP_ICONS: Record<EditStepId, typeof ClipboardList> = {
    requester: ClipboardList,
    wasteDetail: Package,
    authorizations: ShieldCheck,
};

function toISODate(d: string | Date): string {
    return typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

function mapWasteRequestToForm(wr: WasteRequest): CreateWasteRequest {
    return {
        requesterDocumentTypeId: wr.requesterDocumentTypeId,
        requesterDocumentNumber: wr.requesterDocumentNumber,
        requesterRut: wr.requesterRut,
        requesterName: wr.requesterName,
        requesterEmail: wr.requesterEmail,
        requesterPhone: wr.requesterPhone,
        isPublicUtility: wr.isPublicUtility,
        nuapCode: wr.nuapCode,
        items: wr.items.map((i) => ({
            wasteTypeId: i.wasteTypeId,
            approximateQuantity: i.approximateQuantity,
            measurementUnitId: i.measurementUnitId,
            tariffId: i.tariffId,
            treatmentId: i.treatmentId,
            disposalSiteId: i.disposalSiteId,
        })),
        requiresTransport: wr.requiresTransport,
        vehicleTypeId: wr.vehicleTypeId,
        pickupAddress: wr.pickupAddress,
        pickupDepartment: wr.pickupDepartment,
        pickupCity: wr.pickupCity,
        pickupLat: wr.pickupLat,
        pickupLng: wr.pickupLng,
        pickupFrequencyId: wr.pickupFrequencyId,
        pickupStartDate: wr.pickupStartDate ? toISODate(wr.pickupStartDate) : null,
        pickupWeekdays: wr.pickupWeekdays,
        observations: wr.observations,
        dataProcessingAccepted: wr.dataProcessingAccepted,
        paymentTerms: wr.paymentTerms,
        creditStudyAuthorized: wr.creditStudyAuthorized,
    };
}

function missingFieldsForStep(
    stepId: EditStepId,
    form: CreateWasteRequest,
    catalogs: Catalogs,
): string[] {
    switch (stepId) {
        case 'requester': {
            const missing: string[] = [];
            if (!form.requesterDocumentTypeId) missing.push('Tipo de documento');
            if (!form.requesterDocumentNumber) missing.push('Número de documento');
            const docType = catalogs.documentType.find(
                (p) => p.id === form.requesterDocumentTypeId,
            );
            if (isRutRequired(docType?.code) && !form.requesterRut?.trim())
                missing.push('RUT (número)');
            if (!form.requesterName) missing.push('Razón social / Nombre');
            if (!form.requesterEmail) missing.push('Correo electrónico');
            if (!form.requesterPhone) missing.push('Teléfono de contacto');
            if (form.isPublicUtility && !form.nuapCode) missing.push('Código NUAP');
            return missing;
        }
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
                if (form.pickupWeekdays.length === 0)
                    missing.push('Días de la semana de recolección');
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
    }
}

export function WasteRequestEditForm({
    wasteRequestId,
    wasteRequest,
    onDone,
    chrome = 'standalone',
}: {
    wasteRequestId: string;
    wasteRequest: WasteRequest;
    onDone: () => void;
    chrome?: 'standalone' | 'dialog';
}) {
    const queryClient = useQueryClient();
    const [stepIndex, setStepIndex] = useState(0);
    const [form, setForm] = useState<CreateWasteRequest>(() =>
        mapWasteRequestToForm(wasteRequest),
    );
    const [showValidation, setShowValidation] = useState(false);

    const documentType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.documentType);
    const wasteType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const measurementUnit = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const vehicleType = useParametersForType(WASTE_REQUEST_CATALOG_CODES.vehicleType);
    const pickupFrequency = useParametersForType(WASTE_REQUEST_CATALOG_CODES.pickupFrequency);
    const requiredDocument = useParametersForType(WASTE_REQUEST_CATALOG_CODES.requiredDocument);
    const formTemplate = useParametersForType(WASTE_REQUEST_CATALOG_CODES.formTemplate);
    const dataPolicy = useParametersForType(WASTE_REQUEST_CATALOG_CODES.dataPolicy);

    const catalogs: Catalogs | undefined = useMemo(
        () =>
            documentType.data &&
            wasteType.data &&
            measurementUnit.data &&
            vehicleType.data &&
            pickupFrequency.data &&
            requiredDocument.data &&
            formTemplate.data &&
            dataPolicy.data
                ? {
                      documentType: documentType.data,
                      wasteType: wasteType.data,
                      measurementUnit: measurementUnit.data,
                      vehicleType: vehicleType.data,
                      pickupFrequency: pickupFrequency.data,
                      requiredDocument: requiredDocument.data,
                      formTemplate: formTemplate.data,
                      dataPolicy: dataPolicy.data,
                  }
                : undefined,
        [
            documentType.data,
            wasteType.data,
            measurementUnit.data,
            vehicleType.data,
            pickupFrequency.data,
            requiredDocument.data,
            formTemplate.data,
            dataPolicy.data,
        ],
    );

    const documentNumber = form.requesterDocumentNumber;

    const requestedWasteTypeIds = useMemo(
        () =>
            stepIndex === 1 && !!documentNumber
                ? [...new Set(form.items.map((i) => i.wasteTypeId).filter(Boolean))]
                : [],
        [stepIndex, documentNumber, form],
    );

    const catalogQueries = useQueries({
        queries: requestedWasteTypeIds.map((wasteTypeId) => ({
            queryKey: ['waste-type-catalog', documentNumber, wasteTypeId],
            queryFn: () =>
                apiClient.get<WasteTypeCatalog>(
                    `/api/waste-requests/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(
                        wasteTypeId,
                    )}&documentNumber=${encodeURIComponent(documentNumber)}`,
                ),
            staleTime: 60_000,
        })),
    });

    const catalogsByWasteType = useMemo(() => {
        const map: Record<string, WasteTypeCatalog> = {};
        requestedWasteTypeIds.forEach((id, index) => {
            const data = catalogQueries[index]?.data;
            if (data) map[id] = data;
        });
        return map;
    }, [requestedWasteTypeIds, catalogQueries]);

    const update = useMutation({
        mutationFn: () =>
            apiClient.patch<WasteRequest>(
                `/api/waste-requests/${wasteRequestId}`,
                form,
            ),
        onSuccess: async (result) => {
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequestId] });
            toast.success(`Solicitud ${result.folio} actualizada.`);
            onDone();
        },
    });

    if (!catalogs) {
        return <Skeleton className="h-96 w-full" />;
    }

    const stepIds: EditStepId[] = ['requester', 'wasteDetail', 'authorizations'];
    const stepId = stepIds[stepIndex];
    const meta = STEP_META[stepId];
    const StepIcon = STEP_ICONS[stepId];
    const missing = missingFieldsForStep(stepId, form, catalogs);
    const canAdvance = missing.length === 0;
    const isLastStep = stepIndex === stepIds.length - 1;

    const steps: StepperStep[] = stepIds.map((id, index) => ({
        label: STEP_META[id].label,
        state:
            index < stepIndex ? 'completed' : index === stepIndex ? 'active' : 'pending',
        onClick: index < stepIndex ? () => setStepIndex(index) : undefined,
    }));

    const progress = Math.round((stepIndex / Math.max(1, stepIds.length - 1)) * 100);

    function handleNext() {
        if (!canAdvance) {
            setShowValidation(true);
            return;
        }
        setShowValidation(false);
        setStepIndex((i) => Math.min(i + 1, stepIds.length - 1));
    }

    function handleBack() {
        setShowValidation(false);
        setStepIndex((i) => Math.max(i - 1, 0));
    }

    function handleSubmit() {
        if (!canAdvance) {
            setShowValidation(true);
            return;
        }
        update.mutate();
    }

    const body = (
        <>
            {showValidation && missing.length > 0 && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        Falta completar: {missing.join(', ')}.
                    </AlertDescription>
                </Alert>
            )}

            {update.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(update.error as ApiError).message ??
                            'No se pudo actualizar la solicitud.'}
                    </AlertDescription>
                </Alert>
            )}

            <motion.div key={stepId} variants={fadeUp} initial="hidden" animate="visible">
                {stepId === 'requester' && (
                    <RequesterStep
                        form={form}
                        setForm={setForm}
                        catalogs={catalogs}
                        precheck={null}
                        isChecking={false}
                        precheckError={null}
                    />
                )}
                {stepId === 'wasteDetail' && (
                    <WasteDetailStep
                        form={form}
                        setForm={setForm}
                        catalogs={catalogs}
                        tariffs={[] as SelectableTariff[]}
                        catalogsByWasteType={catalogsByWasteType}
                        isCatalogLoading={catalogQueries.some((q) => q.isPending)}
                    />
                )}
                {stepId === 'authorizations' && (
                    <AuthorizationsStep form={form} setForm={setForm} catalogs={catalogs} />
                )}
            </motion.div>
        </>
    );

    const footer = (
        <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onDone}>
                Cancelar
            </Button>
            {stepIndex > 0 && (
                <Button type="button" variant="outline" onClick={handleBack}>
                    Atrás
                </Button>
            )}
            {isLastStep ? (
                <Button onClick={handleSubmit} disabled={update.isPending}>
                    {update.isPending ? 'Guardando…' : 'Guardar cambios'}
                </Button>
            ) : (
                <Button onClick={handleNext}>Siguiente</Button>
            )}
        </div>
    );

    const stepperBlock = (
        <div className="flex flex-col gap-2">
            <Stepper steps={steps} />
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${Math.max(4, progress)}%` }}
                />
            </div>
        </div>
    );

    if (chrome === 'dialog') {
        return (
            <div className="flex flex-col gap-4">
                {stepperBlock}
                <div className="flex flex-col gap-6">
                    {body}
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                    {footer}
                </div>
            </div>
        );
    }

    return (
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
            <Card className="overflow-hidden">
                <CardHeader className="border-b border-border">
                    <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <StepIcon className="size-5" />
                        </div>
                        <div className="flex flex-1 flex-col gap-1">
                            <CardTitle>{meta.title}</CardTitle>
                            <CardDescription>{meta.description}</CardDescription>
                        </div>
                    </div>
                    <div className="pt-3">{stepperBlock}</div>
                </CardHeader>
                <CardContent className="flex flex-col gap-6 pt-6">
                    {body}
                    <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                        {footer}
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}
