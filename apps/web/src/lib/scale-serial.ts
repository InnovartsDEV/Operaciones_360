import type { ScaleReading, ScaleSerialSettings } from '@repo/shared';
import { parseAgentWeight, ScaleAgentError } from './scale-agent';

const TIMEOUT_MS = 8000;
const COMMAND_REPEAT_MS = 250;
const BINDING_STORAGE_KEY = 'bioger.scaleSerialBinding';
const FRAME_SEPARATOR = new RegExp(`[\r\n${String.fromCharCode(2, 3)}]+`);
const MANUAL_HINT = 'digita el peso manualmente.';

type SerialPortInfoLike = { usbVendorId?: number; usbProductId?: number };

type SerialPortLike = {
    readable: ReadableStream<Uint8Array> | null;
    writable: WritableStream<Uint8Array> | null;
    open(options: { baudRate: number; dataBits?: number; stopBits?: number; parity?: string }): Promise<void>;
    close(): Promise<void>;
    getInfo(): SerialPortInfoLike;
    forget?: () => Promise<void>;
};

type SerialLike = {
    getPorts(): Promise<SerialPortLike[]>;
    requestPort(options?: { filters?: SerialPortInfoLike[] }): Promise<SerialPortLike>;
};

export type SerialPortBinding = {
    code: string;
    usbVendorId: number | null;
    usbProductId: number | null;
};

export type SerialReadResult = {
    weight: number;
    frames: string[];
};

function log(...args: unknown[]) {
    console.log('[Báscula serie]', ...args);
}

function serialApi(): SerialLike | null {
    const nav = navigator as Navigator & { serial?: SerialLike };
    return nav.serial ?? null;
}

export function isWebSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && !!serialApi();
}

function requireSerial(): SerialLike {
    const serial = serialApi();
    if (!serial) {
        throw new ScaleAgentError(
            `Este navegador no permite leer el puerto serie. Usa Google Chrome o Microsoft Edge en el equipo de la báscula o ${MANUAL_HINT}`,
        );
    }
    return serial;
}

export function getSerialBinding(): SerialPortBinding | null {
    try {
        const raw = localStorage.getItem(BINDING_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<SerialPortBinding>;
        if (typeof parsed.code !== 'string' || !parsed.code.trim()) return null;
        return {
            code: parsed.code.trim(),
            usbVendorId: typeof parsed.usbVendorId === 'number' ? parsed.usbVendorId : null,
            usbProductId: typeof parsed.usbProductId === 'number' ? parsed.usbProductId : null,
        };
    } catch {
        return null;
    }
}

export function describeSerialBinding(binding: SerialPortBinding): string {
    if (binding.usbVendorId === null) return 'Puerto serie';
    const hex = (value: number | null) => (value ?? 0).toString(16).padStart(4, '0').toUpperCase();
    return `USB ${hex(binding.usbVendorId)}:${hex(binding.usbProductId)}`;
}

export async function pairSerialPort(code: string): Promise<SerialPortBinding> {
    const serial = requireSerial();
    const port = await serial.requestPort();
    const info = port.getInfo();
    const binding: SerialPortBinding = {
        code: code.trim(),
        usbVendorId: info.usbVendorId ?? null,
        usbProductId: info.usbProductId ?? null,
    };
    localStorage.setItem(BINDING_STORAGE_KEY, JSON.stringify(binding));
    log('Puerto vinculado', binding);
    return binding;
}

export async function unpairSerialPort(): Promise<void> {
    const binding = getSerialBinding();
    localStorage.removeItem(BINDING_STORAGE_KEY);
    if (!binding) return;
    const port = await findBoundPort(binding).catch(() => null);
    if (port?.forget) await port.forget().catch(() => undefined);
    log('Puerto desvinculado');
}

async function findBoundPort(binding: SerialPortBinding): Promise<SerialPortLike | null> {
    const ports = await requireSerial().getPorts();
    if (binding.usbVendorId !== null) {
        const match = ports.find((port) => {
            const info = port.getInfo();
            return info.usbVendorId === binding.usbVendorId && info.usbProductId === binding.usbProductId;
        });
        if (match) return match;
    }
    return ports[0] ?? null;
}

export function decodeSerialCommand(command: string): string {
    return command
        .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\r/g, '\r')
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t');
}

function frameIsUnstable(frame: string): boolean {
    return /(^|[^A-Z])US([^A-Z]|$)/.test(frame.toUpperCase());
}

export function parseSerialFrame(frame: string): { weight: number | null; unstable: boolean } {
    const upper = frame.toUpperCase();
    if (/(^|[^A-Z])(OL|OVER|ERR)/.test(upper)) return { weight: null, unstable: true };
    const compact = frame.replace(/([+-])\s+(?=\d)/g, '$1');
    const weight = parseAgentWeight(compact);
    return { weight, unstable: frameIsUnstable(frame) };
}

async function openPort(port: SerialPortLike, settings: ScaleSerialSettings) {
    try {
        await port.open({
            baudRate: settings.baudRate,
            dataBits: settings.dataBits,
            stopBits: settings.stopBits,
            parity: settings.parity,
        });
    } catch (error) {
        log('No se pudo abrir el puerto', error);
        const name = error instanceof DOMException ? error.name : '';
        if (name === 'InvalidStateError') {
            throw new ScaleAgentError('El puerto ya está abierto en otra pestaña de este navegador. Ciérrala e intenta de nuevo.');
        }
        throw new ScaleAgentError(
            `No se pudo abrir el puerto de la báscula. Puede estar ocupado por otro programa (agente) o desconectado. Ciérralos e intenta de nuevo o ${MANUAL_HINT}`,
        );
    }
}

async function writeCommand(port: SerialPortLike, command: string) {
    if (!port.writable) return;
    const writer = port.writable.getWriter();
    try {
        await writer.write(new TextEncoder().encode(command));
    } finally {
        writer.releaseLock();
    }
}

export async function readSerialWeight(
    settings: ScaleSerialSettings,
    onFrame?: (frame: string) => void,
): Promise<SerialReadResult> {
    const binding = getSerialBinding();
    if (!binding) {
        throw new ScaleAgentError(
            `Este equipo no tiene un puerto de báscula vinculado. Pide al administrador que lo vincule en Básculas → Conexión de báscula o ${MANUAL_HINT}`,
        );
    }
    const port = await findBoundPort(binding);
    if (!port) {
        throw new ScaleAgentError(
            `El puerto de la báscula vinculado a este equipo no está conectado. Revisa el cable o ${MANUAL_HINT}`,
        );
    }
    log('Abriendo puerto', { ...settings, puerto: describeSerialBinding(binding) });
    await openPort(port, settings);

    const command = settings.command ? decodeSerialCommand(settings.command) : null;
    const frames: string[] = [];
    const reader = port.readable?.getReader();
    if (!reader) {
        await port.close().catch(() => undefined);
        throw new ScaleAgentError(`El puerto de la báscula no permite lectura. ${MANUAL_HINT}`);
    }

    let timedOut = false;
    const timer = window.setTimeout(() => {
        timedOut = true;
        void reader.cancel().catch(() => undefined);
    }, TIMEOUT_MS);

    let lastWeight: number | null = null;
    let lastParsed: number | null = null;
    let sameCount = 0;
    let buffer = '';
    const decoder = new TextDecoder();

    try {
        if (command) {
            log('Enviando comando', JSON.stringify(command));
            await writeCommand(port, command);
        }
        while (!timedOut) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!value) continue;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split(FRAME_SEPARATOR);
            buffer = parts.pop() ?? '';
            for (const part of parts) {
                const frame = part.trim();
                if (!frame) continue;
                frames.push(frame);
                onFrame?.(frame);
                const parsed = parseSerialFrame(frame);
                log('Trama', JSON.stringify(frame), parsed);
                if (parsed.weight === null || parsed.unstable) {
                    sameCount = 0;
                    lastWeight = null;
                    continue;
                }
                lastParsed = parsed.weight;
                sameCount = parsed.weight === lastWeight ? sameCount + 1 : 1;
                lastWeight = parsed.weight;
                if (sameCount >= settings.stableReadings) {
                    log('Peso estable', parsed.weight);
                    return { weight: parsed.weight, frames };
                }
            }
            if (command && parts.length > 0) {
                await new Promise((resolve) => window.setTimeout(resolve, COMMAND_REPEAT_MS));
                if (!timedOut) await writeCommand(port, command);
            }
        }
    } catch (error) {
        if (error instanceof ScaleAgentError) throw error;
        log('Error de lectura', error);
        if (!timedOut) {
            throw new ScaleAgentError(`Se perdió la conexión con el puerto de la báscula. ${MANUAL_HINT}`);
        }
    } finally {
        window.clearTimeout(timer);
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
        await port.close().catch(() => undefined);
        log('Puerto cerrado', { tramas: frames.length });
    }

    if (frames.length === 0) {
        throw new ScaleAgentError(
            `La báscula no envió datos por el puerto. Revisa la velocidad (baudios), la paridad, el cable o el comando de lectura, o ${MANUAL_HINT}`,
        );
    }
    if (lastParsed === null) {
        throw new ScaleAgentError(
            `La báscula envió datos que no se pudieron interpretar: "${frames[frames.length - 1]}". Revisa la configuración del puerto o ${MANUAL_HINT}`,
        );
    }
    throw new ScaleAgentError(
        `El peso no se estabilizó (último: ${lastParsed} kg). Espera a que el vehículo quede quieto e intenta de nuevo o ${MANUAL_HINT}`,
    );
}

export async function readScaleFromSerial(expectedCode: string, settings: ScaleSerialSettings): Promise<ScaleReading> {
    const binding = getSerialBinding();
    if (binding && expectedCode && binding.code.toLowerCase() !== expectedCode.trim().toLowerCase()) {
        throw new ScaleAgentError(
            `La báscula conectada a este equipo (${binding.code}) no es la seleccionada (${expectedCode}).`,
        );
    }
    const { weight } = await readSerialWeight(settings);
    if (weight < 0) {
        throw new ScaleAgentError(`La báscula reportó un peso negativo. Verifica la báscula o ${MANUAL_HINT}`);
    }
    return { weight: Math.round(weight * 100) / 100, readAt: new Date().toISOString() };
}
