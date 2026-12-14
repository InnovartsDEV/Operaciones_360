import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
    Background,
    BackgroundVariant,
    Controls,
    MarkerType,
    Panel,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    type Connection,
    type EdgeChangeset,
    type NodeChangeset,
    type OnSelectionChangeParams,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowLeft, CheckCheck, ChevronDown, FilePlus2, Trash2, X } from 'lucide-react';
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
import { Label } from '../../../../components/ui/label';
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
    analyzeFlow,
    autoLayout,
    pairId,
    toEdges,
    toNodes,
    uniqueCode,
    type ExitEdge as ExitEdgeType,
    type FlowNode,
} from '../lib/graph';
import { CATEGORY_TONE, EDGE_COLOR } from '../lib/labels';
import { humanizeIssues, type ShownIssue } from '../lib/issues';
import { EntryNodeView, StageNode } from '../components/StageNode';
import { ExitEdge } from '../components/ExitEdge';
import { Legend, Palette, PALETTE_MIME } from '../components/Palette';
import { PhasesView } from '../components/PhasesView';
import { ProblemsBar } from '../components/ProblemsBar';
import { StagePanel } from '../components/StagePanel';
import { ExitPanel } from '../components/ExitPanel';
import { TryPanel, useTryResults } from '../components/TryPanel';

const nodeTypes = { stage: StageNode, entry: EntryNodeView };
const edgeTypes = { exit: ExitEdge };
const STATUS_LABEL = { DRAFT: 'Borrador', PUBLISHED: 'Publicada', ARCHIVED: 'Archivada' } as const;

type Selection = { kind: 'node'; id: string } | { kind: 'pair'; id: string; index: number | null } | null;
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
    const publishedDetail = useWorkflowVersion(detail.data?.status === 'DRAFT' && published ? published.id : null);
    const fixedCodes = useMemo<ReadonlySet<string> | null>(() => {
        if (detail.data?.status !== 'DRAFT') return null;
        if (!published) return new Set();
        return publishedDetail.data ? new Set(publishedDetail.data.definition.states.map((state) => state.code)) : null;
    }, [detail.data?.status, published, publishedDetail.data]);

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
            fixedCodes={fixedCodes}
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
    fixedCodes,
    onSwitch,
}: {
    workflow: WorkflowSummary;
    detail: WorkflowVersionDetail;
    catalog: WorkflowEditorCatalog;
    fixedCodes: ReadonlySet<string> | null;
    onSwitch: (id: string | null) => void;
}) {
    const { can, isSuperAdmin, hasModule } = usePermissions();
    const canUpdate = isSuperAdmin || can('workflow', 'update');
    const canPublish = isSuperAdmin || can('workflow', 'publish');
    const readOnly = detail.status !== 'DRAFT' || !canUpdate;
    const reactFlow = useReactFlow<FlowNode, ExitEdgeType>();
    const wrapper = useRef<HTMLDivElement>(null);

    const [definition, setDefinition] = useState<WorkflowDefinition>(detail.definition);
    const initial = useMemo(() => toNodes(detail.definition, detail.ordersByState), [detail]);
    const [nodes, setNodes] = useState<FlowNode[]>(initial);
    const [selection, setSelection] = useState<Selection>(null);
    const [tab, setTab] = useState<Tab>('etapa');
    const [dirty, setDirty] = useState(false);
    const [serverIssues, setServerIssues] = useState<WorkflowIssue[]>([]);
    const [confirm, setConfirm] = useState<'publish' | 'discard' | null>(null);
    const [assumptions, setAssumptions] = useState<Record<string, boolean>>({});
    const [manualDone, setManualDone] = useState<Set<string>>(new Set());
    const [view, setView] = useState<'camino' | 'fases'>('camino');
    const [justCreated, setJustCreated] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const closed = useRef(false);
    const [hovered, setHovered] = useState<string | null>(null);

    const save = useSaveWorkflowDraft(detail.id);
    const validate = useValidateWorkflowVersion(detail.id);
    const publish = usePublishWorkflowVersion(detail.id);
    const discard = useDiscardWorkflowDraft(detail.id);
    const createDraft = useCreateWorkflowDraft(workflow.id);

    const selectedState =
        selection?.kind === 'node' ? (definition.states.find((state) => state.code === selection.id) ?? null) : null;
    const pairIndices =
        selection?.kind === 'pair'
            ? definition.transitions.flatMap((t, index) => (pairId(t) === selection.id ? [index] : []))
            : [];
    const selectedIndex =
        selection?.kind === 'pair' ? (selection.index ?? (pairIndices.length === 1 ? pairIndices[0] : -1)) : -1;
    const selectedTransition = selectedIndex >= 0 ? (definition.transitions[selectedIndex] ?? null) : null;
    const stageName = (code: string | null) =>
        code === null ? 'Entrada' : (definition.states.find((state) => state.code === code)?.name ?? code);
    const pairFirst = pairIndices.length > 0 ? definition.transitions[pairIndices[0]] : null;
    const pairTitle = pairFirst ? `De ${stageName(pairFirst.from)} a ${stageName(pairFirst.to)}` : '';
    const modules = useMemo(() => new Set(catalog.modules.filter((module) => hasModule(module as never))), [catalog, hasModule]);
    const trying = tab === 'probar' && !!selectedState;
    const analysis = useMemo(() => analyzeFlow(definition), [definition]);
    const autoMain = useMemo(() => {
        if (!selectedState) return false;
        const neutral = {
            ...definition,
            states: definition.states.map((state) => (state.code === selectedState.code ? { ...state, mainPath: null } : state)),
        };
        return analyzeFlow(neutral).main.includes(selectedState.code);
    }, [definition, selectedState]);
    const pickPair = useCallback((pair: string) => setSelection({ kind: 'pair', id: pair, index: null }), []);
    const results = useTryResults(definition, trying ? selectedState : null, assumptions, manualDone, modules, catalog);

    const displayNodes = useMemo<FlowNode[]>(() => {
        const byCode = new Map(definition.states.map((state) => [state.code, state]));
        const neighbours = new Set<string>();
        if (selectedState) {
            for (const t of definition.transitions) {
                if (t.from === selectedState.code) neighbours.add(t.to);
                if (t.to === selectedState.code) neighbours.add(t.from ?? ENTRY_NODE_ID);
            }
        }
        const focused = (id: string) => {
            if (!selectedState || id === selectedState.code) return true;
            if (trying) return results.some((result) => result.status !== 'unavailable' && result.toCode === id);
            return neighbours.has(id);
        };
        return nodes.flatMap((node): FlowNode[] => {
            const highlight = focused(node.id) ? 'none' : 'dim';
            const position = analysis.layout[node.id] ?? node.position;
            const chips = analysis.chips.get(node.id) ?? [];
            if (node.type === 'entry') return [{ ...node, position, data: { highlight, chips, onChip: pickPair } }];
            const state = byCode.get(node.id);
            if (!state) return [];
            return [
                {
                    ...node,
                    position,
                    data: {
                        state,
                        openOrders: detail.ordersByState[state.code] ?? 0,
                        highlight,
                        chips,
                        onMain: analysis.main.includes(state.code),
                        onChip: pickPair,
                    },
                },
            ];
        });
    }, [nodes, definition, detail.ordersByState, trying, selectedState, results, analysis, pickPair]);

    const edges = useMemo<ExitEdgeType[]>(() => {
        const focus = selectedState?.code;
        return toEdges(definition, analysis).map((edge) => {
            const transitions = edge.data!.transitions;
            const display = edge.data!.display;
            let status: 'none' | 'ok' | 'blocked' | 'dim' = 'none';
            let note: string | undefined;
            if (trying) {
                if (edge.source === focus) {
                    const chosen = results.filter(
                        (r) =>
                            r.status !== 'unavailable' &&
                            r.toCode === edge.target &&
                            transitions.some((t) => t.action === r.action),
                    );
                    status = chosen.some((r) => r.status === 'ok') ? 'ok' : chosen.length > 0 ? 'blocked' : 'dim';
                    note = status === 'blocked' ? 'falta algo' : undefined;
                } else {
                    status = 'dim';
                }
            } else if (focus && edge.source !== focus && edge.target !== focus) {
                status = 'dim';
            }
            const trigger = transitions.some((t) => t.trigger === 'CLIENT')
                ? 'CLIENT'
                : transitions.some((t) => t.trigger === 'MANUAL')
                  ? 'MANUAL'
                  : 'SYSTEM';
            const color =
                status === 'ok'
                    ? EDGE_COLOR.ok
                    : status === 'blocked'
                      ? EDGE_COLOR.blocked
                      : display === 'track'
                        ? EDGE_COLOR.track
                        : EDGE_COLOR[trigger];
            const isSelected = selection?.kind === 'pair' && selection.id === edge.id;
            const hidden = display === 'chip' && !isSelected && edge.source !== focus;
            return {
                ...edge,
                hidden,
                selected: isSelected,
                markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
                data: {
                    ...edge.data!,
                    status,
                    note,
                    showLabel: status !== 'dim' && (display !== 'chip' || isSelected || hovered === edge.id || edge.source === focus),
                },
            };
        });
    }, [definition, analysis, trying, selectedState, results, selection, hovered]);

    const issues = useMemo(() => {
        const local = validateWorkflow(definition, ORDER_WORKFLOW_CATALOG);
        const extra = serverIssues.filter((issue) => issue.code === 'missing-code-action');
        const seen = new Map<string, string>();
        const names: WorkflowIssue[] = [];
        for (const state of definition.states) {
            const key = state.name.trim().toLowerCase();
            if (!key) names.push({ code: 'empty-name', message: `${state.code}: la etapa no tiene nombre` });
            else if (seen.has(key)) names.push({ code: 'duplicate-name', message: `${state.code}: hay otra etapa con el mismo nombre` });
            else seen.set(key, state.code);
        }
        return humanizeIssues([...local, ...names, ...extra], definition);
    }, [definition, serverIssues]);

    useEffect(() => {
        if (!justCreated) return;
        const timer = window.setTimeout(
            () => void reactFlow.fitView({ nodes: [{ id: justCreated }], padding: 220, duration: 300, maxZoom: 1 }),
            80,
        );
        return () => window.clearTimeout(timer);
    }, [justCreated, reactFlow]);

    const latest = useRef({ definition, nodes, dirty });
    useEffect(() => {
        latest.current = { definition, nodes, dirty };
    });

    const persist = useCallback(async () => {
        if (readOnly || closed.current || !latest.current.dirty) return;
        setDirty(false);
        try {
            await save.mutateAsync({
                definition: sanitize(latest.current.definition) as SaveWorkflowDraft['definition'],
                layout: autoLayout(latest.current.definition),
            });
        } catch (error) {
            if (closed.current) return;
            const status = (error as ApiError).statusCode;
            if (status === 404 || status === 409) closed.current = true;
            const message =
                status === 404 || status === 409
                    ? 'Este borrador ya no existe o ya se publicó. Recarga la página.'
                    : ((error as ApiError).message ?? 'No se pudo guardar el borrador.');
            setSaveError(message);
            toast.error(message);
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
            setSaveError(null);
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
            const removed = new Set(changes.getByType('remove').map((c) => c.id));
            if (removed.size > 0) {
                change({
                    ...latest.current.definition,
                    transitions: latest.current.definition.transitions.filter((t) => !removed.has(pairId(t))),
                });
                setSelection(null);
            }
        },
        [readOnly, change],
    );

    const onSelectionChange = useCallback(({ nodes: picked, edges: pickedEdges }: OnSelectionChangeParams<FlowNode, ExitEdgeType>) => {
        const node = picked.find((n) => n.type === 'stage');
        if (node) setSelection({ kind: 'node', id: node.id });
        else if (pickedEdges[0])
            setSelection((current) =>
                current?.kind === 'pair' && current.id === pickedEdges[0].id
                    ? current
                    : { kind: 'pair', id: pickedEdges[0].id, index: null },
            );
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
            setSelection({ kind: 'pair', id: pairId(transition), index: current.transitions.length });
        },
        [readOnly, change],
    );

    const addStage = useCallback(
        (category: WorkflowStateCategory, position?: { x: number; y: number }) => {
            if (readOnly) return;
            const current = latest.current.definition;
            const names = new Set(current.states.map((state) => state.name.toLowerCase()));
            let name = 'Nueva etapa';
            for (let n = 2; names.has(name.toLowerCase()); n++) name = `Nueva etapa ${n}`;
            const code = uniqueCode(name, new Set(current.states.map((state) => state.code)));
            const box = wrapper.current?.getBoundingClientRect();
            const at =
                position ??
                reactFlow.screenToFlowPosition({
                    x: (box?.left ?? 0) + (box?.width ?? 800) / 2,
                    y: (box?.top ?? 0) + (box?.height ?? 600) / 2,
                });
            const state: WorkflowState = {
                code,
                name,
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
                    data: { state, openOrders: 0, highlight: 'none', chips: [], onMain: false },
                },
            ]);
            change({ ...current, states: [...current.states, state] });
            setSelection({ kind: 'node', id: code });
            setTab('etapa');
            setJustCreated(code);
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

    const updateState = (next: WorkflowState) => {
        const previous = definition.states.find((state) => state.code === next.code);
        change({
            ...definition,
            states: definition.states.map((state) => (state.code === next.code ? next : state)),
            transitions: definition.transitions.map((t) =>
                previous && t.to === next.code && t.label === previous.name && next.name.trim() ? { ...t, label: next.name } : t,
            ),
        });
    };

    const codeFollowsName = (code: string) => !readOnly && fixedCodes !== null && !fixedCodes.has(code);

    function renameCode(code: string) {
        const current = latest.current.definition;
        const state = current.states.find((s) => s.code === code);
        if (!state || !codeFollowsName(code) || !state.name.trim()) return;
        const next = uniqueCode(state.name, new Set(current.states.filter((s) => s.code !== code).map((s) => s.code)));
        if (next === code) return;
        change({
            ...current,
            states: current.states.map((s) => (s.code === code ? { ...s, code: next } : s)),
            transitions: current.transitions.map((t) => ({
                ...t,
                from: t.from === code ? next : t.from,
                to: t.to === code ? next : t.to,
                action: t.action === `PASAR_A_${code}` ? `PASAR_A_${next}`.slice(0, 50) : t.action,
            })),
        });
        setNodes((current) => current.map((node) => (node.id === code ? { ...node, id: next } : node)));
        setSelection((current) => (current?.kind === 'node' && current.id === code ? { kind: 'node', id: next } : current));
        setJustCreated(null);
    }
    const updateTransition = (next: WorkflowTransition) =>
        change({ ...definition, transitions: definition.transitions.map((t, i) => (i === selectedIndex ? next : t)) });

    function clearSelection() {
        setSelection(null);
        setNodes((current) => current.map((node) => (node.selected ? { ...node, selected: false } : node)));
    }

    function pickIssue(issue: ShownIssue) {
        const state = definition.states.find((s) => s.code === issue.stateCode);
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
        closed.current = true;
        setDirty(false);
        try {
            await discard.mutateAsync();
            toast.success('Borrador descartado.');
            onSwitch(null);
        } catch (error) {
            closed.current = false;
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
    const saveState = save.isPending
        ? 'Guardando…'
        : saveError
          ? 'No se guardó el último cambio'
          : dirty
            ? 'Cambios sin guardar'
            : detail.status === 'DRAFT'
              ? 'Guardado'
              : null;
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
                    <div role="group" aria-label="Vista" className="flex gap-0.5 rounded-lg bg-muted p-0.5">
                        {(
                            [
                                ['camino', 'Camino'],
                                ['fases', 'Por fases'],
                            ] as const
                        ).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={view === id}
                                onClick={() => setView(id)}
                                className={cn(
                                    'h-7 rounded-md px-3 text-[13px]',
                                    view === id ? 'bg-background font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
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
                {!readOnly && <Palette onAdd={(category) => addStage(category)} />}
                <div
                    ref={wrapper}
                    className="relative min-w-0 flex-1"
                    onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={onDrop}
                >
                    {view === 'fases' ? (
                        <PhasesView
                            definition={definition}
                            analysis={analysis}
                            ordersByState={detail.ordersByState}
                            selectedStage={selectedState?.code ?? null}
                            selectedPair={selection?.kind === 'pair' ? selection.id : null}
                            onStage={(code) => setSelection({ kind: 'node', id: code })}
                            onPair={pickPair}
                        />
                    ) : (
                    <ReactFlow<FlowNode, ExitEdgeType>
                        nodes={displayNodes}
                        edges={edges}
                        nodeTypes={nodeTypes}
                        edgeTypes={edgeTypes}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onSelectionChange={onSelectionChange}
                        onConnect={onConnect}
                        onEdgeMouseEnter={(_, edge) => setHovered(edge.id)}
                        onEdgeMouseLeave={() => setHovered(null)}
                        nodesDraggable={false}
                        nodesConnectable={!readOnly}
                        deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
                        fitView
                        fitViewOptions={{ padding: 32, minZoom: 0.5 }}
                        minZoom={0.3}
                        maxZoom={1.6}
                    >
                        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
                        <Controls showInteractive={false} />
                        <Panel position="bottom-center">
                            <Legend />
                        </Panel>
                        {!selection && (
                            <Panel position="top-right" className="max-w-64 rounded-lg border border-border bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-xs">
                                Haz clic en una etapa para ver sus salidas y datos, o en una línea para ver qué la dispara.
                                {readOnly && detail.status !== 'DRAFT' && (
                                    <span className="mt-1 block">
                                        Esta versión está {STATUS_LABEL[detail.status].toLowerCase()} y no se cambia.
                                        {canUpdate && ' Crea una versión nueva para editar.'}
                                    </span>
                                )}
                            </Panel>
                        )}
                    </ReactFlow>
                    )}
                </div>
                {selection && (selectedState || selection.kind === 'pair') && (
                    <aside aria-label="Inspector" className="relative flex w-[360px] shrink-0 flex-col border-l border-border bg-card">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Cerrar inspector"
                            className="absolute top-2 right-2 z-10 size-7"
                            onClick={clearSelection}
                        >
                            <X />
                        </Button>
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
                                        autoMain={autoMain}
                                        codeFollowsName={codeFollowsName(selectedState.code)}
                                        focusName={justCreated === selectedState.code}
                                        onRename={() => renameCode(selectedState.code)}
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
                                                        onClick={() => setSelection({ kind: 'pair', id: pairId(t), index })}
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
                                            <li className="flex flex-col gap-3 border-t border-border pt-3">
                                                <div className="grid gap-1.5">
                                                    <Label htmlFor="add-exit">Agregar salida hacia</Label>
                                                    <Select
                                                        value=""
                                                        onValueChange={(to) =>
                                                            onConnect({ source: selectedState.code, target: to, sourceHandle: null, targetHandle: null })
                                                        }
                                                    >
                                                        <SelectTrigger id="add-exit" className="w-full">
                                                            <SelectValue placeholder="Elige la etapa destino" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {definition.states
                                                                .filter((s) => s.code !== selectedState.code)
                                                                .map((s) => (
                                                                    <SelectItem key={s.code} value={s.code}>
                                                                        {s.name}
                                                                    </SelectItem>
                                                                ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="grid gap-1.5">
                                                    <Label htmlFor="add-entry">Agregar entrada desde</Label>
                                                    <Select
                                                        value=""
                                                        onValueChange={(from) =>
                                                            onConnect({ source: from, target: selectedState.code, sourceHandle: null, targetHandle: null })
                                                        }
                                                    >
                                                        <SelectTrigger id="add-entry" className="w-full">
                                                            <SelectValue placeholder="Elige la etapa de origen" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value={ENTRY_NODE_ID}>Entrada (al registrar)</SelectItem>
                                                            {definition.states
                                                                .filter((s) => s.code !== selectedState.code && !s.isFinal)
                                                                .map((s) => (
                                                                    <SelectItem key={s.code} value={s.code}>
                                                                        {s.name}
                                                                    </SelectItem>
                                                                ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    También puedes unir dos etapas en el lienzo arrastrando desde el punto derecho de una.
                                                </p>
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
                                <div className="flex items-center gap-1 border-b border-border px-4 py-3 pr-10">
                                    {pairIndices.length > 1 && selection.kind === 'pair' && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Volver a las salidas"
                                            className="-ml-2 size-7"
                                            onClick={() => setSelection({ ...selection, index: null })}
                                        >
                                            <ArrowLeft />
                                        </Button>
                                    )}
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
                            <>
                                <div className="border-b border-border px-4 py-3 pr-10">
                                    <h2 className="text-[15px] font-semibold">{pairIndices.length} salidas entre estas etapas</h2>
                                    <p className="text-xs text-muted-foreground">
                                        {pairTitle}. Gana la primera cuyas condiciones se cumplen, en orden de prioridad.
                                    </p>
                                </div>
                                <ul className="min-h-0 flex-1 overflow-y-auto px-4">
                                    {pairIndices.map((index) => {
                                        const t = definition.transitions[index];
                                        return (
                                            <li key={index} className="border-t border-border first:border-t-0">
                                                <button
                                                    type="button"
                                                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-[13px] hover:bg-muted/50"
                                                    onClick={() => selection.kind === 'pair' && setSelection({ ...selection, index })}
                                                >
                                                    <span>
                                                        {t.label}
                                                        <span className="block text-xs text-muted-foreground">
                                                            {catalog.actions.find((a) => a.code === t.action)?.label ?? t.action}
                                                            {(t.when?.length ?? 0) > 0 &&
                                                                ` · ${t.when!.length} ${t.when!.length === 1 ? 'condición' : 'condiciones'}`}
                                                        </span>
                                                    </span>
                                                    <span className="shrink-0 text-xs text-muted-foreground">Prioridad {t.priority}</span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </>
                        )}
                    </aside>
                )}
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
