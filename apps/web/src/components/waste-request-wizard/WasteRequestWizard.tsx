import { useCallback, useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'motion/react';
import type { CreateWasteRequest, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../lib/api-client';
import { fadeUp, staggerContainer } from '../../lib/motion';
import { Button } from '../ui/button';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/card';
import { Stepper, type StepperStep } from './Stepper';
import { RequesterStep } from './steps/RequesterStep';
import { WasteDetailStep } from './steps/WasteDetailStep';
import { TariffStep } from './steps/TariffStep';
import { TransportStep } from './steps/TransportStep';
import { AuthorizationsStep } from './steps/AuthorizationsStep';
import { DocumentsStep } from './DocumentsStep';
import { Confirmation } from './Confirmation';
import { FormTemplatesPanel } from './FormTemplatesPanel';
import { useWasteRequestWizard } from './useWasteRequestWizard';
import { useWasteRequestPrecheck } from './useWasteRequestPrecheck';
import { useWasteRequestDraft } from './useWasteRequestDraft';
import type { Catalogs, WizardTransport } from './types';

const EMPTY_KINDS = new Set<string>();

export function WasteRequestWizard({
    catalogs,
    onDone,
    chrome,
    transport,
}: {
    catalogs: Catalogs;
    onDone: () => void;
    chrome: 'dialog' | 'standalone';
    transport: WizardTransport;
}) {
    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);
    const [documentNumber, setDocumentNumber] = useState('');

    const precheck = useWasteRequestPrecheck(documentNumber, transport.onPrecheck);

    const {
        setForm: setWizardForm,
        stepId,
        stepIndex,
        stepIds,
        stepMeta,
        stepLabel,
        form,
        canAdvance: stepCanAdvance,
        next,
        back,
        goTo,
        isLastStep,
    } = useWasteRequestWizard(
        catalogs,
        precheck.result,
        precheck.isChecking,
        EMPTY_KINDS,
    );

    const setForm = useCallback((next: CreateWasteRequest) => {
        setWizardForm(next);
        setDocumentNumber(next.requesterDocumentNumber);
    }, [setWizardForm]);

    const draftEnabled = precheck.result?.isNewClient === true && stepId === 'documents';

    const draft = useWasteRequestDraft(
        documentNumber,
        draftEnabled,
        transport.onCreateDraft,
        transport.onUploadDraftDocument,
    );

    const documentsComplete =
        precheck.result?.isNewClient !== true ||
        (precheck.result?.requiredDocumentCodes ?? []).every((code) => !!draft.uploaded[code]);

    const submit = useMutation({
        mutationFn: () => {
            if (precheck.result?.isNewClient) {
                if (!draft.draft) throw new Error('Borrador no listo.');
                return transport.onSubmit(form, {
                    draftId: draft.draft.id,
                    token: draft.draft.token,
                });
            }
            return transport.onSubmit(form, {});
        },
        onSuccess: (result) => {
            setCreatedRequest(result);
            if (chrome === 'dialog') {
                toast.success(`Solicitud ${result.folio} creada.`);
                onDone();
            }
        },
    });

    const steps: StepperStep[] = stepIds.map((id, index) => ({
        label: stepLabel(id),
        state:
            index < stepIndex ? 'completed' : index === stepIndex ? 'active' : 'pending',
        onClick: index < stepIndex ? () => goTo(index) : undefined,
    }));

    if (createdRequest && chrome === 'standalone') {
        return (
            <StepChrome chrome={chrome} title="Solicitud registrada">
                <Confirmation wasteRequest={createdRequest} />
            </StepChrome>
        );
    }

    const requiredDocs = catalogs.requiredDocument.filter((p) =>
        (precheck.result?.requiredDocumentCodes ?? []).includes(p.code),
    );

    const canAdvance =
        stepId === 'documents'
            ? documentsComplete && !!draft.draft && !draft.isCreating
            : stepCanAdvance;

    return (
        <StepChrome
            chrome={chrome}
            title={stepMeta.title}
            description={stepMeta.description}
            stepper={<Stepper steps={steps} />}
            footer={
                <>
                    {chrome === 'dialog' && (
                        <Button type="button" variant="ghost" onClick={onDone}>
                            Cancelar
                        </Button>
                    )}
                    {stepIndex > 0 && (
                        <Button type="button" variant="outline" onClick={back}>
                            Atrás
                        </Button>
                    )}
                    {isLastStep ? (
                        <Button
                            onClick={() => submit.mutate()}
                            disabled={!canAdvance || submit.isPending}
                        >
                            {submit.isPending ? 'Enviando…' : 'Enviar solicitud'}
                        </Button>
                    ) : (
                        <Button onClick={next} disabled={!canAdvance}>
                            Siguiente
                        </Button>
                    )}
                </>
            }
        >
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
                        uploaded={draft.uploaded}
                        isDraftReady={!!draft.draft && !draft.isCreating}
                        onUpload={draft.upload}
                    />
                )}
                {stepId === 'wasteDetail' && (
                    <WasteDetailStep form={form} setForm={setForm} catalogs={catalogs} />
                )}
                {stepId === 'tariff' && (
                    <TariffStep
                        form={form}
                        setForm={setForm}
                        tariffs={precheck.result?.tariffs ?? []}
                        vehicleTypes={catalogs.vehicleType}
                    />
                )}
                {stepId === 'transport' && (
                    <TransportStep form={form} setForm={setForm} catalogs={catalogs} />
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
    footer,
    children,
}: {
    chrome: 'dialog' | 'standalone';
    title: string;
    description?: string;
    stepper?: ReactNode;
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
            <Card>
                <CardHeader>
                    <CardTitle>{title}</CardTitle>
                    {description && <CardDescription>{description}</CardDescription>}
                    {stepper && <div className="pt-2">{stepper}</div>}
                </CardHeader>
                <CardContent className="flex flex-col gap-6">
                    {children}
                    {footer && <div className="flex items-center justify-end gap-2">{footer}</div>}
                </CardContent>
            </Card>
        </motion.div>
    );
}
