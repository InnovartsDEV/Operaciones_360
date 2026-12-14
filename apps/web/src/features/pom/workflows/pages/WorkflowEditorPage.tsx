import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
    Background,
    BackgroundVariant,
    Controls,
    MarkerType,
    MiniMap,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    type Connection,
    type EdgeChangeset,
    type NodeChangeset,
    type OnSelectionChangeParams,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AlignHorizontalJustifyStart, CheckCheck, ChevronDown, FilePlus2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
    ORDER_WORKFLOW_CATALOG,
    validateWorkflow,
    type SaveWorkflowDraft,
    type WorkflowDefinition,
    type WorkflowEditorCatalog,
    type WorkflowIssue,
    type WorkflowState,
    type WorkflowStateCategory,
    type WorkflowSummary,
    type WorkflowTransition,
    type WorkflowVersionDetail,
} from '@repo/shared';
import { AppLayout } from '../../../../components/AppLayout';
import { Button } from '../../../../components/ui/button';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '../../../../components/ui/dropdown-menu';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../../../components/ui/alert-dialog';
import { ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { formatDateTime } from '@/lib/date-time';
import { cn } from '@/lib/utils';
import {
    useCreateWorkflowDraft,
    useDiscardWorkflowDraft,
    usePublishWorkflowVersion,
    useSaveWorkflowDraft,
    useValidateWorkflowVersion,
    useWorkflowCatalog,
    useWorkflowVersion,
    useWorkflows,
} from '../api/hooks';
import {
    ENTRY_NODE_ID,
    autoLayout,
    isClosingExit,
    layoutFromNodes,
    toFlow,
    uniqueCode,
    type ExitEdge as ExitEdgeType,
    type FlowNode,
} from '../lib/graph';
import { CATEGORY_LABEL, CATEGORY_TONE, EDGE_COLOR } from '../lib/labels';
import { EntryNodeView, StageNode } from '../components/StageNode';
import { ExitEdge } from '../components/ExitEdge';
import { Palette, PALETTE_MIME } from '../components/Palette';
import { ProblemsBar } from '../components/ProblemsBar';
import { StagePanel } from '../components/StagePanel';
import { ExitPanel } from '../components/ExitPanel';
import { TryPanel, useTryResults } from '../components/TryPanel';

const nodeTypes = { stage: StageNode, entry: EntryNodeView };
const edgeTypes = { exit: ExitEdge };
const STATUS_LABEL = { DRAFT: 'Borrador', PUBLISHED: 'Publicada', ARCHIVED: 'Archivada' } as const;

type Selection = { kind: 'node'; id: string } | { kind: 'edge'; id: string } | null;
type Tab = 'etapa' | 'salidas' | 'probar';

export function WorkflowEditorPage() {
    return (
        <AppLayout
            breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Flujos de solicitudes' }]}
            fullBleed
        >
            <ReactFlowProvider>
                <WorkflowEditor />
            </ReactFlowProvider>
        </AppLayout>
    );
}

function WorkflowEditor() {
    const workflows = useWorkflows();
    const catalog = useWorkflowCatalog();
    const [versionId, setVersionId] = useState<string | null>(null);
    const workflow = workflows.data?.[0];
    const draft = workflow?.versions.find((version) => version.status === 'DRAFT');
    const published = workflow?.versions.find((version) => version.status === 'PUBLISHED');
    const effectiveId = versionId ?? draft?.id ?? published?.id ?? null;
    const detail = useWorkflowVersion(effectiveId);

    if (workflows.error || detail.error) {
        return (
            <Alert variant="destructive" className="m-6">
                <AlertDescription>
                    {((workflows.error ?? detail.error) as ApiError).message ?? 'No se pudo cargar el flujo.'}
                </AlertDescription>
            </Alert>
        );
    }
    if (!workflow || !detail.data || !catalog.data) {
        return <Skeleton className="m-6 h-[600px]" />;
    }
    return (
        <EditorCanvas
            key={`${detail.data.id}-${detail.data.status}`}
            workflow={workflow}
            detail={detail.data}
            catalog={catalog.data}
            onSwitch={setVersionId}
        />
    );
}

function sanitize(definition: WorkflowDefinition): WorkflowDefinition {
    const codes = new Set(definition.states.map((state) => state.code));
    return {
        ...definition,
        transitions: definition.transitions
            .filter((t) => (t.from === null || codes.has(t.from)) && codes.has(t.to))
            .map((t) => {
                const origin = definition.states.find((state) => state.code === t.from);
                const own = new Set((origin?.requirements ?? []).map((r) => r.code));
                return { ...t, requires: (t.requires ?? []).filter((code) => own.has(code)) };
            }),
    };
}

function EditorCanvas({
    workflow,
    detail,
    catalog,
    onSwitch,
}: {
    workflow: WorkflowSummary;
    detail: WorkflowVersionDetail;
    catalog: WorkflowEditorCatalog;
    onSwitch: (id: string | null) => void;
}) {
    const { can, isSuperAdmin, hasModule } = usePermissions();
    const canUpdate = isSuperAdmin || can('workflow', 'update');
    const canPublish = isSuperAdmin || can('workflow', 'publish');
    const readOnly = detail.status !== 'DRAFT' || !canUpdate;
    const reactFlow = useReactFlow<FlowNode, ExitEdgeType>();
    const wrapper = useRef<HTMLDivElement>(null);

    const [definition, setDefinition] = useState<WorkflowDefinition>(detail.definition);
    const initial = useMemo(
        () => toFlow(detail.definition, detail.layout ?? autoLayout(detail.definition), detail.ordersByState),
        [detail],
    );
    const [nodes, setNodes] = useState<FlowNode[]>(initial.nodes);
    const [selection, setSelection] = useState<Selection>(null);
    const [tab, setTab] = useState<Tab>('etapa');
    const [dirty, setDirty] = useState(false);
    const [serverIssues, setServerIssues] = useState<WorkflowIssue[]>([]);
    const [confirm, setConfirm] = useState<'publish' | 'discard' | null>(null);
    const [assumptions, setAssumptions] = useState<Record<string, boolean>>({});
    const [manualDone, setManualDone] = useState<Set<string>>(new Set());
    const [showClosing, setShowClosing] = useState(false);

    const save = useSaveWorkflowDraft(detail.id);
    const validate = useValidateWorkflowVersion(detail.id);
    const publish = usePublishWorkflowVersion(detail.id);
    const discard = useDiscardWorkflowDraft(detail.id);
    const createDraft = useCreateWorkflowDraft(workflow.id);

    const selectedState =
        selection?.kind === 'node' ? (definition.states.find((state) => state.code === selection.id) ?? null) : null;
    const selectedIndex = selection?.kind === 'edge' ? Number(selection.id.replace('exit-', '')) : -1;
    const selectedTransition = selectedIndex >= 0 ? (definition.transitions[selectedIndex] ?? null) : null;
    const modules = useMemo(() => new Set(catalog.modules.filter((module) => hasModule(module as never))), [catalog, hasModule]);
    const trying = tab === 'probar' && !!selectedState;
    const results = useTryResults(definition, trying ? selectedState : null, assumptions, manualDone, modules, catalog);

    const displayNodes = useMemo<FlowNode[]>(() => {
        const byCode = new Map(definition.states.map((state) => [state.code, state]));
        const focused = (id: string) =>
            !trying ||
            id === selectedState?.code ||
            results.some((result) => result.status !== 'unavailable' && result.toCode === id);
        return nodes.flatMap((node): FlowNode[] => {
            const highlight = focused(node.id) ? 'none' : 'dim';
            if (node.type === 'entry') return [{ ...node, data: { highlight } }];
            const state = byCode.get(node.id);
            if (!state) return [];
            return [{ ...node, data: { state, openOrders: detail.ordersByState[state.code] ?? 0, highlight } }];
        });
    }, [nodes, definition, detail.ordersByState, trying, selectedState, results]);

    const edges = useMemo<ExitEdgeType[]>(() => {
        return toFlow(definition, {}, detail.ordersByState).edges.map((edge) => {
            const transition = definition.transitions[edge.data!.index];
            let status: 'none' | 'ok' | 'blocked' | 'dim' = 'none';
            let note: string | undefined;
            if (trying) {
                if (transition.from === selectedState?.code) {
                    const result = results.find((r) => r.action === transition.action);
                    const chosen = result && result.status !== 'unavailable' && result.toCode === transition.to;
                    status = chosen ? (result.status === 'ok' ? 'ok' : 'blocked') : 'dim';
                    note = chosen && result.status === 'blocked' ? 'falta algo' : undefined;
                } else {
                    status = 'dim';
                }
            }
            const color =
                status === 'ok' ? EDGE_COLOR.ok : status === 'blocked' ? EDGE_COLOR.blocked : EDGE_COLOR[transition.trigger];
            const isSelected = selection?.kind === 'edge' && selection.id === edge.id;
            const hidden =
                !showClosing &&
                !isSelected &&
                transition.from !== selectedState?.code &&
                isClosingExit(definition, transition);
            return {
                ...edge,
                hidden,
                selected: isSelected,
                markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
                data: { ...edge.data!, status, note },
            };
        });
    }, [definition, detail.ordersByState, trying, selectedState, results, selection, showClosing]);

    const issues = useMemo(() => {
        const local = validateWorkflow(definition, ORDER_WORKFLOW_CATALOG);
        const extra = serverIssues.filter((issue) => issue.code === 'missing-code-action');
        return [...local, ...extra];
    }, [definition, serverIssues]);

    const latest = useRef({ definition, nodes, dirty });
    useEffect(() => {
        latest.current = { definition, nodes, dirty };
    });

    const persist = useCallback(async () => {
        if (readOnly || !latest.current.dirty) return;
        setDirty(false);
        try {
            await save.mutateAsync({
                definition: sanitize(latest.current.definition) as SaveWorkflowDraft['definition'],
                layout: layoutFromNodes(latest.current.nodes),
            });
        } catch (error) {
            setDirty(true);
            toast.error((error as ApiError).message ?? 'No se pudo guardar el borrador.');
        }
    }, [readOnly, save]);

    useEffect(() => {
        if (!dirty || readOnly) return;
        const timer = window.setTimeout(() => void persist(), 1200);
        return () => window.clearTimeout(timer);
    }, [dirty, readOnly, persist, definition, nodes]);

    const change = useCallback(
        (next: WorkflowDefinition) => {
            if (readOnly) return;
            setDefinition(sanitize(next));
            setServerIssues([]);
            setDirty(true);
        },
        [readOnly],
    );

    const onNodesChange = useCallback(
        (changes: NodeChangeset<FlowNode>) => {
            setNodes((current) => changes.applyTo(current));
            if (readOnly) return;
            const removed = changes.getByType('remove').map((c) => c.id);
            if (removed.length > 0) {
                change({
                    ...latest.current.definition,
                    states: latest.current.definition.states.filter((state) => !removed.includes(state.code)),
                });
                setSelection(null);
            }
            if (changes.getByType('position').some((c) => c.dragging === false)) setDirty(true);
        },
        [readOnly, change],
    );

    const onEdgesChange = useCallback(
        (changes: EdgeChangeset<ExitEdgeType>) => {
            if (readOnly) return;
            const removed = new Set(
                changes.getByType('remove').map((c) => Number(c.id.replace('exit-', ''))),
            );
            if (removed.size > 0) {
                change({
                    ...latest.current.definition,
                    transitions: latest.current.definition.transitions.filter((_, index) => !removed.has(index)),
                });
                setSelection(null);
            }
        },
        [readOnly, change],
    );

    const onSelectionChange = useCallback(({ nodes: picked, edges: pickedEdges }: OnSelectionChangeParams<FlowNode, ExitEdgeType>) => {
        const node = picked.find((n) => n.type === 'stage');
        if (node) setSelection({ kind: 'node', id: node.id });
        else if (pickedEdges[0]) setSelection({ kind: 'edge', id: pickedEdges[0].id });
        else setSelection(null);
    }, []);

    const onConnect = useCallback(
        (connection: Connection) => {
            if (readOnly || connection.target === ENTRY_NODE_ID) return;
            const current = latest.current.definition;
            const from = connection.source === ENTRY_NODE_ID ? null : connection.source;
            const target = current.states.find((state) => state.code === connection.target);
            if (!target) return;
            const sameKey = current.transitions.filter((t) => t.from === from);
            const transition: WorkflowTransition =
                from === null
                    ? {
                          from: null,
                          action: 'SUBMIT',
                          to: target.code,
                          label: 'Registrar',
                          trigger: 'SYSTEM',
                          priority: Math.max(0, ...sameKey.filter((t) => t.action === 'SUBMIT').map((t) => t.priority)) + 1,
                          permission: null,
                      }
                    : {
                          from,
                          action: uniqueCode(`PASAR_A_${target.code}`, new Set(sameKey.map((t) => t.action))),
                          to: target.code,
                          label: target.name,
                          trigger: 'MANUAL',
                          priority: 1,
                          permission: 'wasteRequest:update',
                          requiresReason: false,
                      };
            change({ ...current, transitions: [...current.transitions, transition] });
            setSelection({ kind: 'edge', id: `exit-${current.transitions.length}` });
        },
        [readOnly, change],
    );

    const addStage = useCallback(
        (category: WorkflowStateCategory, position?: { x: number; y: number }) => {
            if (readOnly) return;
            const current = latest.current.definition;
            const code = uniqueCode(CATEGORY_LABEL[category], new Set(current.states.map((state) => state.code)));
            const box = wrapper.current?.getBoundingClientRect();
            const at =
                position ??
                reactFlow.screenToFlowPosition({
                    x: (box?.left ?? 0) + (box?.width ?? 800) / 2,
                    y: (box?.top ?? 0) + (box?.height ?? 600) / 2,
                });
            const state: WorkflowState = {
                code,
                name: CATEGORY_LABEL[category],
                category,
                color: CATEGORY_TONE[category],
                requirements: [],
            };
            setNodes((nodes) => [
                ...nodes,
                {
                    id: code,
                    type: 'stage',
                    position: { x: Math.round(at.x - 92), y: Math.round(at.y - 36) },
                    data: { state, openOrders: 0, highlight: 'none' },
                },
            ]);
            change({ ...current, states: [...current.states, state] });
            setSelection({ kind: 'node', id: code });
            setTab('etapa');
        },
        [readOnly, change, reactFlow],
    );

    const onDrop = useCallback(
        (event: DragEvent) => {
            event.preventDefault();
            const category = event.dataTransfer.getData(PALETTE_MIME) as WorkflowStateCategory;
            if (!category) return;
            addStage(category, reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY }));
        },
        [addStage, reactFlow],
    );

    const updateState = (next: WorkflowState) =>
        change({ ...definition, states: definition.states.map((state) => (state.code === next.code ? next : state)) });
    const updateTransition = (next: WorkflowTransition) =>
        change({ ...definition, transitions: definition.transitions.map((t, i) => (i === selectedIndex ? next : t)) });

    function arrange() {
        const layout = autoLayout(definition);
        setNodes((current) => current.map((node) => ({ ...node, position: layout[node.id] ?? node.position })));
        if (!readOnly) setDirty(true);
        void reactFlow.fitView({ padding: 40, duration: 300, minZoom: 0.75 });
    }

    function pickIssue(issue: WorkflowIssue) {
        const state = definition.states.find((s) => issue.message.includes(s.code) || issue.message.includes(`«${s.name}»`));
        if (!state) return;
        setSelection({ kind: 'node', id: state.code });
        setNodes((current) => current.map((node) => ({ ...node, selected: node.id === state.code })));
        void reactFlow.fitView({ nodes: [{ id: state.code }], padding: 160, duration: 300, maxZoom: 1.2 });
    }

    async function runValidate() {
        await persist();
        try {
            const result = await validate.mutateAsync();
            setServerIssues([...result.issues]);
            if (result.valid) toast.success('Sin problemas: se puede publicar.');
        } catch (error) {
            toast.error((error as ApiError).message ?? 'No se pudo validar.');
        }
    }

    async function runPublish() {
        await persist();
        try {
            await publish.mutateAsync();
            toast.success(`Versión ${detail.version} publicada. Las solicitudes nuevas entran a ella.`);
            onSwitch(null);
        } catch (error) {
            toast.error((error as ApiError).message ?? 'No se pudo publicar.');
        } finally {
            setConfirm(null);
        }
    }

    async function runDiscard() {
        try {
            await discard.mutateAsync();
            toast.success('Borrador descartado.');
            onSwitch(null);
        } catch (error) {
            toast.error((error as ApiError).message ?? 'No se pudo descartar.');
        } finally {
            setConfirm(null);
        }
    }

    async function newDraft(from: 'PUBLISHED' | 'TEMPLATE', templateCode?: string) {
        try {
            const created = await createDraft.mutateAsync({ from, ...(templateCode ? { templateCode } : {}) });
            onSwitch(created.id);
        } catch (error) {
            toast.error((error as ApiError).message ?? 'No se pudo crear el borrador.');
        }
    }

    const hasDraft = workflow.versions.some((version) => version.status === 'DRAFT');
    const saveState = save.isPending ? 'Guardando…' : dirty ? 'Cambios sin guardar' : detail.status === 'DRAFT' ? 'Guardado' : null;
    const publishedVersion = workflow.versions.find((version) => version.status === 'PUBLISHED');
    const versionLine = [
        publishedVersion
            ? `v${publishedVersion.version} publicada${publishedVersion.publishedAt ? ` el ${formatDateTime(publishedVersion.publishedAt, { dateStyle: 'medium' })}` : ''}`
            : null,
        publishedVersion ? `${publishedVersion.openOrders} solicitudes abiertas en v${publishedVersion.version}` : null,
        saveState,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <div className="flex h-[calc(100svh-3.5rem)] min-h-[560px] flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <h1 className="text-xl font-semibold">{workflow.name}</h1>
                    <Select value={detail.id} onValueChange={(id) => onSwitch(id)}>
                        <SelectTrigger aria-label="Versión" className="h-8 w-auto gap-2">
                            <span
                                className={cn(
                                    'size-2 rounded-full',
                                    detail.status === 'DRAFT' ? 'bg-amber-500' : detail.status === 'PUBLISHED' ? 'bg-emerald-500' : 'bg-zinc-400',
                                )}
                            />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {workflow.versions.map((version) => (
                                <SelectItem key={version.id} value={version.id}>
                                    v{version.version} · {STATUS_LABEL[version.status]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <span className="text-xs text-muted-foreground">{versionLine}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {detail.status !== 'DRAFT' && canUpdate && !hasDraft && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" disabled={createDraft.isPending}>
                                    <FilePlus2 />
                                    Nueva versión
                                    <ChevronDown />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuItem onSelect={() => void newDraft('PUBLISHED')}>
                                    Copiar la versión publicada
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuLabel>Desde plantilla</DropdownMenuLabel>
                                {catalog.templates.map((template) => (
                                    <DropdownMenuItem key={template.code} onSelect={() => void newDraft('TEMPLATE', template.code)}>
                                        {template.name} · v{template.version}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {detail.status !== 'DRAFT' && hasDraft && (
                        <Button variant="outline" size="sm" onClick={() => onSwitch(workflow.versions.find((v) => v.status === 'DRAFT')!.id)}>
                            Abrir el borrador
                        </Button>
                    )}
                    <label className="flex h-8 items-center gap-2 rounded-md border border-border px-2.5 text-[13px]">
                        <Checkbox checked={showClosing} onCheckedChange={(checked) => setShowClosing(checked === true)} />
                        Cierres y rechazos
                    </label>
                    <Button variant="outline" size="sm" onClick={arrange}>
                        <AlignHorizontalJustifyStart />
                        Ordenar
                    </Button>
                    {detail.status === 'DRAFT' && (
                        <>
                            <Button variant="outline" size="sm" disabled={validate.isPending} onClick={() => void runValidate()}>
                                <CheckCheck />
                                Validar
                            </Button>
                            {canUpdate && (
                                <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirm('discard')}>
                                    <Trash2 />
                                    Descartar
                                </Button>
                            )}
                            {canPublish && (
                                <Button size="sm" disabled={publish.isPending} onClick={() => setConfirm('publish')}>
                                    Publicar v{detail.version}
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className="flex min-h-0 flex-1">
                <Palette readOnly={readOnly} onAdd={(category) => addStage(category)} />
                <div
                    ref={wrapper}
                    className="relative min-w-0 flex-1"
                    onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={onDrop}
                >
                    <ReactFlow<FlowNode, ExitEdgeType>
                        nodes={displayNodes}
                        edges={edges}
                        nodeTypes={nodeTypes}
                        edgeTypes={edgeTypes}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onSelectionChange={onSelectionChange}
                        onConnect={onConnect}
                        nodesDraggable={!readOnly}
                        nodesConnectable={!readOnly}
                        deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
                        fitView
                        fitViewOptions={{ padding: 40, minZoom: 0.75 }}
                        minZoom={0.3}
                        maxZoom={1.6}
                    >
                        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
                        <Controls showInteractive={false} />
                        <MiniMap pannable zoomable className="!rounded-lg !border !border-border" />
                    </ReactFlow>
                </div>
                <aside aria-label="Inspector" className="flex w-[360px] shrink-0 flex-col border-l border-border bg-card">
                    {selectedState ? (
                        <>
                            <div role="tablist" className="flex gap-1 border-b border-border px-4 pt-3">
                                {(
                                    [
                                        ['etapa', 'Etapa'],
                                        ['salidas', `Salidas · ${definition.transitions.filter((t) => t.from === selectedState.code).length}`],
                                        ['probar', 'Probar'],
                                    ] as const
                                ).map(([id, label]) => (
                                    <button
                                        key={id}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === id}
                                        onClick={() => setTab(id)}
                                        className={cn(
                                            'h-9 border-b-2 px-3 text-[13px]',
                                            tab === id ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground',
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                                {tab === 'etapa' && (
                                    <StagePanel
                                        key={selectedState.code}
                                        state={selectedState}
                                        catalog={catalog}
                                        readOnly={readOnly}
                                        openOrders={detail.ordersByState[selectedState.code] ?? 0}
                                        onChange={updateState}
                                        onDelete={() => {
                                            change({
                                                ...definition,
                                                states: definition.states.filter((s) => s.code !== selectedState.code),
                                            });
                                            setNodes((current) => current.filter((node) => node.id !== selectedState.code));
                                            setSelection(null);
                                        }}
                                    />
                                )}
                                {tab === 'salidas' && (
                                    <ul className="flex flex-col">
                                        {definition.transitions
                                            .map((t, index) => ({ t, index }))
                                            .filter(({ t }) => t.from === selectedState.code)
                                            .map(({ t, index }) => (
                                                <li key={index} className="border-t border-border first:border-t-0">
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-[13px] hover:bg-muted/50"
                                                        onClick={() => setSelection({ kind: 'edge', id: `exit-${index}` })}
                                                    >
                                                        <span>
                                                            {t.label}{' '}
                                                            <span className="text-muted-foreground">
                                                                → {definition.states.find((s) => s.code === t.to)?.name ?? t.to}
                                                            </span>
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {t.requiresReason ? 'Pide motivo' : t.trigger === 'MANUAL' ? 'Persona' : t.trigger === 'CLIENT' ? 'Cliente' : 'Sistema'}
                                                        </span>
                                                    </button>
                                                </li>
                                            ))}
                                        {!readOnly && (
                                            <li className="pt-3 text-xs text-muted-foreground">
                                                Para agregar una salida, une esta etapa con otra en el lienzo.
                                            </li>
                                        )}
                                    </ul>
                                )}
                                {tab === 'probar' && (
                                    <TryPanel
                                        definition={definition}
                                        stage={selectedState}
                                        catalog={catalog}
                                        results={results}
                                        assumptions={assumptions}
                                        manualDone={manualDone}
                                        onAssumption={(check, value) => setAssumptions((prev) => ({ ...prev, [check]: value }))}
                                        onManual={(code, value) =>
                                            setManualDone((prev) => {
                                                const next = new Set(prev);
                                                if (value) next.add(code);
                                                else next.delete(code);
                                                return next;
                                            })
                                        }
                                        onLoad={(checks, manual) => {
                                            setAssumptions((prev) => ({ ...prev, ...checks }));
                                            setManualDone(new Set(manual));
                                        }}
                                    />
                                )}
                            </div>
                        </>
                    ) : selectedTransition ? (
                        <>
                            <div className="border-b border-border px-4 py-3">
                                <h2 className="text-[15px] font-semibold">Salida</h2>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto p-4">
                                <ExitPanel
                                    key={selectedIndex}
                                    transition={selectedTransition}
                                    definition={definition}
                                    catalog={catalog}
                                    readOnly={readOnly}
                                    onChange={updateTransition}
                                    onDelete={() => {
                                        change({
                                            ...definition,
                                            transitions: definition.transitions.filter((_, i) => i !== selectedIndex),
                                        });
                                        setSelection(null);
                                    }}
                                />
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col gap-2 p-4 text-sm text-muted-foreground">
                            <h2 className="text-[15px] font-semibold text-foreground">Inspector</h2>
                            <p>Selecciona una etapa o una salida para ver y editar sus datos.</p>
                            {readOnly && detail.status !== 'DRAFT' && (
                                <p>
                                    Esta versión está {STATUS_LABEL[detail.status].toLowerCase()} y no se cambia.
                                    {canUpdate && ' Crea una versión nueva para editar.'}
                                </p>
                            )}
                        </div>
                    )}
                </aside>
            </div>
            <ProblemsBar issues={issues} onPick={pickIssue} />

            <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirm === 'publish' ? `¿Publicar la versión ${detail.version}?` : '¿Descartar el borrador?'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirm === 'publish'
                                ? 'Las solicitudes nuevas entrarán a esta versión. Las abiertas siguen en la versión anterior hasta migrarlas. Una versión publicada ya no se cambia.'
                                : 'Se borran los cambios de este borrador. La versión publicada no cambia.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(event) => {
                                event.preventDefault();
                                void (confirm === 'publish' ? runPublish() : runDiscard());
                            }}
                        >
                            {confirm === 'publish' ? 'Publicar' : 'Descartar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
