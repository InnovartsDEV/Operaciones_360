import { useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'motion/react';
import type { CreateWasteRequest, WasteRequest, WasteRequestDocument } from '@repo/shared';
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
import { TransportStep } from './steps/TransportStep';
import { AuthorizationsStep } from './steps/AuthorizationsStep';
import { DocumentsStep } from './DocumentsStep';
import { Confirmation } from './Confirmation';
import { BASE_STEP_LABELS, useWasteRequestWizard } from './useWasteRequestWizard';
import type { Catalogs } from './types';

const STEP_TITLES = [
    'Datos del solicitante',
    'Detalle del residuo',
    'Transporte y recolección',
    'Autorizaciones',
] as const;
const STEP_DESCRIPTIONS = [
    'Completa los datos de quien solicita la recolección.',
    'Indica el tipo y la cantidad aproximada del residuo.',
    'Dinos si necesitas que RCH recoja el residuo.',
    'Confirma las autorizaciones para enviar tu solicitud.',
] as const;

export function WasteRequestWizard({
    catalogs,
    onCreate,
    onUploadDocument,
    onDone,
    chrome,
}: {
    catalogs: Catalogs;
    onCreate: (dto: CreateWasteRequest) => Promise<WasteRequest>;
    onUploadDocument: (
        wasteRequestId: string,
        documentKind: string,
        file: File,
    ) => Promise<WasteRequestDocument>;
    onDone: () => void;
    chrome: 'dialog' | 'standalone';
}) {
    const wizard = useWasteRequestWizard();
    const [createdRequest, setCreatedRequest] = useState<WasteRequest | null>(null);
    const [documentsConfirmed, setDocumentsConfirmed] = useState(false);
    const needsDocuments = createdRequest?.clientId === null && !documentsConfirmed;

    const create = useMutation({
        mutationFn: () => onCreate(wizard.form),
        onSuccess: (result) => {
            setCreatedRequest(result);
            // Cliente existente (paso 7 del flujo principal) — nada más que
            // resolver en el diálogo interno; el público sí muestra confirmación.
            if (chrome === 'dialog' && result.clientId !== null) {
                toast.success(`Solicitud ${result.folio} creada.`);
                onDone();
            }
        },
    });

    function handleDocumentsFinished() {
        setDocumentsConfirmed(true);
        if (chrome === 'dialog' && createdRequest) {
            toast.success(`Solicitud ${createdRequest.folio} creada.`);
            onDone();
        }
    }

    const steps: StepperStep[] = BASE_STEP_LABELS.map((label, index) => ({
        label,
        state: createdRequest
            ? 'completed'
            : index < wizard.step
              ? 'completed'
              : index === wizard.step
                ? 'active'
                : 'pending',
    }));
    steps.push({
        label: 'Documentos',
        state: !createdRequest ? 'disabled' : needsDocuments ? 'active' : 'completed',
    });

    // Never reached for chrome='dialog' — it closes via onDone as soon as the
    // outcome is known (existing client on create, or documents finished).
    if (createdRequest && !needsDocuments) {
        return (
            <StepChrome chrome={chrome} title="Solicitud registrada">
                <Confirmation wasteRequest={createdRequest} />
            </StepChrome>
        );
    }

    if (createdRequest && needsDocuments) {
        return (
            <StepChrome
                chrome={chrome}
                title={`Documentos requeridos — ${createdRequest.folio}`}
                description="Este NIT no está registrado como cliente."
                stepper={<Stepper steps={steps} />}
                footer={<Button onClick={handleDocumentsFinished}>Finalizar</Button>}
            >
                <DocumentsStep
                    requiredDocuments={catalogs.requiredDocument}
                    onUpload={(documentKind, file) =>
                        onUploadDocument(createdRequest.id, documentKind, file)
                    }
                />
            </StepChrome>
        );
    }

    const StepContent = [RequesterStep, WasteDetailStep, TransportStep, AuthorizationsStep][
        wizard.step
    ];

    return (
        <StepChrome
            chrome={chrome}
            title={STEP_TITLES[wizard.step]}
            description={STEP_DESCRIPTIONS[wizard.step]}
            stepper={<Stepper steps={steps} />}
            footer={
                <>
                    {chrome === 'dialog' && (
                        <Button type="button" variant="ghost" onClick={onDone}>
                            Cancelar
                        </Button>
                    )}
                    {wizard.step > 0 && (
                        <Button type="button" variant="outline" onClick={wizard.back}>
                            Atrás
                        </Button>
                    )}
                    {wizard.isLastStep ? (
                        <Button
                            onClick={() => create.mutate()}
                            disabled={!wizard.canAdvance || create.isPending}
                        >
                            {create.isPending ? 'Enviando…' : 'Enviar solicitud'}
                        </Button>
                    ) : (
                        <Button onClick={wizard.next} disabled={!wizard.canAdvance}>
                            Siguiente
                        </Button>
                    )}
                </>
            }
        >
            {create.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(create.error as ApiError).message ?? 'No se pudo enviar la solicitud.'}
                    </AlertDescription>
                </Alert>
            )}

            <motion.div key={wizard.step} variants={fadeUp} initial="hidden" animate="visible">
                <StepContent form={wizard.form} setForm={wizard.setForm} catalogs={catalogs} />
            </motion.div>
        </StepChrome>
    );
}

// `children` is the scrollable step body; `footer` (nav buttons) always
// renders outside that scroll area — DialogFooter as a sibling for the
// dialog host, a plain right-aligned row under CardContent for standalone.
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
