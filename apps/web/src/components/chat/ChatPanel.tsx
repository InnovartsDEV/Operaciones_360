import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Loader2, Send, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';
import { streamChat, type ChatMessage, type ChatStreamEvent } from '@/lib/chat';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MarkdownMessage } from '@/components/chat/MarkdownMessage';

const TOOL_LABELS: Record<string, string> = {
    listar_miembros: 'Consultando miembros…',
    detalle_miembro: 'Consultando miembro…',
    listar_areas: 'Consultando áreas…',
    detalle_area: 'Consultando área…',
    listar_roles: 'Consultando roles…',
    detalle_rol: 'Consultando rol…',
    listar_permisos: 'Consultando permisos…',
    listar_parametros: 'Consultando parámetros…',
    listar_tipos_parametro: 'Consultando tipos de parámetro…',
    consultar_auditoria: 'Consultando auditoría…',
};

const SUGGESTIONS = [
    '¿Cuántos miembros tiene la organización?',
    '¿Qué áreas existen?',
    '¿Qué roles hay y qué permisos tiene cada uno?',
];

export default function ChatPanel({ onClose }: { onClose: () => void }) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [streamingText, setStreamingText] = useState('');
    const [isStreaming, setIsStreaming] = useState(false);
    const [toolLabel, setToolLabel] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const messagesRef = useRef(messages);
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    useEffect(() => {
        const scroll = scrollRef.current;
        if (scroll) scroll.scrollTop = scroll.scrollHeight;
    }, [messages, streamingText, toolLabel]);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    async function handleSend(raw?: string) {
        const text = (raw ?? input).trim();
        if (!text || isStreaming) return;

        const next = [...messagesRef.current, { role: 'user' as const, content: text }];
        setMessages(next);
        setInput('');
        setStreamingText('');
        setIsStreaming(true);
        setToolLabel(null);

        const controller = new AbortController();
        abortRef.current = controller;

        let assistantText = '';
        try {
            await streamChat(
                next,
                (event: ChatStreamEvent) => {
                    if (event.type === 'token') {
                        assistantText += event.content;
                        setStreamingText(assistantText);
                    } else if (event.type === 'tool-call') {
                        setToolLabel(TOOL_LABELS[event.name] ?? 'Consultando datos…');
                    } else if (event.type === 'done') {
                        setToolLabel(null);
                    }
                },
                controller.signal,
            );
            if (assistantText) {
                setMessages([...next, { role: 'assistant' as const, content: assistantText }]);
            }
        } catch (error) {
            const message = (error as { message?: string }).message ?? 'No se pudo obtener respuesta de la IA.';
            toast.error(message);
        } finally {
            setIsStreaming(false);
            setStreamingText('');
            setToolLabel(null);
        }
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed bottom-24 right-4 z-40 flex h-[560px] w-[380px] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-xl border border-border bg-card"
        >
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                    <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-semibold text-foreground">Asistente IA</span>
                        <span className="truncate text-xs text-muted-foreground">
                            Consulta los datos de tu organización
                        </span>
                    </div>
                </div>
                <Button variant="ghost" size="icon" className="size-8" onClick={onClose}>
                    <X className="size-4" aria-hidden="true" />
                    <span className="sr-only">Cerrar</span>
                </Button>
            </header>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {messages.length === 0 && !isStreaming && (
                    <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                            Pregúntame sobre tus miembros, áreas, roles, permisos o parámetros.
                        </p>
                        {SUGGESTIONS.map((suggestion) => (
                            <Button
                                key={suggestion}
                                variant="outline"
                                size="sm"
                                className="block w-full justify-start text-left"
                                onClick={() => handleSend(suggestion)}
                            >
                                {suggestion}
                            </Button>
                        ))}
                    </div>
                )}

                {messages.map((message, index) =>
                    message.role === 'user' ? (
                        <div key={index} className="flex justify-end">
                            <div className="max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
                                {message.content}
                            </div>
                        </div>
                    ) : (
                        <div key={index} className="flex justify-start">
                            <div className="max-w-[90%] rounded-lg bg-muted px-3 py-2 text-foreground">
                                <MarkdownMessage content={message.content} />
                            </div>
                        </div>
                    ),
                )}

                {isStreaming && toolLabel && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        {toolLabel}
                    </div>
                )}

                {isStreaming && streamingText && (
                    <div className="flex justify-start">
                        <div className="max-w-[90%] rounded-lg bg-muted px-3 py-2 text-foreground">
                            <MarkdownMessage content={streamingText} />
                        </div>
                    </div>
                )}
            </div>

            <footer className="border-t border-border p-3">
                <div className="flex items-end gap-2">
                    <Textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void handleSend();
                            }
                        }}
                        placeholder="Escribe tu pregunta…"
                        className="min-h-9 max-h-32 flex-1 resize-none"
                        rows={1}
                    />
                    <Button
                        size="icon"
                        className="size-9 shrink-0"
                        onClick={() => void handleSend()}
                        disabled={!input.trim() || isStreaming}
                        aria-label="Enviar"
                    >
                        <Send className="size-4" aria-hidden="true" />
                    </Button>
                </div>
            </footer>
        </motion.div>
    );
}
