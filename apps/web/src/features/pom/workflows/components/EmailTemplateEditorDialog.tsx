import { useRef, useState } from 'react';
import {
    WORKFLOW_EMAIL_HTML_MAX_LENGTH,
    WORKFLOW_EMAIL_VARIABLES,
    type WorkflowEffect,
    type WorkflowEmailVariable,
} from '@repo/shared';
import { Eye } from 'lucide-react';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Label } from '../../../../components/ui/label';
import { Textarea } from '../../../../components/ui/textarea';
import { buildWorkflowEmailPreview } from '../lib/email-template-preview';

export function EmailTemplateEditorDialog({
    effect,
    sample,
    onClose,
    onSave,
}: {
    effect: WorkflowEffect;
    sample: Record<WorkflowEmailVariable, string>;
    onClose: () => void;
    onSave: (patch: Pick<WorkflowEffect, 'bodyHtml' | 'htmlEnabled'>) => void;
}) {
    const [bodyHtml, setBodyHtml] = useState(effect.bodyHtml ?? '');
    const [htmlEnabled, setHtmlEnabled] = useState(
        effect.htmlEnabled ?? Boolean(effect.bodyHtml?.trim()),
    );
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    function insertVariable(key: WorkflowEmailVariable) {
        const token = `{{${key}}}`;
        const textarea = textareaRef.current;
        const start = textarea?.selectionStart ?? bodyHtml.length;
        const end = textarea?.selectionEnd ?? start;
        const next = `${bodyHtml.slice(0, start)}${token}${bodyHtml.slice(end)}`;
        setBodyHtml(next);
        requestAnimationFrame(() => {
            if (!textareaRef.current) return;
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(start + token.length, start + token.length);
        });
    }

    const preview = buildWorkflowEmailPreview(
        { ...effect, bodyHtml, htmlEnabled },
        sample,
    );

    return (
        <ResponsiveDialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <ResponsiveDialogContent size="viewer" className="overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Editor de plantilla HTML</DialogTitle>
                    <DialogDescription>
                        Personaliza el correo con HTML y variables. Los cambios se guardan con el borrador
                        del flujo.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-5">
                    <section className="flex flex-col gap-2">
                        <div className="flex items-baseline gap-2">
                            <span className="text-sm font-semibold">Variables disponibles</span>
                            <span className="text-xs text-muted-foreground">
                                Haz clic para insertar en el HTML
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {(Object.entries(WORKFLOW_EMAIL_VARIABLES) as [WorkflowEmailVariable, string][]).map(
                                ([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => insertVariable(key)}
                                        className="flex flex-col items-start rounded-lg border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-muted"
                                    >
                                        <span className="text-xs font-medium text-foreground">{label}</span>
                                        <span className="font-mono text-[11px] text-muted-foreground">
                                            {`{{${key}}}`}
                                        </span>
                                    </button>
                                ),
                            )}
                        </div>
                    </section>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <section className="flex min-w-0 flex-col gap-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <Label htmlFor="effect-html" className="text-sm font-semibold">
                                    Cuerpo HTML
                                </Label>
                                <label className="flex cursor-pointer items-center gap-2 text-sm">
                                    <Checkbox
                                        id="effect-html-enabled"
                                        checked={htmlEnabled}
                                        onCheckedChange={(checked) => setHtmlEnabled(checked === true)}
                                    />
                                    Activa
                                </label>
                            </div>
                            <Textarea
                                id="effect-html"
                                ref={textareaRef}
                                rows={18}
                                value={bodyHtml}
                                maxLength={WORKFLOW_EMAIL_HTML_MAX_LENGTH}
                                onChange={(event) => setBodyHtml(event.target.value)}
                                placeholder={'<!doctype html>\n<html lang="es">\n...'}
                                className="min-h-[420px] resize-y font-mono text-xs leading-5"
                            />
                        </section>

                        <section className="flex min-w-0 flex-col gap-2">
                            <div className="flex items-center gap-2">
                                <Eye aria-hidden className="size-4 text-muted-foreground" />
                                <span className="text-sm font-semibold">Vista previa</span>
                            </div>
                            <iframe
                                title="Vista previa del correo"
                                sandbox=""
                                srcDoc={preview}
                                className="h-[420px] w-full rounded-lg border border-border bg-white"
                            />
                        </section>
                    </div>

                    <p className="text-xs text-muted-foreground">
                        Puedes pegar HTML completo o un fragmento. Si la plantilla está vacía o inactiva,
                        se usará el diseño predeterminado del sistema.
                    </p>

                    <div className="flex justify-end gap-2 border-t border-border pt-4">
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={() => onSave({ bodyHtml, htmlEnabled })}
                        >
                            Guardar plantilla
                        </Button>
                    </div>
                </div>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
