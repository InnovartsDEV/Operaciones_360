import type { Edge, Node } from '@xyflow/react';
import {
    ORDER_STAGE_CATEGORY_ORDER,
    type WorkflowDefinition,
    type WorkflowLayout,
    type WorkflowState,
    type WorkflowTransition,
} from '@repo/shared';

export const ENTRY_NODE_ID = '__entrada__';
export const STAGE_WIDTH = 200;
export const STAGE_HEIGHT = 84;
const ENTRY_WIDTH = 160;
const STEP = 300;
const BRANCH_GAP = 210;
const STACK = 130;
const ISLAND_Y = 430;

export type ChipKind = 'cancel' | 'close' | 'back' | 'jump';
export type Chip = { pair: string; label: string; title: string; kind: ChipKind };

export type StageNodeData = {
    state: WorkflowState;
    openOrders: number;
    highlight: 'none' | 'dim';
    chips: Chip[];
    onMain: boolean;
    onChip?: (pair: string) => void;
};
export type EntryNodeData = { highlight: 'none' | 'dim'; chips: Chip[]; onChip?: (pair: string) => void };
export type StageNode = Node<StageNodeData, 'stage'>;
export type EntryNode = Node<EntryNodeData, 'entry'>;
export type FlowNode = StageNode | EntryNode;

export type EdgeDisplay = 'track' | 'line' | 'chip';
export type ExitEdgeData = {
    indices: number[];
    transitions: WorkflowTransition[];
    status: 'none' | 'ok' | 'blocked' | 'dim';
    note?: string;
    hasReverse: boolean;
    showLabel: boolean;
    display: EdgeDisplay;
};
export type ExitEdge = Edge<ExitEdgeData, 'exit'>;

export const pairId = (transition: Pick<WorkflowTransition, 'from' | 'to'>) =>
    `${transition.from ?? ENTRY_NODE_ID}>${transition.to}`;

const isEnd = (state: WorkflowState | undefined) => state?.category === 'COMPLETED' || state?.category === 'CANCELLED';

export function isClosingExit(definition: WorkflowDefinition, transition: WorkflowTransition): boolean {
    const target = definition.states.find((state) => state.code === transition.to);
    const origin = definition.states.find((state) => state.code === transition.from);
    if (!target || !origin) return false;
    const fromRunning = origin.category === 'SCHEDULED' || origin.category === 'IN_PROGRESS';
    return isEnd(target) && !fromRunning;
}

function forwardPairs(definition: WorkflowDefinition): Array<[string, string]> {
    const category = new Map(definition.states.map((state) => [state.code, state.category]));
    const known = new Set(category.keys());
    const order = (code: string) => ORDER_STAGE_CATEGORY_ORDER.indexOf(category.get(code) ?? 'OPEN');
    const byOrder = (a: string, b: string) => order(a) - order(b) || a.localeCompare(b);
    const adjacency = new Map<string, string[]>();
    for (const transition of definition.transitions) {
        if (!known.has(transition.to) || transition.from === transition.to) continue;
        if (transition.from && isClosingExit(definition, transition)) continue;
        const from = transition.from ?? ENTRY_NODE_ID;
        const list = adjacency.get(from) ?? [];
        if (!list.includes(transition.to)) list.push(transition.to);
        adjacency.set(from, list);
    }
    const mark = new Map<string, 'open' | 'done'>();
    const back = new Set<string>();
    const visit = (id: string) => {
        mark.set(id, 'open');
        for (const next of [...(adjacency.get(id) ?? [])].sort(byOrder)) {
            const seen = mark.get(next);
            if (seen === 'open') back.add(`${id}>${next}`);
            else if (!seen) visit(next);
        }
        mark.set(id, 'done');
    };
    visit(ENTRY_NODE_ID);
    for (const code of [...known].sort(byOrder)) if (!mark.has(code)) visit(code);
    return [...adjacency].flatMap(([from, targets]) =>
        targets.filter((to) => !back.has(`${from}>${to}`)).map((to): [string, string] => [from, to]),
    );
}

function mainPath(definition: WorkflowDefinition): string[] {
    const states = new Map(definition.states.map((state) => [state.code, state]));
    const children = new Map<string, string[]>();
    for (const [from, to] of forwardPairs(definition)) children.set(from, [...(children.get(from) ?? []), to]);
    const own = (id: string) => {
        const state = states.get(id);
        if (!state || state.mainPath === false) return 0;
        if (state.mainPath === true) return 1001;
        return state.category === 'BLOCKED' || state.category === 'CANCELLED' ? 0 : 1;
    };
    const memo = new Map<string, { score: number; path: string[] }>();
    const best = (id: string): { score: number; path: string[] } => {
        const cached = memo.get(id);
        if (cached) return cached;
        const state = states.get(id);
        let tail = { score: state?.category === 'COMPLETED' && own(id) > 0 ? 100000 : 0, path: [] as string[] };
        for (const child of children.get(id) ?? []) {
            const candidate = best(child);
            if (candidate.score > tail.score) tail = candidate;
        }
        const result = { score: own(id) + tail.score, path: own(id) > 0 ? [id, ...tail.path] : tail.path };
        memo.set(id, result);
        return result;
    };
    const path = best(ENTRY_NODE_ID).path;
    for (const state of definition.states) {
        if (state.mainPath === true && !path.includes(state.code)) path.push(state.code);
    }
    return [ENTRY_NODE_ID, ...path];
}

export type FlowAnalysis = {
    main: string[];
    layout: WorkflowLayout;
    displays: Map<string, EdgeDisplay>;
    track: Array<{ from: string; to: string }>;
    chips: Map<string, Chip[]>;
};

export function pairLabel(transitions: readonly WorkflowTransition[]): string {
    return [...new Set(transitions.map((transition) => transition.label))].join(' / ');
}

function groupPairs(definition: WorkflowDefinition) {
    const groups = new Map<string, { from: string; to: string; indices: number[]; transitions: WorkflowTransition[] }>();
    definition.transitions.forEach((transition, index) => {
        const id = pairId(transition);
        const group = groups.get(id) ?? { from: transition.from ?? ENTRY_NODE_ID, to: transition.to, indices: [], transitions: [] };
        group.indices.push(index);
        group.transitions.push(transition);
        groups.set(id, group);
    });
    return groups;
}

export function analyzeFlow(definition: WorkflowDefinition): FlowAnalysis {
    const states = new Map(definition.states.map((state) => [state.code, state]));
    const main = mainPath(definition);
    const index = new Map(main.map((id, i) => [id, i]));
    const groups = groupPairs(definition);
    const displays = new Map<string, EdgeDisplay>();
    const track: Array<{ from: string; to: string }> = [];
    for (let i = 0; i + 1 < main.length; i++) {
        track.push({ from: main[i], to: main[i + 1] });
        const id = `${main[i]}>${main[i + 1]}`;
        if (groups.has(id)) displays.set(id, 'track');
    }

    const layout: WorkflowLayout = {};
    main.forEach((id, i) => {
        layout[id] =
            id === ENTRY_NODE_ID
                ? { x: STAGE_WIDTH - ENTRY_WIDTH, y: -STAGE_HEIGHT / 2 }
                : { x: i * STEP, y: -STAGE_HEIGHT / 2 };
    });

    const attach = new Map<string, number>();
    const rejoin = new Map<string, number>();
    const leftIslands: string[] = [];
    const rightIslands: string[] = [];
    const slots = new Map<string, string[]>();
    for (const state of definition.states) {
        if (index.has(state.code)) continue;
        const incoming = [...groups.values()]
            .filter((g) => g.to === state.code && index.has(g.from) && !g.transitions.every((t) => isClosingExit(definition, t)))
            .map((g) => index.get(g.from)!);
        const outgoing = [...groups.values()]
            .filter((g) => g.from === state.code && index.has(g.to) && !isEnd(states.get(g.to)))
            .map((g) => index.get(g.to)!);
        if (isEnd(state)) {
            rightIslands.push(state.code);
            continue;
        }
        if (incoming.length === 0) {
            leftIslands.push(state.code);
            continue;
        }
        const a = Math.min(...incoming);
        const later = outgoing.filter((i) => i > a);
        const r = later.length > 0 ? Math.min(...later) : outgoing.length > 0 ? Math.min(...outgoing) : null;
        attach.set(state.code, a);
        if (r !== null) rejoin.set(state.code, r);
        const slot = r !== null && r > a ? (a + r) / 2 : a + 0.5;
        const side = state.category === 'BLOCKED' ? 'top' : 'bottom';
        const key = `${side}|${slot}`;
        slots.set(key, [...(slots.get(key) ?? []), state.code]);
    }
    for (const [key, ids] of slots) {
        const [side, slot] = key.split('|');
        ids.forEach((id, i) => {
            const centerY = side === 'top' ? -BRANCH_GAP - i * STACK : BRANCH_GAP + i * STACK;
            layout[id] = { x: Math.round(Number(slot) * STEP), y: Math.round(centerY - STAGE_HEIGHT / 2) };
        });
    }
    const lowest = Math.max(BRANCH_GAP, ...[...slots].filter(([k]) => k.startsWith('bottom')).map(([, ids]) => BRANCH_GAP + (ids.length - 1) * STACK));
    const islandY = Math.max(ISLAND_Y, lowest + STACK * 1.6) - STAGE_HEIGHT / 2;
    leftIslands.forEach((id, i) => (layout[id] = { x: i * STEP, y: islandY }));
    const lastX = (main.length - 1) * STEP;
    rightIslands.forEach((id, i) => (layout[id] = { x: Math.max(lastX - i * STEP, (leftIslands.length + i) * STEP), y: islandY }));

    for (const [code, a] of attach) displays.set(`${main[a]}>${code}`, 'line');
    for (const [code, r] of rejoin) displays.set(`${code}>${main[r]}`, 'line');

    const chips = new Map<string, Chip[]>();
    for (const [id, group] of groups) {
        if (displays.has(id)) continue;
        displays.set(id, 'chip');
        const target = states.get(group.to);
        const fromIndex = index.get(group.from) ?? attach.get(group.from);
        const toIndex = index.get(group.to);
        const kind: ChipKind =
            target?.category === 'CANCELLED'
                ? 'cancel'
                : target?.category === 'COMPLETED'
                  ? 'close'
                  : toIndex !== undefined && fromIndex !== undefined && toIndex <= fromIndex
                    ? 'back'
                    : 'jump';
        const list = chips.get(group.from) ?? [];
        const actions = pairLabel(group.transitions);
        list.push({ pair: id, label: kind === 'back' ? actions : (target?.name ?? group.to), title: actions, kind });
        chips.set(group.from, list);
    }
    const rank: Record<ChipKind, number> = { jump: 0, back: 1, close: 2, cancel: 3 };
    for (const list of chips.values()) list.sort((a, b) => rank[a.kind] - rank[b.kind]);
    for (const [i, state] of definition.states.entries()) {
        layout[state.code] ??= { x: i * STEP, y: islandY + STACK };
    }
    return { main, layout, displays, track, chips };
}

export function autoLayout(definition: WorkflowDefinition): WorkflowLayout {
    return analyzeFlow(definition).layout;
}

export function toNodes(definition: WorkflowDefinition, ordersByState: Readonly<Record<string, number>>): FlowNode[] {
    const { layout, chips, main } = analyzeFlow(definition);
    return [
        {
            id: ENTRY_NODE_ID,
            type: 'entry',
            position: layout[ENTRY_NODE_ID] ?? { x: 0, y: 0 },
            data: { highlight: 'none', chips: chips.get(ENTRY_NODE_ID) ?? [] },
            deletable: false,
        },
        ...definition.states.map(
            (state): StageNode => ({
                id: state.code,
                type: 'stage',
                position: layout[state.code] ?? { x: 0, y: 0 },
                data: {
                    state,
                    openOrders: ordersByState[state.code] ?? 0,
                    highlight: 'none',
                    chips: chips.get(state.code) ?? [],
                    onMain: main.includes(state.code),
                },
            }),
        ),
    ];
}

export function toEdges(definition: WorkflowDefinition, analysis: FlowAnalysis): ExitEdge[] {
    const groups = groupPairs(definition);
    const edges: ExitEdge[] = [...groups].map(([id, group]): ExitEdge => ({
        id,
        type: 'exit',
        source: group.from,
        target: group.to,
        deletable: group.indices.length === 1,
        data: {
            indices: group.indices,
            transitions: group.transitions,
            status: 'none',
            hasReverse: groups.has(`${group.to}>${group.from}`),
            showLabel: true,
            display: analysis.displays.get(id) ?? 'chip',
        },
    }));
    for (const segment of analysis.track) {
        const id = `${segment.from}>${segment.to}`;
        if (groups.has(id)) continue;
        edges.push({
            id: `track:${id}`,
            type: 'exit',
            source: segment.from,
            target: segment.to,
            selectable: false,
            deletable: false,
            data: { indices: [], transitions: [], status: 'none', hasReverse: false, showLabel: false, display: 'track' },
        });
    }
    return edges;
}

export function layoutFromNodes(nodes: readonly FlowNode[]): WorkflowLayout {
    return Object.fromEntries(
        nodes.map((node) => [node.id, { x: Math.round(node.position.x), y: Math.round(node.position.y) }]),
    );
}

type Rect = { x: number; y: number; width: number; height: number };
type Side = 'left' | 'right' | 'top' | 'bottom';
const NORMAL: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };

function anchor(rect: Rect, side: Side): [number, number] {
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + Math.min(rect.height, STAGE_HEIGHT) / 2;
    if (side === 'left') return [rect.x, cy];
    if (side === 'right') return [rect.x + rect.width, cy];
    if (side === 'top') return [cx, rect.y];
    return [cx, rect.y + rect.height];
}

export function exitGeometry(
    source: Rect,
    target: Rect,
    hasReverse: boolean,
): { path: string; labelX: number; labelY: number } {
    const dx = target.x + target.width / 2 - (source.x + source.width / 2);
    const dy = target.y + target.height / 2 - (source.y + source.height / 2);
    const sameRow = Math.abs(dy) < Math.min(source.height, target.height) / 2;
    let sides: [Side, Side];
    let bend: number;
    if (sameRow && dx > 0 && dx < STEP * 1.5) {
        sides = ['right', 'left'];
        bend = Math.max(20, dx * 0.25);
    } else if (sameRow && dx > 0) {
        sides = ['top', 'top'];
        bend = Math.min(90, 40 + dx * 0.06);
    } else if (sameRow) {
        sides = ['bottom', 'bottom'];
        bend = Math.min(120, 40 + Math.abs(dx) * 0.08);
    } else if (Math.abs(dx) < (source.width + target.width) / 2) {
        sides = dy > 0 ? ['bottom', 'top'] : ['top', 'bottom'];
        bend = Math.max(30, Math.abs(dy) * 0.4);
    } else if (dx > 0) {
        sides = ['right', dy > 0 ? 'top' : 'bottom'];
        bend = Math.min(140, Math.max(40, Math.hypot(dx, dy) * 0.3));
    } else {
        sides = ['left', dy > 0 ? 'top' : 'bottom'];
        bend = Math.min(140, Math.max(40, Math.hypot(dx, dy) * 0.3));
    }
    let [sx, sy] = anchor(source, sides[0]);
    let [tx, ty] = anchor(target, sides[1]);
    if (hasReverse) {
        const length = Math.hypot(tx - sx, ty - sy) || 1;
        const px = (-(ty - sy) / length) * 9;
        const py = ((tx - sx) / length) * 9;
        sx += px;
        sy += py;
        tx += px;
        ty += py;
    }
    const [snx, sny] = NORMAL[sides[0]];
    const [tnx, tny] = NORMAL[sides[1]];
    const c1x = sx + snx * bend;
    const c1y = sy + sny * bend;
    const c2x = tx + tnx * bend;
    const c2y = ty + tny * bend;
    return {
        path: `M ${sx},${sy} C ${c1x},${c1y} ${c2x},${c2y} ${tx},${ty}`,
        labelX: (sx + 3 * c1x + 3 * c2x + tx) / 8,
        labelY: (sy + 3 * c1y + 3 * c2y + ty) / 8,
    };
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
