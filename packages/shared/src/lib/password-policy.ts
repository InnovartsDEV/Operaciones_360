export type PasswordRule = {
    id: 'length' | 'uppercase' | 'lowercase' | 'number';
    label: string;
    test: (password: string) => boolean;
};

export function passwordRules(minLength: number): PasswordRule[] {
    return [
        {
            id: 'length',
            label: `Mínimo ${minLength} caracteres`,
            test: (password) => password.length >= minLength,
        },
        {
            id: 'uppercase',
            label: 'Al menos una letra mayúscula',
            test: (password) => /\p{Lu}/u.test(password),
        },
        {
            id: 'lowercase',
            label: 'Al menos una letra minúscula',
            test: (password) => /\p{Ll}/u.test(password),
        },
        {
            id: 'number',
            label: 'Al menos un número',
            test: (password) => /\d/.test(password),
        },
    ];
}

export function isPasswordValid(password: string, minLength: number): boolean {
    return passwordRules(minLength).every((rule) => rule.test(password));
}

export function passwordPolicyError(password: string, minLength: number): string | null {
    const missing = passwordRules(minLength).filter((rule) => !rule.test(password));
    if (missing.length === 0) return null;
    return `La contraseña no cumple: ${missing.map((rule) => rule.label.toLowerCase()).join(', ')}.`;
}
