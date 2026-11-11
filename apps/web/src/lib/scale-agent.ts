import type { ScaleAgentSettings, ScaleReading } from '@repo/shared';

const TIMEOUT_MS = 8000;
const MANUAL_HINT = 'Digita el peso manualmente.';
const WEIGHT_KEY = /pes|weight|valor|value|lectura/i;
const CODE_KEY = /cod|bascula|scale/i;

export class ScaleAgentError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ScaleAgentError';
    }
}

type AgentPayload = {
    weight: number | null;
    code: string | null;
    error: string | null;
};

export function parseAgentWeight(raw: unknown): number | null {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    if (typeof raw !== 'string') return null;
    const match = raw.match(/-?\d[\d.,]*/);
    if (!match) return null;
    let text = match[0].replace(/[.,]+$/, '');
    const lastDot = text.lastIndexOf('.');
    const lastComma = text.lastIndexOf(',');
    if (lastDot >= 0 && lastComma >= 0) {
        const decimal = lastDot > lastComma ? '.' : ',';
        const thousands = decimal === '.' ? ',' : '.';
        text = text.split(thousands).join('').replace(decimal, '.');
    } else if (lastComma >= 0) {
        text = text.replace(',', '.');
    }
    const value = Number(text);
    return Number.isFinite(value) ? value : null;
}

function findValue(source: Record<string, unknown>, pattern: RegExp, exclude?: RegExp): unknown {
    for (const [key, value] of Object.entries(source)) {
        if (value === null || typeof value === 'object') continue;
        if (pattern.test(key) && !(exclude && exclude.test(key))) return value;
    }
    for (const value of Object.values(source)) {
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            const nested = findValue(value as Record<string, unknown>, pattern, exclude);
            if (nested !== undefined) return nested;
        }
    }
    return undefined;
}

export function parseAgentMessage(data: string): AgentPayload {
    let parsed: unknown;
    try {
        parsed = JSON.parse(data);
    } catch {
        return { weight: parseAgentWeight(data), code: null, error: null };
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { weight: parseAgentWeight(typeof parsed === 'number' ? parsed : String(parsed)), code: null, error: null };
    }
    const record = parsed as Record<string, unknown>;
    const rawCode = findValue(record, CODE_KEY, WEIGHT_KEY);
    const rawError = findValue(record, /error/i);
    return {
        weight: parseAgentWeight(findValue(record, WEIGHT_KEY)),
        code: rawCode === undefined ? null : String(rawCode).trim(),
        error: typeof rawError === 'string' && rawError.trim() ? rawError.trim() : null,
    };
}

function closeQuietly(socket: WebSocket) {
    try {
        socket.close();
    } catch {
        return;
    }
}

function sameCode(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function readScaleFromAgent(expectedCode: string, settings: ScaleAgentSettings): Promise<ScaleReading> {
    const url = settings.url?.trim();
    if (!url) {
        return Promise.reject(
            new ScaleAgentError(
                `La lectura automática de la báscula no está configurada. Pide al administrador que configure la conexión del agente o ${MANUAL_HINT.toLowerCase()}`,
            ),
        );
    }
    const request = settings.request;

    return new Promise<ScaleReading>((resolve, reject) => {
        let socket: WebSocket;
        try {
            socket = new WebSocket(url);
        } catch {
            reject(new ScaleAgentError(`La dirección del agente de báscula no es válida. ${MANUAL_HINT}`));
            return;
        }
        const agent = socket;
        let settled = false;

        const finish = (action: () => void) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            closeQuietly(agent);
            action();
        };
        const fail = (message: string) => finish(() => reject(new ScaleAgentError(message)));

        const timer = window.setTimeout(
            () => fail(`La báscula no respondió a tiempo. Intenta de nuevo o ${MANUAL_HINT.toLowerCase()}`),
            TIMEOUT_MS,
        );

        agent.onopen = () => {
            if (request) agent.send(request);
        };
        agent.onmessage = (event) => {
            if (typeof event.data !== 'string') return;
            const payload = parseAgentMessage(event.data);
            if (payload.weight === null) {
                if (payload.error) fail(`El agente de báscula reportó un error: ${payload.error}`);
                return;
            }
            if (payload.code && !sameCode(payload.code, expectedCode)) {
                fail(
                    `La báscula conectada a este equipo (${payload.code}) no es la seleccionada (${expectedCode}).`,
                );
                return;
            }
            if (payload.weight < 0) {
                fail(`La báscula reportó un peso negativo. Verifica la báscula o ${MANUAL_HINT.toLowerCase()}`);
                return;
            }
            const weight = Math.round(payload.weight * 100) / 100;
            finish(() => resolve({ weight, readAt: new Date().toISOString() }));
        };
        agent.onerror = () =>
            fail(
                `No se pudo conectar con el agente de báscula en este equipo. Verifica que esté abierto o ${MANUAL_HINT.toLowerCase()}`,
            );
        agent.onclose = () => fail(`El agente de báscula cerró la conexión sin enviar el peso. ${MANUAL_HINT}`);
    });
}
