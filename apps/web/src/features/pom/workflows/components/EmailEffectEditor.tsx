import { useState } from 'react';
import { Mail } from 'lucide-react';
import {
    WORKFLOW_EMAIL_VARIABLES,
    renderWorkflowText,
    type WorkflowEffect,
    type WorkflowEmailRecipients,
    type WorkflowEmailVariable,
} from '@repo/shared';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { Checkbox } from '../../../../components/ui/checkbox';
import { EmailTemplateEditorDialog } from './EmailTemplateEditorDialog';
import { WORKFLOW_EMAIL_SAMPLE } from '../lib/email-template-preview';

const ROLE_LABEL: Record<string, string> = {
    admin: 'Administrador',
    member: 'Miembro',
    comercial: 'Comercial',
    bascula: 'Báscula',
};

const emptyEffect = (label: string): WorkflowEffect => ({
    kind: 'send-email',
    to: { client: true },
    subject: `Solicitud {folio}: ${label}`,
    body: 'Hola,\n\nLa solicitud {folio} de {cliente} pasó de {etapa_anterior} a {etapa}.\n\n{motivo}\n\n{empresa}',
});

export function EmailEffectEditor({
    effects,
    roles,
    readOnly,
    exitLabel,
    fromName,
    toName,
    onChange,
}: {
    effects: readonly WorkflowEffect[];
    roles: readonly string[];
    readOnly: boolean;
    exitLabel: string;
    fromName: string;
    toName: string;
    onChange: (effects: WorkflowEffect[]) => void;
}) {
    const effect = effects[0];
    const [emails, setEmails] = useState((effect?.to.emails ?? []).join(', '));
    const [templateOpen, setTemplateOpen] = useState(false);
    const setEffect = (patch: Partial<WorkflowEffect>) => effect && onChange([{ ...effect, ...patch }, ...effects.slice(1)]);
    const setTo = (patch: Partial<WorkflowEmailRecipients>) => effect && setEffect({ to: { ...effect.to, ...patch } });
    const toggleRole = (role: string, on: boolean) => {
        const current = new Set(effect?.to.roles ?? []);
        if (on) current.add(role);
        else current.delete(role);
        setTo({ roles: [...current] });
    };
    const commitEmails = () =>
        setTo({
            emails: emails
                .split(/[,;\s]+/)
                .map((value) => value.trim())
                .filter(Boolean),
        });
    const sample = { ...WORKFLOW_EMAIL_SAMPLE, etapa: toName, etapa_anterior: fromName, accion: exitLabel };

    return (
        <section className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                    checked={!!effect}
                    disabled={readOnly}
                    onCheckedChange={(checked) => onChange(checked === true ? [emptyEffect(exitLabel)] : [])}
                />
                <Mail aria-hidden className="size-4 text-muted-foreground" />
                Mandar un correo al tomar esta salida
            </label>
            {effect && (
                <>
                    <fieldset className="flex flex-col gap-2" disabled={readOnly}>
                        <legend className="mb-1 text-xs font-semibold text-foreground/80">A quién</legend>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox checked={!!effect.to.client} disabled={readOnly} onCheckedChange={(c) => setTo({ client: c === true })} />
                            El cliente de la solicitud
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox checked={!!effect.to.assignee} disabled={readOnly} onCheckedChange={(c) => setTo({ assignee: c === true })} />
                            El responsable asignado
                        </label>
                        {roles.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                                <span className="text-xs text-muted-foreground">Miembros con el rol</span>
                                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                                    {roles.map((role) => (
                                        <label key={role} className="flex items-center gap-2 text-sm">
                                            <Checkbox
                                                checked={effect.to.roles?.includes(role) ?? false}
                                                disabled={readOnly}
                                                onCheckedChange={(c) => toggleRole(role, c === true)}
                                            />
                                            {ROLE_LABEL[role] ?? role}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="grid gap-1.5">
                            <Label htmlFor="effect-emails" className="text-xs font-normal text-muted-foreground">
                                Otros correos, separados por coma
                            </Label>
                            <Input
                                id="effect-emails"
                                value={emails}
                                disabled={readOnly}
                                placeholder="gerencia@empresa.com"
                                onChange={(e) => setEmails(e.target.value)}
                                onBlur={commitEmails}
                            />
                        </div>
                    </fieldset>
                    <div className="grid gap-1.5">
                        <Label htmlFor="effect-subject">Asunto</Label>
                        <Input
                            id="effect-subject"
                            value={effect.subject}
                            disabled={readOnly}
                            maxLength={200}
                            onChange={(e) => setEffect({ subject: e.target.value })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="effect-body">Texto de respaldo</Label>
                        <Textarea
                            id="effect-body"
                            rows={4}
                            value={effect.body}
                            disabled={readOnly}
                            maxLength={5000}
                            onChange={(e) => setEffect({ body: e.target.value })}
                        />
                        {!readOnly && (
                            <div className="flex flex-wrap gap-1">
                                {(Object.keys(WORKFLOW_EMAIL_VARIABLES) as WorkflowEmailVariable[]).map((key) => (
                                    <button
                                        key={key}
                                        type="button"
                                        title={WORKFLOW_EMAIL_VARIABLES[key]}
                                        onClick={() => setEffect({ body: `${effect.body}{${key}}` })}
                                        className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground/80 hover:bg-muted/70"
                                    >
                                        {`{${key}}`}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-sm font-medium">Plantilla HTML</span>
                                <span className="text-xs text-muted-foreground">
                                    {effect.htmlEnabled && effect.bodyHtml?.trim()
                                        ? 'Plantilla HTML activa'
                                        : 'Usando el diseño predeterminado del sistema'}
                                </span>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={readOnly}
                                onClick={() => setTemplateOpen(true)}
                            >
                                Editar plantilla HTML
                            </Button>
                        </div>
                    </div>
                    <div className="flex flex-col gap-1 rounded-md bg-muted/50 p-2.5 text-xs">
                        <span className="font-semibold text-foreground/80">Así se vería</span>
                        <span className="font-medium">{renderWorkflowText(effect.subject, sample)}</span>
                        {effect.htmlEnabled && effect.bodyHtml?.trim() ? (
                            <span className="text-muted-foreground">
                                Plantilla HTML activa. Abre el editor para ver la vista previa completa.
                            </span>
                        ) : (
                            <span className="whitespace-pre-line text-muted-foreground">{renderWorkflowText(effect.body, sample)}</span>
                        )}
                    </div>
                    {templateOpen && (
                        <EmailTemplateEditorDialog
                            effect={effect}
                            sample={sample}
                            onClose={() => setTemplateOpen(false)}
                            onSave={(patch) => {
                                setEffect(patch);
                                setTemplateOpen(false);
                            }}
                        />
                    )}
                </>
            )}
        </section>
    );
}
