import { z } from 'zod';
import { NON_ANSWERABLE_FIELD_TYPES, type FormFieldType } from '../schemas/form-field';
import type { FormField } from '../entities/form';

function baseTypeSchema(type: FormFieldType): z.ZodTypeAny {
    switch (type) {
        case 'SHORT_TEXT':
        case 'LONG_TEXT':
            return z.string();
        case 'EMAIL':
            return z.string().email();
        case 'NUMBER':
            return z.coerce.number();
        case 'SELECT':
        case 'RADIO':
            return z.string();
        case 'MULTI_SELECT':
            return z.array(z.string());
        case 'DATE':
            return z.string();
        case 'FILE':
            return z.string();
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
export function buildAnswerSchema(fields: Pick<FormField, 'key' | 'type' | 'required'>[]) {
    const shape: Record<string, z.ZodTypeAny> = {};

    for (const field of fields) {
        if ((NON_ANSWERABLE_FIELD_TYPES as readonly string[]).includes(field.type)) continue;

        let schema = baseTypeSchema(field.type);
        if (!field.required) schema = schema.optional().nullable();
        shape[field.key] = schema;
    }

    return z.object(shape);
}
