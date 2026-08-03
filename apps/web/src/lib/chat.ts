import { ApiError } from './api-client';

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export type ChatStreamEvent =
    | { type: 'token'; content: string }
    | { type: 'tool-call'; name: string; args: Record<string, unknown> }
    | { type: 'done' };

// POSTs the conversation to the SSE chat endpoint and feeds each parsed frame
// to `onEvent` as it arrives. Uses raw fetch (the api-client wrapper parses
// the JSON ApiResponseDto envelope, which streaming routes don't use).
export async function streamChat(
    messages: ChatMessage[],
    onEvent: (event: ChatStreamEvent) => void,
    signal?: AbortSignal,
): Promise<void> {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/chat`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
        signal,
    });

    if (!response.ok || !response.body) {
        let message = 'Ocurrió un error al consultar la IA.';
        try {
            const body = await response.json();
            message = Array.isArray(body.error)
                ? body.error.join(', ')
                : (body.error ?? body.message ?? message);
        } catch {
            // Not a JSON error envelope.
        }
        throw new ApiError(message, response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
            const line = frame.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            try {
                onEvent(JSON.parse(payload) as ChatStreamEvent);
            } catch {
                // Ignore malformed frames.
            }
        }
    }
}
