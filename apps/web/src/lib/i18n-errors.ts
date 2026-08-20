

type ErrorContext = {
    code?: string | null;
    status?: number | null;
};

/** code de better-auth -> mensaje en español. */
const AUTH_ERROR_CODE_MAP: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: 'Correo/usuario o contraseña incorrectos.',
    INVALID_PASSWORD: 'La contraseña no es válida.',
    USER_ALREADY_EXISTS: 'Ya existe una cuenta con este correo.',
    USER_NOT_FOUND: 'No encontramos una cuenta con esos datos.',
    EMAIL_ALREADY_USED: 'Ya existe una cuenta con este correo.',
    EMAIL_NOT_VERIFIED: 'Debes verificar tu correo antes de continuar.',
    SESSION_EXPIRED: 'Tu sesión expiró. Inicia sesión de nuevo.',
    UNAUTHORIZED_SESSION_NOT_FOUND: 'Tu sesión no es válida. Inicia sesión de nuevo.',
    ID_FIELD_NOT_FOUND_IN_SESSION: 'Tu sesión no es válida. Inicia sesión de nuevo.',
    RATE_LIMITED: 'Demasiados intentos. Intenta de nuevo más tarde.',
    FAILED_TO_CREATE_USER: 'No se pudo crear la cuenta.',
    FAILED_TO_CREATE_SESSION: 'No se pudo iniciar sesión.',
    FAILED_TO_SEND_VERIFICATION_EMAIL: 'No se pudo enviar el correo de verificación.',
    FAILED_TO_SEND_RESET_PASSWORD: 'No se pudo enviar el correo de recuperación.',
    INVALID_VERIFICATION_TOKEN: 'El enlace o código de verificación no es válido.',
    VERIFICATION_TOKEN_EXPIRED: 'El enlace de verificación expiró.',
    INVALID_RESET_PASSWORD_TOKEN: 'El enlace de recuperación no es válido o expiró.',
    RESET_PASSWORD_TOKEN_EXPIRED: 'El enlace de recuperación expiró.',
    PASSWORD_TOO_SHORT: 'La contraseña es demasiado corta.',
    PASSWORD_TOO_LONG: 'La contraseña es demasiado larga.',
    USERNAME_TOO_SHORT: 'El nombre de usuario es demasiado corto.',
    USERNAME_TOO_LONG: 'El nombre de usuario es demasiado largo.',
    USERNAME_ALREADY_EXISTS: 'Ese nombre de usuario ya está en uso.',
    INVALID_TWO_FACTOR_AUTHENTICATION: 'El código de verificación no es válido.',
    TWO_FACTOR_AUTHENTICATION_NOT_ENABLED: 'No tienes la verificación en dos pasos activada.',
    USER_BANNED: 'Tu cuenta está suspendida. Contacta al administrador.',
    ADMIN_ONLY: 'Esta acción requiere permisos de superadministrador.',
    FORBIDDEN: 'No tienes permiso para realizar esta acción.',
    UNAUTHORIZED: 'No tienes permiso para realizar esta acción.',
    NOT_ALLOWED: 'No tienes permiso para realizar esta acción.',
    FAILED_TO_CREATE_ORGANIZATION: 'No se pudo crear la organización.',
    MEMBER_NOT_FOUND: 'Ese miembro no existe en la organización.',
    USER_IS_NOT_A_MEMBER: 'Ese usuario no es miembro de la organización.',
    ACCOUNT_NOT_LINKED: 'La cuenta no está vinculada a un proveedor.',
    CANNOT_DELETE_LAST_ACCOUNT: 'No puedes eliminar la última cuenta vinculada.',
    EMAIL_CAN_NOT_BE_UPDATED: 'El correo no se puede actualizar.',
    COULDNT_UPDATE_USER: 'No se pudo actualizar el usuario.',
};

type PatternRule = { test: RegExp; es: string };


const MESSAGE_PATTERNS: PatternRule[] = [
    { test: /validation failed/i, es: 'Los datos enviados no son válidos. Revisa los campos del formulario.' },
    { test: /invalid (email|username) or password/i, es: 'Correo/usuario o contraseña incorrectos.' },
    { test: /user already exists|already (has |have )?an? account/i, es: 'Ya existe una cuenta con este correo.' },
    { test: /user not found/i, es: 'No encontramos una cuenta con esos datos.' },
    {
        test: /email not (verified|confirmed)|verify your email|email is not verified/i,
        es: 'Debes verificar tu correo antes de continuar.',
    },
    { test: /session (expired|not found)|session_token/i, es: 'Tu sesión expiró. Inicia sesión de nuevo.' },
    { test: /too many requests|rate.?limit/i, es: 'Demasiados intentos. Intenta de nuevo más tarde.' },
    { test: /invalid (verification )?token/i, es: 'El enlace o código ya no es válido.' },
    { test: /(verification|reset password) token (expired|is invalid)/i, es: 'El enlace expiró o no es válido.' },
    { test: /password (is )?too short/i, es: 'La contraseña es demasiado corta.' },
    { test: /password (is )?too long/i, es: 'La contraseña es demasiado larga.' },
    { test: /invalid two.?factor/i, es: 'El código de verificación no es válido.' },
    { test: /(user )?banned/i, es: 'Tu cuenta está suspendida. Contacta al administrador.' },
    { test: /username (is )?already (taken|used|exists)/i, es: 'Ese nombre de usuario ya está en uso.' },
    { test: /username (is )?too short/i, es: 'El nombre de usuario es demasiado corto.' },
    { test: /username (is )?too long/i, es: 'El nombre de usuario es demasiado largo.' },
    { test: /forbidden|not allowed|permission denied|not authorized/i, es: 'No tienes permiso para realizar esta acción.' },
    { test: /unauthorized/i, es: 'No tienes permiso para realizar esta acción.' },
    // Validaciones de tipo (zod / class-validator), normalmente llegan como
    // "ruta: mensaje" — sólo se traduce el segmento del mensaje.
    { test: /must be (a |an )?valid email|invalid email/i, es: 'debe ser un correo válido' },
    { test: /must be (a |an )?string/i, es: 'debe ser texto' },
    { test: /must be (a |an )?number/i, es: 'debe ser un número' },
    { test: /must be (a |an )?boolean/i, es: 'debe ser verdadero o falso' },
    { test: /must be (a |an )?date/i, es: 'debe ser una fecha' },
    { test: /must be (a |an )?uuid/i, es: 'debe ser un identificador válido' },
    { test: /expected (string|number|date|boolean)/i, es: 'el tipo de dato no es válido' },
    { test: /(is )?required|should not be (empty|null|undefined)|cannot be (empty|null|undefined)/i, es: 'es obligatorio' },
    { test: /(must|should) not be empty|cannot be empty|empty string/i, es: 'no puede estar vacío' },
    { test: /too (short|small)/i, es: 'es demasiado corto' },
    { test: /too (long|large|big)/i, es: 'es demasiado largo' },
    { test: /at least \d+/i, es: 'es demasiado corto' },
    { test: /at most \d+/i, es: 'es demasiado largo' },
    { test: /invalid (input|value|format)/i, es: 'el valor no es válido' },
];


export function translateApiMessage(
    raw: string | undefined | null,
    ctx: ErrorContext = {},
): string {
    if (ctx.code) {
        const mapped = AUTH_ERROR_CODE_MAP[ctx.code];
        if (mapped) return mapped;
    }
    const s = (raw ?? '').trim();
    if (!s) return 'Ocurrió un error inesperado.';
    for (const rule of MESSAGE_PATTERNS) {
        if (rule.test.test(s)) return rule.es;
    }
    return s;
}

type AuthErrorLike = {
    message?: string;
    code?: string;
    status?: number;
} | null;

/**
 * Traduce el objeto `error` que devuelven los métodos de `authClient`
 * (`signIn.email`, `signUp`, etc.). Devuelve null si no hay error.
 */
export function translateAuthError(error: AuthErrorLike): string | null {
    if (!error) return null;
    return translateApiMessage(error.message, { code: error.code, status: error.status });
}

/**
 * Traduce un mensaje compuesto por varios issues (p. ej.
 * "correo: Invalid email, nombre: too short"). Conserva el prefijo de ruta y
 * traduce cada segmento tras ":". Pensado para el `body.error` del ZodValidationPipe.
 */
export function translateIssueList(issues: string[]): string {
    return issues
        .map((issue) => {
            const idx = issue.indexOf(':');
            if (idx === -1) return translateApiMessage(issue);
            const path = issue.slice(0, idx + 1);
            const msg = issue.slice(idx + 1);
            return `${path} ${translateApiMessage(msg)}`.trim();
        })
        .join(', ');
}
