import { useEffect, useRef } from 'react';
import { readSseStream, type SseMessage } from '../lib/sse';

type SseHandlers = {
    onEvent: (message: SseMessage) => void;
    onOpen?: (reconnected: boolean) => void;
};

export function useSseStream(path: string | null, connectionKey: string | null | undefined, handlers: SseHandlers) {
    const handlersRef = useRef(handlers);
    useEffect(() => {
        handlersRef.current = handlers;
    });

    useEffect(() => {
        if (!path) return;
        let closed = false;
        let connectedBefore = false;
        let attempt = 0;
        let retryTimer: number | undefined;
        let active: AbortController | null = null;

        const connect = async () => {
            if (closed) return;
            const controller = new AbortController();
            active = controller;
            try {
                await readSseStream(path, {
                    signal: controller.signal,
                    onOpen: () => {
                        const reconnected = connectedBefore;
                        connectedBefore = true;
                        attempt = 0;
                        handlersRef.current.onOpen?.(reconnected);
                    },
                    onEvent: (message) => handlersRef.current.onEvent(message),
                });
            } catch {
                if (closed || controller.signal.aborted) return;
            }
            if (closed || controller.signal.aborted) return;
            const delay = Math.min(1000 * 2 ** Math.min(attempt, 4), 30_000);
            attempt += 1;
            retryTimer = window.setTimeout(() => {
                void connect();
            }, delay);
        };

        const reconnectNow = () => {
            if (closed) return;
            window.clearTimeout(retryTimer);
            attempt = 0;
            active?.abort();
            void connect();
        };

        window.addEventListener('online', reconnectNow);
        void connect();

        return () => {
            closed = true;
            window.clearTimeout(retryTimer);
            window.removeEventListener('online', reconnectNow);
            active?.abort();
        };
    }, [path, connectionKey]);
}
