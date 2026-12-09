import { useState, type FormEvent } from 'react';
import type { FormField } from '@repo/shared';
import { buildAnswerSchema, buildFieldAnswerSchema } from '@repo/shared';
import { FieldValueInput } from './FieldValueInput';
import { Label } from '../../../../../components/ui/label';
import { Button } from '../../../../../components/ui/button';
import { Separator } from '../../../../../components/ui/separator';

function translateAnswerIssue(issue: {
    code: string;
    format?: string;
    message: string;
    maximum?: unknown;
}): string {
    if (issue.code === 'invalid_type' || issue.code === 'too_small') return 'Este campo es obligatorio.';
    if (issue.code === 'invalid_format' && issue.format === 'email') {
        return 'Ingresa un correo electrónico válido.';
    }
    if (issue.code === 'too_big' && typeof issue.maximum === 'number') {
        return `Máximo ${issue.maximum} caracteres.`;
    }
    return issue.message;
}

function validateField(field: FormField, value: unknown): string | undefined {
    if (value === '' || value === undefined || value === null) return undefined;
    const result = buildFieldAnswerSchema(field).safeParse(value);
    if (result.success) return undefined;
    return translateAnswerIssue(result.error.issues[0]);
}

const LIVE_VALIDATED_TYPES = ['SHORT_TEXT', 'LONG_TEXT', 'EMAIL'];

export function FormRenderer({
    fields,
    submitLabel = 'Enviar',
    submitting = false,
    onSubmit,
}: {
    fields: FormField[];
    submitLabel?: string;
    submitting?: boolean;
    onSubmit: (data: Record<string, unknown>) => void;
}) {
    const [answers, setAnswers] = useState<Record<string, unknown>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const sortedFields = [...fields].sort((a, b) => a.order - b.order);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        const schema = buildAnswerSchema(sortedFields);
        const result = schema.safeParse(answers);
        if (!result.success) {
            const nextErrors: Record<string, string> = {};
            for (const issue of result.error.issues) {
                const key = issue.path[0];
                if (typeof key === 'string') nextErrors[key] = translateAnswerIssue(issue);
            }
            setErrors(nextErrors);
            return;
        }
        setErrors({});
        onSubmit(result.data);
    }

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            {sortedFields.map((field) => {
                if (field.type === 'SECTION') {
                    return (
                        <div key={field.id} className="flex flex-col gap-1 pt-2">
                            <Separator className="mb-4" />
                            <h3 className="text-lg font-semibold text-foreground">{field.label}</h3>
                            {typeof field.config.description === 'string' && field.config.description && (
                                <p className="text-sm text-muted-foreground">{field.config.description}</p>
                            )}
                        </div>
                    );
                }
                if (field.type === 'STATIC_TEXT') {
                    return (
                        <p key={field.id} className="text-sm text-foreground">
                            {field.config.content as string}
                        </p>
                    );
                }
                return (
                    <div key={field.id} className="grid gap-2">
                        <Label htmlFor={`field-${field.key}`}>
                            {field.label}
                            {field.required && <span className="text-destructive"> *</span>}
                        </Label>
                        {field.helpText && <p className="text-xs text-muted-foreground">{field.helpText}</p>}
                        <FieldValueInput
                            field={field}
                            value={answers[field.key]}
                            onChange={(value) => {
                                setAnswers((prev) => ({ ...prev, [field.key]: value }));
                                if (!LIVE_VALIDATED_TYPES.includes(field.type)) return;
                                const message = validateField(field, value);
                                setErrors((prev) => {
                                    if (prev[field.key] === message) return prev;
                                    const next = { ...prev };
                                    if (message) next[field.key] = message;
                                    else delete next[field.key];
                                    return next;
                                });
                            }}
                        />
                        {errors[field.key] && <p className="text-xs text-destructive">{errors[field.key]}</p>}
                    </div>
                );
            })}
            <div className="flex justify-end">
                <Button type="submit" disabled={submitting}>
                    {submitting ? 'Enviando…' : submitLabel}
                </Button>
            </div>
        </form>
    );
}
