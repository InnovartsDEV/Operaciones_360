import { z } from 'zod';

export const SHORT_TEXT_MAX_LENGTH = 255;
export const LONG_TEXT_MAX_LENGTH = 2000;

const UNSAFE_CHARS = '<>\\"\'`${}';

export const UNSAFE_TEXT_PATTERN = /[<>\\"'`${}\u0000-\u001F\u007F]/;

const UNSAFE_TEXT_PATTERN_GLOBAL = new RegExp(UNSAFE_TEXT_PATTERN.source, 'g');

export const SAFE_TEXT_MESSAGE = `No se permiten los caracteres ${UNSAFE_CHARS.split('').join(' ')}`;

export function hasUnsafeChars(value: string): boolean {
    return UNSAFE_TEXT_PATTERN.test(value);
}

export function stripUnsafeChars(value: string): string {
    return value.replace(UNSAFE_TEXT_PATTERN_GLOBAL, '').trim();
}

export function maxLengthMessage(max: number): string {
    return `Máximo ${max} caracteres`;
}

export function safeText(max: number, min = 0) {
    const base = z.string().trim().max(max, maxLengthMessage(max));
    const bounded = min > 0 ? base.min(min, 'Este campo es obligatorio') : base;
    return bounded.refine((value) => !hasUnsafeChars(value), SAFE_TEXT_MESSAGE);
}
