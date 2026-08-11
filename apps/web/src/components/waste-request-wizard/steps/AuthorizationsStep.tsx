import { Banknote, CreditCard } from 'lucide-react';
import { Checkbox } from '../../ui/checkbox';
import type { StepProps } from '../types';
import { cn } from '../../../lib/utils';

const PAYMENT_TERMS = [
    {
        value: 'CONTADO',
        label: 'Contado',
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

export function AuthorizationsStep({ form, setForm, catalogs }: StepProps) {
    const policyUrl = catalogs.dataPolicy.find((p) => {
        const url = p.attributes?.url;
        return typeof url === 'string' && url.length > 0;
    })?.attributes?.url as string | undefined;

    const creditStudyRequired = form.paymentTerms !== 'CONTADO';

    return (
        <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
                <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Condición de pago
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Selecciona cómo vas a pagar el servicio.
                    </p>
                </div>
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
            </section>

            <section className="flex flex-col gap-3">
                <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Autorizaciones
                    </h3>
                </div>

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
                            Acepto la{' '}
                            {policyUrl ? (
                                <a
                                    href={policyUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-primary underline-offset-2 hover:underline"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    Política de Tratamiento de Datos Personales
                                </a>
                            ) : (
                                'Política de Tratamiento de Datos Personales'
                            )}
                            <span className="text-destructive"> *</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                            Obligatorio. Tu información se tratará conforme a la política vigente.
                        </span>
                    </div>
                </label>
            </section>
        </div>
    );
}