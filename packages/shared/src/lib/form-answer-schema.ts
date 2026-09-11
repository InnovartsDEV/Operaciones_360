import { z } from 'zod';
import { NON_ANSWERABLE_FIELD_TYPES, type FormFieldType } from '../schemas/form-field';
import type { FormField } from '../entities/form';
import {
    LONG_TEXT_MAX_LENGTH,
    SHORT_TEXT_MAX_LENGTH,
    maxLengthMessage,
    safeText,
} from './safe-text';

const EMAIL_MAX_LENGTH = 254;
const CHOICE_MAX_LENGTH = 255;

function configuredMaxLength(config: Record<string, unknown> | undefined, fallback: number): number {
    const value = config?.maxLength;
    return typeof value === 'number' && Number.isInteger(value) && value > 0
        ? Math.min(value, fallback)
        : fallback;
}

function baseTypeSchema(
    type: FormFieldType,
    config: Record<string, unknown> | undefined,
): z.ZodTypeAny {
    switch (type) {
        case 'SHORT_TEXT':
            return safeText(configuredMaxLength(config, SHORT_TEXT_MAX_LENGTH));
        case 'LONG_TEXT':
            return safeText(configuredMaxLength(config, LONG_TEXT_MAX_LENGTH));
        case 'EMAIL':
            return z.string().trim().max(EMAIL_MAX_LENGTH, maxLengthMessage(EMAIL_MAX_LENGTH)).email();
        case 'NUMBER':
            return z.coerce.number();
        case 'SELECT':
        case 'RADIO':
            return z.string().max(CHOICE_MAX_LENGTH, maxLengthMessage(CHOICE_MAX_LENGTH));
        case 'MULTI_SELECT':
            return z.array(z.string().max(CHOICE_MAX_LENGTH, maxLengthMessage(CHOICE_MAX_LENGTH)));
        case 'DATE':
            return z.string().max(CHOICE_MAX_LENGTH, maxLengthMessage(CHOICE_MAX_LENGTH));
        case 'FILE':
            return z.string().max(CHOICE_MAX_LENGTH, maxLengthMessage(CHOICE_MAX_LENGTH));
        case 'SECTION':
        case 'STATIC_TEXT':
            throw new Error(`${type} fields do not collect an answer`);
    }
}

/**
 * Builds a Zod object schema for a form's answers from its live field
 * definitions. Used both by the API (validating a submission) and by the
 * web builder (react-hook-form resolver) so client/server never drift.
 */
export function buildAnswerSchema(
    fields: Pick<FormField, 'key' | 'type' | 'required' | 'config'>[],
) {
    const shape: Record<string, z.ZodTypeAny> = {};

    for (const field of fields) {
        if ((NON_ANSWERABLE_FIELD_TYPES as readonly string[]).includes(field.type)) continue;

        let schema = baseTypeSchema(field.type, field.config);
        if (!field.required) schema = schema.optional().nullable();
        shape[field.key] = schema;
    }

    return z.object(shape);
}

export function buildFieldAnswerSchema(
    field: Pick<FormField, 'type' | 'required' | 'config'>,
): z.ZodTypeAny {
    const schema = baseTypeSchema(field.type, field.config);
    return field.required ? schema : schema.optional().nullable();
}
