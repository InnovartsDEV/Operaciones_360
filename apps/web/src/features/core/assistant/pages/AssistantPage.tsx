import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Loader2, Plus, Send, Sparkles, Square } from 'lucide-react';
import { toast } from 'sonner';
import { streamChat, type ChatMessage, type ChatStreamEvent } from '../lib/chat';
import { AppLayout } from '../../../../components/AppLayout';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { Button } from '../../../../components/ui/button';
import { Textarea } from '../../../../components/ui/textarea';
import { useBusinessTerms, type BusinessTerms } from '../../../../lib/business-terms';

function toolLabels(terms: BusinessTerms): Record<string, string> {
    return {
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

        listar_zonas: 'Consultando zonas…',
        detalle_zona: 'Consultando zona…',
        crear_zona: 'Creando zona…',
        actualizar_zona: 'Actualizando zona…',
        eliminar_zona: 'Eliminando zona…',
        cambiar_estado_zona: 'Cambiando estado de la zona…',

        listar_basculas: 'Consultando básculas…',
        detalle_bascula: 'Consultando báscula…',
        crear_bascula: 'Creando báscula…',
        actualizar_bascula: 'Actualizando báscula…',
        eliminar_bascula: 'Eliminando báscula…',
        cambiar_estado_bascula: 'Cambiando estado de la báscula…',

        listar_parques_disposicion: 'Consultando parques de disposición…',
        detalle_parque_disposicion: 'Consultando parque de disposición…',
        listar_tipos_residuo_parque: `Consultando ${terms.itemTypes} del parque…`,
        crear_parque_disposicion: 'Creando parque de disposición…',
        actualizar_parque_disposicion: 'Actualizando parque de disposición…',
        eliminar_parque_disposicion: 'Eliminando parque de disposición…',
        cambiar_estado_parque_disposicion: 'Cambiando estado del parque…',
        asignar_tipo_residuo_parque: `Asignando ${terms.itemType} al parque…`,
        desasignar_tipo_residuo_parque: `Quitando ${terms.itemType} del parque…`,

        listar_vehiculos: 'Consultando vehículos…',
        detalle_vehiculo: 'Consultando vehículo…',
        crear_vehiculo: 'Creando vehículo…',
        actualizar_vehiculo: 'Actualizando vehículo…',
        eliminar_vehiculo: 'Eliminando vehículo…',
        cambiar_estado_vehiculo: 'Cambiando estado del vehículo…',

        listar_rutas_fijas: 'Consultando rutas fijas…',
        detalle_ruta_fija: 'Consultando ruta fija…',
        crear_ruta_fija: 'Creando ruta fija…',
        actualizar_ruta_fija: 'Actualizando ruta fija…',
        eliminar_ruta_fija: 'Eliminando ruta fija…',
        cambiar_estado_ruta_fija: 'Cambiando estado de la ruta…',
        excluir_servicio_ruta: 'Excluyendo servicio de la ruta…',

        listar_clientes: 'Consultando clientes…',
        detalle_cliente: 'Consultando cliente…',
        crear_cliente: 'Creando cliente…',
        actualizar_cliente: 'Actualizando cliente…',
        eliminar_cliente: 'Eliminando cliente…',
        cambiar_estado_cliente: 'Cambiando estado del cliente…',

        listar_tarifas_residuo: `Consultando tarifas de ${terms.item}…`,
        detalle_tarifa_residuo: `Consultando tarifa de ${terms.item}…`,
        listar_tarifas_residuo_cliente: `Consultando tarifas de ${terms.item} del cliente…`,
        crear_tarifa_residuo: `Creando tarifa de ${terms.item}…`,
        actualizar_tarifa_residuo: `Actualizando tarifa de ${terms.item}…`,
        eliminar_tarifa_residuo: `Eliminando tarifa de ${terms.item}…`,
        cambiar_estado_tarifa_residuo: `Cambiando estado de la tarifa de ${terms.item}…`,
        asignar_tarifa_residuo_cliente: `Asignando tarifa de ${terms.item} al cliente…`,
        desasignar_tarifa_residuo_cliente: `Quitando tarifa de ${terms.item} del cliente…`,
        listar_tarifas_vehiculo: 'Consultando tarifas de vehículo…',
        detalle_tarifa_vehiculo: 'Consultando tarifa de vehículo…',
        listar_tarifas_vehiculo_cliente: 'Consultando tarifas de vehículo del cliente…',
        crear_tarifa_vehiculo: 'Creando tarifa de vehículo…',
        actualizar_tarifa_vehiculo: 'Actualizando tarifa de vehículo…',
        eliminar_tarifa_vehiculo: 'Eliminando tarifa de vehículo…',
        cambiar_estado_tarifa_vehiculo: 'Cambiando estado de la tarifa de vehículo…',
        asignar_tarifa_vehiculo_cliente: 'Asignando tarifa de vehículo al cliente…',
        desasignar_tarifa_vehiculo_cliente: 'Quitando tarifa de vehículo del cliente…',

        listar_tratamientos: 'Consultando tratamientos…',
        detalle_tratamiento: 'Consultando tratamiento…',
        crear_tratamiento: 'Creando tratamiento…',
        actualizar_tratamiento: 'Actualizando tratamiento…',
        eliminar_tratamiento: 'Eliminando tratamiento…',
        cambiar_estado_tratamiento: 'Cambiando estado del tratamiento…',
        asignar_tipo_residuo_tratamiento: `Asignando ${terms.itemType} al tratamiento…`,
        desasignar_tipo_residuo_tratamiento: `Quitando ${terms.itemType} del tratamiento…`,

        listar_solicitudes: 'Consultando solicitudes…',
        detalle_solicitud: 'Consultando solicitud…',
        listar_catalogos_solicitud: 'Consultando catálogos de solicitudes…',
        buscar_tipos_residuo: `Buscando ${terms.itemTypes}…`,
        crear_solicitud: 'Creando solicitud…',
        cambiar_estado_solicitud: 'Cambiando estado de la solicitud…',
        revalidar_cliente_solicitud: 'Revalidando cliente en Siesa…',
        decidir_cartera_solicitud: 'Registrando decisión de cartera…',
        exportar_solicitudes: 'Generando exportación de solicitudes…',
        eliminar_solicitud: 'Eliminando solicitud…',
    };
}

function suggestions(terms: BusinessTerms) {
    return [
        '¿Cuántas solicitudes están bloqueadas por cartera?',
        '¿Qué vehículos activos no tienen ruta fija asignada?',
        terms.wasteEnabled ? '¿Qué tarifas hay vigentes y a qué tratamiento aplican?' : '¿Qué tarifas hay vigentes?',
        '¿Qué roles hay y qué permisos tiene cada uno?',
    ];
}

export function AssistantPage() {
    const terms = useBusinessTerms();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [streamingText, setStreamingText] = useState('');
    const [isStreaming, setIsStreaming] = useState(false);
    const [toolLabel, setToolLabel] = useState<string | null>(null);
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const messagesRef = useRef(messages);
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    useEffect(() => {
        const scroll = scrollRef.current;
        if (scroll) scroll.scrollTop = scroll.scrollHeight;
    }, [messages, streamingText, toolLabel]);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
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
                        setToolLabel(toolLabels(terms)[event.name] ?? 'Consultando datos…');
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
            if ((error as { name?: string }).name === 'AbortError') {
                if (assistantText) {
                    setMessages([...next, { role: 'assistant' as const, content: `${assistantText} [detenido]` }]);
                }
            } else {
                const message = (error as { message?: string }).message ?? 'No se pudo obtener respuesta de la IA.';
                toast.error(message);
            }
        } finally {
            setIsStreaming(false);
            setStreamingText('');
            setToolLabel(null);
        }
    }

    function handleStop() {
        abortRef.current?.abort();
    }

    function handleReset() {
        abortRef.current?.abort();
        setMessages([]);
        setInput('');
        setStreamingText('');
        setIsStreaming(false);
        setToolLabel(null);
    }

    function handleCopy(index: number, content: string) {
        void navigator.clipboard.writeText(content);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        setCopiedIndex(index);
        copyTimerRef.current = setTimeout(() => setCopiedIndex(null), 1400);
    }

    const showEmptyState = messages.length === 0 && !isStreaming;
    const showThinking = isStreaming && !toolLabel && !streamingText;

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Asistente IA' }]}>
            <div className="flex flex-1 flex-col min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
                        <Sparkles className="size-5 text-primary" aria-hidden="true" />
                        Asistente IA
                    </h1>
                    <Button variant="outline" onClick={handleReset} disabled={messages.length === 0 && !isStreaming}>
                        <Plus />
                        Nueva conversación
                    </Button>
                </div>

                <div ref={scrollRef} className="mt-4 flex-1 min-h-0 overflow-y-auto">
                    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-4">
                        {showEmptyState && (
                            <div className="mx-auto mt-12 flex max-w-md flex-col items-center gap-2 text-center">
                                <Sparkles className="size-8 text-primary" aria-hidden="true" />
                                <p className="text-base font-semibold text-foreground">Pregunta lo que necesites</p>
                                <p className="text-sm text-muted-foreground">
                                    Consulta y gestiona miembros, áreas, zonas, parques, básculas, vehículos, rutas,
                                    clientes, tarifas{terms.wasteEnabled ? ', tratamientos y solicitudes de residuos' : ' y solicitudes'}.
                                </p>
                                <div className="mt-2 flex w-full flex-col gap-2">
                                    {suggestions(terms).map((suggestion) => (
                                        <Button
                                            key={suggestion}
                                            variant="outline"
                                            className="justify-start text-left"
                                            onClick={() => handleSend(suggestion)}
                                        >
                                            {suggestion}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {messages.map((message, index) =>
                            message.role === 'user' ? (
                                <div key={index} className="flex justify-end">
                                    <div className="max-w-[78%] rounded-xl bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">
                                        {message.content}
                                    </div>
                                </div>
                            ) : (
                                <div key={index} className="group relative flex justify-start">
                                    <div className="max-w-[88%] rounded-xl bg-muted px-3.5 py-2.5 text-foreground">
                                        <MarkdownMessage content={message.content} />
                                    </div>
                                    <button
                                        type="button"
                                        className="absolute -bottom-2 right-2 flex size-6 items-center justify-center rounded-md border border-border bg-card text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                                        onClick={() => handleCopy(index, message.content)}
                                        title="Copiar respuesta"
                                    >
                                        {copiedIndex === index ? (
                                            <Check className="size-3.5 text-primary" aria-hidden="true" />
                                        ) : (
                                            <Copy className="size-3.5" aria-hidden="true" />
                                        )}
                                        <span className="sr-only">Copiar respuesta</span>
                                    </button>
                                </div>
                            ),
                        )}

                        {showThinking && (
                            <div className="flex justify-start">
                                <div className="inline-flex items-center gap-1 rounded-xl bg-muted px-3.5 py-3">
                                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                                    <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
                                </div>
                            </div>
                        )}

                        {isStreaming && toolLabel && (
                            <div className="flex items-center gap-2 pl-1 text-xs text-muted-foreground">
                                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                {toolLabel}
                            </div>
                        )}

                        {isStreaming && streamingText && (
                            <div className="flex justify-start">
                                <div className="max-w-[88%] rounded-xl bg-muted px-3.5 py-2.5 text-foreground">
                                    <MarkdownMessage content={streamingText} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="border-t border-border pt-3">
                    <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-xl border border-border bg-card p-2 pl-3.5">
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
                            className="min-h-9 max-h-40 flex-1 resize-none border-none px-1 shadow-none focus-visible:ring-0"
                            rows={1}
                        />
                        {isStreaming ? (
                            <Button
                                size="icon"
                                variant="outline"
                                className="size-9 shrink-0 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={handleStop}
                                aria-label="Detener"
                            >
                                <Square className="size-3.5 fill-current" aria-hidden="true" />
                            </Button>
                        ) : (
                            <Button
                                size="icon"
                                className="size-9 shrink-0"
                                onClick={() => void handleSend()}
                                disabled={!input.trim()}
                                aria-label="Enviar"
                            >
                                <Send className="size-4" aria-hidden="true" />
                            </Button>
                        )}
                    </div>
                    <p className="mx-auto mt-1.5 max-w-2xl text-center text-[11px] text-muted-foreground">
                        El asistente puede cometer errores. Verifica la información importante.
                    </p>
                </div>
            </div>
        </AppLayout>
    );
}
