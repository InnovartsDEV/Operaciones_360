export type SseMessage = {
    event: string;
    data: unknown;
};

export async function readSseStream(
    path: string,
    options: {
        signal?: AbortSignal;
        onOpen?: () => void;
        onEvent: (message: SseMessage) => void;
    },
): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'text/event-stream' },
        signal: options.signal,
    });

    if (!response.ok || !response.body) {
        throw new Error(`No se pudo abrir la conexión en tiempo real (${response.status}).`);
    }

    options.onOpen?.();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
            let boundary = buffer.indexOf('\n\n');
            while (boundary !== -1) {
                const frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                dispatchFrame(frame, options.onEvent);
                boundary = buffer.indexOf('\n\n');
            }
        }
    } finally {
        reader.releaseLock();
    }
}

function dispatchFrame(frame: string, onEvent: (message: SseMessage) => void) {
    let event = 'message';
    const dataLines: string[] = [];
    for (const line of frame.split('\n')) {
        if (!line || line.startsWith(':')) continue;
        const colon = line.indexOf(':');
        const field = colon === -1 ? line : line.slice(0, colon);
        let value = colon === -1 ? '' : line.slice(colon + 1);
        if (value.startsWith(' ')) value = value.slice(1);
        if (field === 'event') event = value;
        else if (field === 'data') dataLines.push(value);
    }
    if (event === 'ping' || dataLines.length === 0) return;
    const raw = dataLines.join('\n');
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        data = raw;
    }
    onEvent({ event, data });
}
