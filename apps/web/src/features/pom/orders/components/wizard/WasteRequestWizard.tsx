import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
    RUT_DOCUMENT_CODE,
    isSupportDocument,
    type CreateWasteRequest,
    type WasteRequest,
    type WasteTypeCatalog,
} from '@repo/shared';
import { AlertCircle, ClipboardList, FileUp, Package, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../../../../lib/api-client';
import { fadeUp, staggerContainer } from '../../../../../lib/motion';
import { Button } from '../../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../../components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../../components/ui/card';
import { Stepper, type StepperStep } from './Stepper';
import { RequesterStep } from './steps/RequesterStep';
import { WasteDetailStep } from './steps/WasteDetailStep';
import { AuthorizationsStep } from './steps/AuthorizationsStep';
import { DocumentsStep } from './DocumentsStep';
import { Confirmation } from './Confirmation';
import { FormTemplatesPanel } from './FormTemplatesPanel';
import { useWasteRequestWizard, emptyWasteRequestForm } from './useWasteRequestWizard';
import { useWasteRequestPrecheck } from './useWasteRequestPrecheck';
import { useWasteRequestDraft } from './useWasteRequestDraft';
import {
    applyCatalogDefaults,
    readCachedCatalogs,
    withDerivedDisposalSites,
} from './apply-catalog-defaults';
import type { ClientFleetSource } from './DeliveryVehiclesSection';
import type { Catalogs, WizardStepId, WizardTransport } from './types';
import { OnlineButton } from '@/components/OnlineButton';

const STEP_ICONS: Record<WizardStepId, typeof ClipboardList> = {
    requester: ClipboardList,
    documents: FileUp,
    wasteDetail: Package,
    authorizations: ShieldCheck,
};

const ERROR_FIELD_MAP: { match: string; id: string }[] = [
    { match: 'tipo de documento', id: 'wrw-document-type' },
    { match: 'RUT', id: 'wrw-rut' },
    { match: 'razón social', id: 'wrw-name' },
    { match: 'correo', id: 'wrw-email' },
    { match: 'teléfono', id: 'wrw-phone' },
    { match: 'representante legal', id: 'wrw-legal-rep' },
    { match: 'cédula', id: 'wrw-legal-rep-doc' },
    { match: 'lugar de expedición', id: 'wrw-legal-rep-place' },
    { match: 'NUAP', id: 'wrw-nuap' },
    { match: 'tipo de recurso', id: 'wrw-contract-public' },
    { match: 'Tipo de vehículo', id: 'wrw-vehicle-type' },
    { match: 'configuración de ejes', id: 'wrw-axle-configuration' },
    { match: 'viajes', id: 'wrw-trips' },
    { match: 'departamento de recolección', id: 'wrw-pickup-department' },
    { match: 'ciudad de recolección', id: 'wrw-pickup-city' },
    { match: 'dirección de recolección', id: 'wrw-pickup-address' },
    { match: 'fecha de inicio', id: 'wrw-pickup-start-date' },
    { match: 'departamento de entrega', id: 'wrw-dropoff-department' },
    { match: 'ciudad de entrega', id: 'wrw-dropoff-city' },
    { match: 'dirección de entrega', id: 'wrw-dropoff-address' },
    { match: 'Política de Tratamiento', id: 'wrw-data-processing' },
    { match: 'estudio de crédito', id: 'wrw-credit-study' },
];

function fieldIdForError(message: string) {
    return ERROR_FIELD_MAP.find((entry) => message.includes(entry.match))?.id;
}

function readSavedForm(key: string): Partial<CreateWasteRequest> | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? (parsed as Partial<CreateWasteRequest>) : null;
    } catch {
        return null;
    }
}

function removeSavedForm(key: string | null) {
    if (!key) return;
    try {
        localStorage.removeItem(key);
    } catch {
        return;
    }
}

export function WasteRequestWizard({
    catalogs,
    onDone,
    chrome,
    transport,
    doneLabel,
    showPricing = true,
    initialValues,
    hidePrecheckNotices = false,
    wasteTypePortalOrgId,
    subjectKey,
    fleet,
    wasteEnabled = true,
    weighingEnabled = true,
}: {
    fleet?: ClientFleetSource;
    wasteEnabled?: boolean;
    weighingEnabled?: boolean;
    catalogs: Catalogs;
    onDone: () => void;
    chrome: 'dialog' | 'standalone';
    transport: WizardTransport;
    doneLabel?: string;
    showPricing?: boolean;
    initialValues?: Partial<CreateWasteRequest>;
    hidePrecheckNotices?: boolean;
    wasteTypePortalOrgId?: string;
    subjectKey: string;
}) {
    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);
    const formStorageKey = subjectKey ? `waste-request-form:${subjectKey}` : null;
    const [form, setForm] = useState<CreateWasteRequest>(() => ({
        ...emptyWasteRequestForm,
        ...initialValues,
        ...(formStorageKey ? readSavedForm(formStorageKey) : null),
    }));

    useEffect(() => {
        if (!formStorageKey) return;
        try {
            localStorage.setItem(formStorageKey, JSON.stringify(form));
        } catch {
            return;
        }
    }, [form, formStorageKey]);

    const precheck = useWasteRequestPrecheck(subjectKey, transport.onPrecheck);

    const {
        stepId,
        stepIndex,
        stepIds,
        stepMeta,
        stepLabel,
        canAdvance: stepCanAdvance,
        missingFields: stepMissingFields,
        next,
        back,
        goTo,
        isLastStep,
    } = useWasteRequestWizard(
        form,
        setForm,
        catalogs,
        precheck.result,
        precheck.isChecking,
        showPricing,
        wasteEnabled,
        weighingEnabled,
    );

    const queryClient = useQueryClient();
    const [showValidation, setShowValidation] = useState(false);

    const requestedWasteTypeIds = useMemo(
        () =>
            stepId === 'wasteDetail' && !!subjectKey
                ? [...new Set(form.items.map((i) => i.wasteTypeId).filter(Boolean))]
                : [],
        [stepId, subjectKey, form.items],
    );

    const { byWasteType: catalogsByWasteType, isPending: isCatalogLoading } = useQueries({
        queries: requestedWasteTypeIds.map((wasteTypeId) => ({
            queryKey: ['waste-type-catalog', subjectKey, wasteTypeId],
            queryFn: () => transport.onCatalogByWasteType(wasteTypeId),
            staleTime: 60_000,
            refetchOnWindowFocus: false,
        })),
        combine: (results) => {
            const byWasteType: Record<string, WasteTypeCatalog> = {};
            requestedWasteTypeIds.forEach((id, index) => {
                const data = results[index]?.data;
                if (data) byWasteType[id] = data;
            });
            return {
                byWasteType,
                isPending: results.some((r) => r.isPending),
            };
        },
    });

    const [appliedCatalogs, setAppliedCatalogs] = useState<
        Record<string, WasteTypeCatalog>
    >({});
    const pendingCatalogIds = Object.keys(catalogsByWasteType).filter(
        (id) => catalogsByWasteType[id] !== appliedCatalogs[id],
    );
    if (pendingCatalogIds.length > 0) {
        setAppliedCatalogs((prev) => {
            const next = { ...prev };
            for (const id of pendingCatalogIds) next[id] = catalogsByWasteType[id];
            return next;
        });
    }

    const { items: itemsWithDefaults, changed: itemsChanged } = applyCatalogDefaults(
        form.items,
        catalogsByWasteType,
    );
    if (itemsChanged) {
        setForm((prev) => ({ ...prev, items: itemsWithDefaults }));
    }

    const draftEnabled = stepId === 'documents';

    const draft = useWasteRequestDraft(
        subjectKey,
        draftEnabled,
        transport.onCreateDraft,
        transport.onUploadDraftDocument,
        transport.onDeleteDraftDocument,
    );

    const requiredDocs = useMemo(() => {
        const codes = new Set(precheck.result?.requiredDocumentCodes ?? []);
        if (form.requesterRut?.trim()) codes.add(RUT_DOCUMENT_CODE);
        return catalogs.requiredDocument.filter((doc) => codes.has(doc.code));
    }, [catalogs.requiredDocument, precheck.result?.requiredDocumentCodes, form.requesterRut]);

    const requiredDocumentCodes = useMemo(
        () => new Set(requiredDocs.map((doc) => doc.code)),
        [requiredDocs],
    );

    const documentsComplete = [...requiredDocumentCodes].every(
        (code) => !!draft.uploaded[code],
    );

    const submit = useMutation({
        mutationFn: () => {
            if (!draft.draft) throw new Error('Borrador no listo.');
            return transport.onSubmit(
                {
                    ...form,
                    items: withDerivedDisposalSites(
                        form.items,
                        readCachedCatalogs(queryClient, subjectKey, form.items),
                    ),
                },
                { draftId: draft.draft.id },
            );
        },
        onSuccess: (result) => {
            removeSavedForm(formStorageKey);
            setCreatedRequest(result);
            if (chrome === 'dialog') {
                toast.success(`Solicitud ${result.folio} creada.`);
                onDone();
            }
        },
    });

    const steps: StepperStep[] = useMemo(
        () =>
            stepIds.map((id, index) => ({
                label: stepLabel(id),
                state:
                    index < stepIndex ? 'completed' : index === stepIndex ? 'active' : 'pending',
                onClick:
                    index < stepIndex
                        ? () => {
                              setShowValidation(false);
                              goTo(index);
                          }
                        : undefined,
            })),
        [stepIds, stepLabel, stepIndex, goTo],
    );

    const progress = Math.round((stepIndex / Math.max(1, stepIds.length - 1)) * 100);
    const StepIcon = STEP_ICONS[stepId];

    const supportDocs = useMemo(
        () =>
            catalogs.requiredDocument.filter(
                (p) => !requiredDocumentCodes.has(p.code) && isSupportDocument(p.attributes),
            ),
        [catalogs.requiredDocument, requiredDocumentCodes],
    );

    const documentsMissingFields =
        !draft.draft || draft.isCreating
            ? ['Espera a que se prepare la carga de documentos']
            : requiredDocs.filter((doc) => !draft.uploaded[doc.code]).map((doc) => doc.name);

    const canAdvance =
        stepId === 'documents'
            ? documentsComplete && !!draft.draft && !draft.isCreating
            : stepCanAdvance;

    const missingFields = stepId === 'documents' ? documentsMissingFields : stepMissingFields;

    const firstMissingField = showValidation ? missingFields[0] : undefined;
    useEffect(() => {
        if (!firstMissingField) return;
        const id = fieldIdForError(firstMissingField);
        if (!id) return;
        const element = document.getElementById(id);
        if (!element) return;
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.focus({ preventScroll: true });
    }, [firstMissingField, stepId]);

    const handleNext = useCallback(() => {
        if (!canAdvance) {
            setShowValidation(true);
            return;
        }
        setShowValidation(false);
        next();
    }, [canAdvance, next]);

    const handleBack = useCallback(() => {
        setShowValidation(false);
        back();
    }, [back]);

    const handleSubmit = useCallback(() => {
        if (!canAdvance) {
            setShowValidation(true);
            return;
        }
        submit.mutate();
    }, [canAdvance, submit]);

    if (createdRequest && chrome === 'standalone') {
        return (
            <StepChrome chrome={chrome} title="Solicitud registrada">
                <Confirmation wasteRequest={createdRequest} />
                {doneLabel && (
                    <div className="flex justify-center">
                        <Button onClick={onDone}>{doneLabel}</Button>
                    </div>
                )}
            </StepChrome>
        );
    }

    return (
        <StepChrome
            chrome={chrome}
            title={stepMeta.title}
            description={stepMeta.description}
            stepper={<Stepper steps={steps} />}
            progress={progress}
            icon={StepIcon}
            footer={
                <>
                    {chrome === 'dialog' && (
                        <Button type="button" variant="ghost" onClick={onDone}>
                            Cancelar
                        </Button>
                    )}
                    {stepIndex > 0 && (
                        <Button type="button" variant="outline" onClick={handleBack}>
                            Atrás
                        </Button>
                    )}
                    {isLastStep ? (
                        <OnlineButton onClick={handleSubmit} disabled={submit.isPending}>
                            {submit.isPending ? 'Enviando…' : 'Enviar solicitud'}
                        </OnlineButton>
                    ) : (
                        <Button onClick={handleNext}>Siguiente</Button>
                    )}
                </>
            }
        >
            {showValidation && missingFields.length > 0 && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        <div className="flex flex-col gap-1">
                            <span>Revisa estos datos antes de continuar:</span>
                            {missingFields.map((field) => (
                                <span key={field}>- {field}</span>
                            ))}
                        </div>
                    </AlertDescription>
                </Alert>
            )}

            {submit.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(submit.error as ApiError).message ?? 'No se pudo enviar la solicitud.'}
                    </AlertDescription>
                </Alert>
            )}

            {stepId === 'documents' && draft.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{draft.error}</AlertDescription>
                </Alert>
            )}

            {stepId === 'requester' && (
                <FormTemplatesPanel templates={catalogs.formTemplate ?? []} />
            )}

            <motion.div key={stepId} variants={fadeUp} initial="hidden" animate="visible">
                {stepId === 'requester' && (
                    <RequesterStep
                        form={form}
                        setForm={setForm}
                        catalogs={catalogs}
                        precheck={precheck.result}
                        isChecking={precheck.isChecking}
                        precheckError={precheck.error}
                        hideNotices={hidePrecheckNotices}
                        generatorsPath={transport.generatorsPath}
                        wasteEnabled={wasteEnabled}
                    />
                )}
                {stepId === 'documents' && (
                    <DocumentsStep
                        requiredDocuments={requiredDocs}
                        supportDocuments={supportDocs}
                        uploaded={draft.uploaded}
                        isDraftReady={!!draft.draft && !draft.isCreating}
                        onUpload={draft.upload}
                        onRemove={draft.remove}
                    />
                )}
                {stepId === 'wasteDetail' && (
                    <WasteDetailStep
                        form={form}
                        setForm={setForm}
                        catalogs={catalogs}
                        tariffs={precheck.result?.tariffs ?? []}
                        vehicleTariffs={precheck.result?.vehicleTariffs ?? []}
                        catalogsByWasteType={catalogsByWasteType}
                        isCatalogLoading={isCatalogLoading}
                        showPricing={showPricing}
                        weighingEnabled={weighingEnabled}
                        wasteTypePortalOrgId={wasteTypePortalOrgId}
                        fleet={fleet}
                        wasteEnabled={wasteEnabled}
                        catalogSource={{
                            subjectKey,
                            load: transport.onCatalogByWasteType,
                        }}
                    />
                )}
                {stepId === 'authorizations' && (
                    <AuthorizationsStep form={form} setForm={setForm} catalogs={catalogs} />
                )}
            </motion.div>
        </StepChrome>
    );
}

function StepChrome({
    chrome,
    title,
    description,
    stepper,
    progress,
    icon: Icon,
    footer,
    children,
}: {
    chrome: 'dialog' | 'standalone';
    title: string;
    description?: string;
    stepper?: ReactNode;
    progress?: number;
    icon?: typeof ClipboardList;
    footer?: ReactNode;
    children: ReactNode;
}) {
    if (chrome === 'dialog') {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && <DialogDescription>{description}</DialogDescription>}
                </DialogHeader>
                {stepper && <div className="py-2">{stepper}</div>}
                <div className="flex max-h-[60vh] flex-col gap-6 overflow-y-auto pr-1 [&_th]:static">{children}</div>
                {footer && <DialogFooter>{footer}</DialogFooter>}
            </>
        );
    }
    return (
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
            <Card className="overflow-clip">
                <CardHeader className="border-b border-border">
                    <div className="flex items-start gap-3">
                        {Icon && (
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Icon className="size-5" />
                            </div>
                        )}
                        <div className="flex flex-1 flex-col gap-1">
                            <CardTitle>{title}</CardTitle>
                            {description && <CardDescription>{description}</CardDescription>}
                        </div>
                    </div>
                    {stepper && <div className="pt-3">{stepper}</div>}
                    {typeof progress === 'number' && (
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                            <div
                                className="h-full bg-primary transition-all duration-300"
                                style={{ width: `${Math.max(4, progress)}%` }}
                            />
                        </div>
                    )}
                </CardHeader>
                <CardContent className="flex flex-col gap-6 pt-6">
                    {children}
                    {footer && (
                        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                            {footer}
                        </div>
                    )}
                </CardContent>
            </Card>
        </motion.div>
    );
}
