import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQueries } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
    RUT_DOCUMENT_CODE,
    type CreateWasteRequest,
    type WasteRequest,
    type WasteTypeCatalog,
} from '@repo/shared';
import { AlertCircle, ClipboardList, FileUp, Package, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api-client';
import { fadeUp, staggerContainer } from '../../lib/motion';
import { Button } from '../ui/button';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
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
import type { Catalogs, WizardStepId, WizardTransport } from './types';

const STEP_ICONS: Record<WizardStepId, typeof ClipboardList> = {
    requester: ClipboardList,
    documents: FileUp,
    wasteDetail: Package,
    authorizations: ShieldCheck,
};

export function WasteRequestWizard({
    catalogs,
    onDone,
    chrome,
    transport,
    doneLabel,
    showPricing = true,
}: {
    catalogs: Catalogs;
    onDone: () => void;
    chrome: 'dialog' | 'standalone';
    transport: WizardTransport;
    doneLabel?: string;
    showPricing?: boolean;
}) {
    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);
    const [form, setForm] = useState<CreateWasteRequest>(emptyWasteRequestForm);

    const documentNumber = form.requesterDocumentNumber;

    const precheck = useWasteRequestPrecheck(documentNumber, transport.onPrecheck);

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
    );

    const [showValidation, setShowValidation] = useState(false);

    const requestedWasteTypeIds = useMemo(
        () =>
            stepId === 'wasteDetail' && !!documentNumber
                ? [...new Set(form.items.map((i) => i.wasteTypeId).filter(Boolean))]
                : [],
        [stepId, documentNumber, form.items],
    );

    const { byWasteType: catalogsByWasteType, isPending: isCatalogLoading } = useQueries({
        queries: requestedWasteTypeIds.map((wasteTypeId) => ({
            queryKey: ['waste-type-catalog', documentNumber, wasteTypeId],
            queryFn: () =>
                transport.onCatalogByWasteType(wasteTypeId, documentNumber),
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
        setForm((prev) => {
            let changed = false;
            const items = prev.items.map((item) => {
                const catalog = catalogsByWasteType[item.wasteTypeId];
                if (!catalog) return item;
                const next = { ...item };
                const preferredTreatmentId =
                    next.treatmentId ??
                    (catalog.treatments.length > 0 ? catalog.treatments[0].id : null);
                if (!next.treatmentId && preferredTreatmentId) {
                    next.treatmentId = preferredTreatmentId;
                    changed = true;
                }
                if (!next.tariffId && preferredTreatmentId) {
                    const forTreatment = catalog.tariffs.filter(
                        (t) => t.tratamientoId === preferredTreatmentId,
                    );
                    if (forTreatment.length > 0) {
                        next.tariffId = forTreatment[0].id;
                        changed = true;
                    }
                }
                if (!next.disposalSiteId && catalog.disposalSite?.id) {
                    next.disposalSiteId = catalog.disposalSite.id;
                    changed = true;
                }
                return next;
            });
            return changed ? { ...prev, items } : prev;
        });
    }

    const draftEnabled = stepId === 'documents';

    const draft = useWasteRequestDraft(
        documentNumber,
        draftEnabled,
        transport.onCreateDraft,
        transport.onUploadDraftDocument,
    );

    const requiredDocumentCodes = new Set(precheck.result?.requiredDocumentCodes ?? []);
    if (form.requesterRut?.trim()) requiredDocumentCodes.add(RUT_DOCUMENT_CODE);

    const documentsComplete = [...requiredDocumentCodes].every(
        (code) => !!draft.uploaded[code],
    );

    const submit = useMutation({
        mutationFn: () => {
            if (!draft.draft) throw new Error('Borrador no listo.');
            return transport.onSubmit(form, {
                draftId: draft.draft.id,
                token: draft.draft.token,
            });
        },
        onSuccess: (result) => {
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

    const requiredDocs = useMemo(
        () => catalogs.requiredDocument.filter((p) => requiredDocumentCodes.has(p.code)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [catalogs.requiredDocument, precheck.result?.requiredDocumentCodes, form.requesterRut],
    );
    const supportDocs = useMemo(
        () => catalogs.requiredDocument.filter((p) => !requiredDocumentCodes.has(p.code)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [catalogs.requiredDocument, precheck.result?.requiredDocumentCodes, form.requesterRut],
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
                        <Button onClick={handleSubmit} disabled={submit.isPending}>
                            {submit.isPending ? 'Enviando…' : 'Enviar solicitud'}
                        </Button>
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
                    />
                )}
                {stepId === 'documents' && (
                    <DocumentsStep
                        requiredDocuments={requiredDocs}
                        supportDocuments={supportDocs}
                        uploaded={draft.uploaded}
                        isDraftReady={!!draft.draft && !draft.isCreating}
                        onUpload={draft.upload}
                    />
                )}
                {stepId === 'wasteDetail' && (
                    <WasteDetailStep
                        form={form}
                        setForm={setForm}
                        catalogs={catalogs}
                        tariffs={precheck.result?.tariffs ?? []}
                        catalogsByWasteType={catalogsByWasteType}
                        isCatalogLoading={isCatalogLoading}
                        showPricing={showPricing}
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
                <div className="flex max-h-[60vh] flex-col gap-6 overflow-y-auto pr-1">{children}</div>
                {footer && <DialogFooter>{footer}</DialogFooter>}
            </>
        );
    }
    return (
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
            <Card className="overflow-hidden">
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
