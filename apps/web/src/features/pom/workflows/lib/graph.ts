import { Graph, layout as dagreLayout } from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import {
    ORDER_STAGE_CATEGORY_ORDER,
    type WorkflowDefinition,
    type WorkflowLayout,
    type WorkflowState,
    type WorkflowTransition,
} from '@repo/shared';

export const ENTRY_NODE_ID = '__entrada__';
export const STAGE_WIDTH = 184;
export const STAGE_HEIGHT = 72;

export type StageNodeData = {
    state: WorkflowState;
    openOrders: number;
    highlight: 'none' | 'dim';
};
export type EntryNodeData = { highlight: 'none' | 'dim' };
export type StageNode = Node<StageNodeData, 'stage'>;
export type EntryNode = Node<EntryNodeData, 'entry'>;
export type FlowNode = StageNode | EntryNode;

export type ExitEdgeData = {
    index: number;
    transition: WorkflowTransition;
    status: 'none' | 'ok' | 'blocked' | 'dim';
    note?: string;
};
export type ExitEdge = Edge<ExitEdgeData, 'exit'>;

export const transitionKey = (transition: WorkflowTransition) =>
    `${transition.from ?? ''}|${transition.action}|${transition.priority}`;

export function isClosingExit(definition: WorkflowDefinition, transition: WorkflowTransition): boolean {
    const target = definition.states.find((state) => state.code === transition.to);
    const origin = definition.states.find((state) => state.code === transition.from);
    if (!target || !origin) return false;
    const closing = target.category === 'COMPLETED' || target.category === 'CANCELLED';
    const fromRunning = origin.category === 'SCHEDULED' || origin.category === 'IN_PROGRESS';
    return closing && !fromRunning;
}

export function autoLayout(definition: WorkflowDefinition): WorkflowLayout {
    const graph = new Graph({ multigraph: true });
    graph.setGraph({ rankdir: 'LR', nodesep: 48, ranksep: 110, marginx: 40, marginy: 40 });
    graph.setDefaultEdgeLabel(() => ({}));
    graph.setNode(ENTRY_NODE_ID, { width: 140, height: 56 });
    for (const state of definition.states) {
        graph.setNode(state.code, { width: STAGE_WIDTH, height: STAGE_HEIGHT });
    }
    const rank = (code: string) =>
        ORDER_STAGE_CATEGORY_ORDER.indexOf(definition.states.find((s) => s.code === code)?.category ?? 'OPEN');
    definition.transitions.forEach((transition, index) => {
        const from = transition.from ?? ENTRY_NODE_ID;
        if (transition.from && rank(transition.to) < rank(transition.from)) return;
        if (transition.from && isClosingExit(definition, transition)) return;
        graph.setEdge(from, transition.to, {}, String(index));
    });
    dagreLayout(graph);
    const result: WorkflowLayout = {};
    for (const id of [ENTRY_NODE_ID, ...definition.states.map((state) => state.code)]) {
        const node = graph.node(id) as { x: number; y: number; width: number; height: number } | undefined;
        if (node) result[id] = { x: Math.round(node.x - node.width / 2), y: Math.round(node.y - node.height / 2) };
    }
    return result;
}

export function toFlow(
    definition: WorkflowDefinition,
    layout: WorkflowLayout,
    ordersByState: Readonly<Record<string, number>>,
): { nodes: FlowNode[]; edges: ExitEdge[] } {
    const nodes: FlowNode[] = [
        {
            id: ENTRY_NODE_ID,
            type: 'entry',
            position: layout[ENTRY_NODE_ID] ?? { x: 0, y: 0 },
            data: { highlight: 'none' },
            deletable: false,
        },
        ...definition.states.map(
            (state, index): StageNode => ({
                id: state.code,
                type: 'stage',
                position: layout[state.code] ?? { x: 240 + (index % 4) * 240, y: Math.floor(index / 4) * 140 },
                data: { state, openOrders: ordersByState[state.code] ?? 0, highlight: 'none' },
            }),
        ),
    ];
    const edges: ExitEdge[] = definition.transitions.map((transition, index) => ({
        id: `exit-${index}`,
        type: 'exit',
        source: transition.from ?? ENTRY_NODE_ID,
        target: transition.to,
        data: { index, transition, status: 'none' },
    }));
    return { nodes, edges };
}

export function layoutFromNodes(nodes: readonly FlowNode[]): WorkflowLayout {
    return Object.fromEntries(
        nodes.map((node) => [node.id, { x: Math.round(node.position.x), y: Math.round(node.position.y) }]),
    );
}

export function uniqueCode(base: string, taken: ReadonlySet<string>): string {
    const clean =
        base
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 40) || 'ETAPA';
    const start = /^[A-Z]/.test(clean) ? clean : `E_${clean}`;
    if (!taken.has(start)) return start;
    for (let n = 2; n < 1000; n++) {
        const candidate = `${start}_${n}`;
        if (!taken.has(candidate)) return candidate;
    }
    return `${start}_${Date.now()}`;
}
