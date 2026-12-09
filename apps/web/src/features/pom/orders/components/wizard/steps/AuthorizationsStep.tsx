import { memo, useState } from 'react';
import { Banknote, CreditCard, Eye } from 'lucide-react';
import { Checkbox } from '../../../../../../components/ui/checkbox';
import type { StepProps } from '../types';
import { cn } from '../../../../../../lib/utils';
import { formatDownloadUrl, resolveFileType } from '../../../../../../lib/parameter-attributes';
import { WizardSection } from '../WizardSection';
import { DocumentViewerDialog } from '../../../../../../components/DocumentViewerDialogLazy';

const PAYMENT_TERMS = [
    {
        value: 'CONTADO',
        label: 'Anticipado',
        description: 'Pago al momento del servicio.',
        icon: Banknote,
    },
    {
        value: 'CREDITO',
        label: 'Crédito',
        description: 'Requiere estudio de crédito previo.',
        icon: CreditCard,
    },
] as const;

export const AuthorizationsStep = memo(function AuthorizationsStep({
    form,
    setForm,
    catalogs,
}: StepProps) {
    const [viewingDocumentId, setViewingDocumentId] = useState<string | null>(null);
    const policyDocuments = catalogs.dataPolicy.filter((p) => {
        const url = p.attributes?.url;
        return typeof url === 'string' && url.length > 0;
    });
    const viewingDocument = policyDocuments.find((doc) => doc.id === viewingDocumentId) ?? null;

    const creditStudyRequired = form.paymentTerms !== 'CONTADO';

    return (
        <div className="flex flex-col gap-6">
            <WizardSection title="Condición de pago" hint="Selecciona cómo vas a pagar el servicio.">
                <div className="grid gap-3 sm:grid-cols-2">
                    {PAYMENT_TERMS.map((option) => {
                        const selected = form.paymentTerms === option.value;
                        const Icon = option.icon;
                        return (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() =>
                                    setForm({ ...form, paymentTerms: option.value })
                                }
                                className={cn(
                                    'flex items-start gap-3 rounded-lg border p-4 text-left transition-all',
                                    selected
                                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                                        : 'border-border hover:bg-muted',
                                )}
                            >
                                <Icon
                                    className={cn(
                                        'size-5 shrink-0',
                                        selected ? 'text-primary' : 'text-muted-foreground',
                                    )}
                                />
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-sm font-medium text-foreground">
                                        {option.label}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {option.description}
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </WizardSection>

            <WizardSection title="Autorizaciones">
                <label
                    htmlFor="wrw-credit-study"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4 transition-colors hover:bg-muted/40"
                >
                    <Checkbox
                        id="wrw-credit-study"
                        required={creditStudyRequired}
                        checked={form.creditStudyAuthorized}
                        onCheckedChange={(checked) =>
                            setForm({ ...form, creditStudyAuthorized: checked === true })
                        }
                    />
                    <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground">
                            Autorizo el estudio de crédito
                            {creditStudyRequired && (
                                <span className="text-destructive"> *</span>
                            )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {creditStudyRequired
                                ? 'Obligatorio para pago a crédito. Será validado por el área contable.'
                                : 'Opcional para pago a contado, pero agilizá futuras solicitudes a crédito.'}
                        </span>
                    </div>
                </label>

                <label
                    htmlFor="wrw-data-processing"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-4 transition-colors hover:bg-muted/40"
                >
                    <Checkbox
                        id="wrw-data-processing"
                        required
                        checked={form.dataProcessingAccepted}
                        onCheckedChange={(checked) =>
                            setForm({ ...form, dataProcessingAccepted: checked === true })
                        }
                    />
                    <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-foreground">
                            Acepto la Política de Tratamiento de Datos Personales
                            <span className="text-destructive"> *</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Obligatorio. Tu información se tratará conforme a la política vigente.
                        </span>
                        {policyDocuments.length > 0 && (
                            <ul className="mt-1 flex flex-col gap-1">
                                {policyDocuments.map((doc) => (
                                    <li key={doc.id}>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setViewingDocumentId(doc.id);
                                            }}
                                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-2 hover:underline"
                                        >
                                            <Eye className="size-3 shrink-0" />
                                            {doc.name}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </label>
            </WizardSection>

            <DocumentViewerDialog
                open={viewingDocument !== null}
                onOpenChange={(open) => !open && setViewingDocumentId(null)}
                documents={
                    viewingDocument
                        ? [
                              {
                                  uri: formatDownloadUrl(viewingDocument.id),
                                  fileType: resolveFileType(viewingDocument.attributes),
                                  fileName: viewingDocument.name,
                              },
                          ]
                        : []
                }
            />
        </div>
    );
});