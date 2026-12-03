import type {
    SidebarFolderNode,
    SidebarItemNode,
    SidebarLayout,
    SidebarNode,
} from '@repo/shared';

export type { SidebarFolderNode, SidebarItemNode, SidebarLayout, SidebarNode };

type LayoutSourceGroup = { label: string; items: { to: string }[] };

const STORAGE_PREFIX = 'sidebar-layout:v2:';

const RENAMED_KEYS: Record<string, string> = { '/waste-types': '/items', '/waste-requests': '/orders' };

export function nodeId(node: SidebarNode): string {
    return node.kind === 'item' ? node.key : node.id;
}

function slugify(label: string) {
    return (
        label
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || 'grupo'
    );
}

export function buildDefaultLayout(groups: LayoutSourceGroup[]): SidebarLayout {
    return {
        nodes: groups
            .map((group): SidebarFolderNode => ({
                kind: 'folder',
                id: slugify(group.label),
                label: group.label,
                children: group.items.map((item): SidebarItemNode => ({ kind: 'item', key: item.to })),
            })),
    };
}

function readStorage(userId: string): SidebarLayout | null {
    try {
        const raw = localStorage.getItem(STORAGE_PREFIX + userId);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SidebarLayout;
        if (!parsed || !Array.isArray(parsed.nodes)) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeStorage(userId: string, layout: SidebarLayout) {
    try {
        localStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(layout));
    } catch {
        // localStorage unavailable (private mode / quota) — customization just won't persist
    }
}

function collectItemKeys(nodes: SidebarNode[]): string[] {
    const keys: string[] = [];
    for (const node of nodes) {
        if (node.kind === 'item') keys.push(node.key);
        else keys.push(...collectItemKeys(node.children));
    }
    return keys;
}

function filterVisible(nodes: SidebarNode[], visibleKeys: Set<string>): SidebarNode[] {
    const out: SidebarNode[] = [];
    for (const node of nodes) {
        if (node.kind === 'item') {
            const key = RENAMED_KEYS[node.key] ?? node.key;
            if (visibleKeys.has(key)) out.push(key === node.key ? node : { ...node, key });
        } else {
            out.push({ ...node, children: filterVisible(node.children, visibleKeys) });
        }
    }
    return out;
}

/**
 * Drops item keys the given groups no longer make visible, and appends any
 * visible key missing anywhere in the tree into the top-level folder its
 * default grouping suggests (creating that folder if it isn't present).
 * Pure and idempotent — safe to call on every render as `groups` (permissions,
 * org) changes, regardless of how deep the user has nested things.
 */
export function mergeLayout(layout: SidebarLayout, groups: LayoutSourceGroup[]): SidebarLayout {
    const defaultLayout = buildDefaultLayout(groups);
    const visibleKeys = new Set(groups.flatMap((group) => group.items.map((item) => item.to)));

    let nodes = filterVisible(layout.nodes, visibleKeys);
    const placed = new Set(collectItemKeys(nodes));

    for (const defaultFolder of defaultLayout.nodes as SidebarFolderNode[]) {
        const missing = defaultFolder.children.filter(
            (child): child is SidebarItemNode => child.kind === 'item' && !placed.has(child.key),
        );
        const targetIdx = nodes.findIndex((n) => n.kind === 'folder' && n.id === defaultFolder.id);
        const addEmptyPlaceholder = defaultFolder.children.length === 0 && targetIdx < 0;
        if (missing.length === 0 && !addEmptyPlaceholder) continue;
        if (targetIdx >= 0) {
            const target = nodes[targetIdx] as SidebarFolderNode;
            nodes = [
                ...nodes.slice(0, targetIdx),
                { ...target, children: [...target.children, ...missing] },
                ...nodes.slice(targetIdx + 1),
            ];
        } else {
            nodes = [...nodes, { ...defaultFolder, children: missing }];
        }
        missing.forEach((child) => placed.add(child.key));
    }

    return { nodes: nodes.length > 0 ? nodes : defaultLayout.nodes };
}

export function resolveLayout(userId: string, groups: LayoutSourceGroup[]): SidebarLayout {
    const stored = readStorage(userId);
    return mergeLayout(stored ?? buildDefaultLayout(groups), groups);
}

export function findFolder(nodes: SidebarNode[], folderId: string): SidebarFolderNode | null {
    for (const node of nodes) {
        if (node.kind !== 'folder') continue;
        if (node.id === folderId) return node;
        const found = findFolder(node.children, folderId);
        if (found) return found;
    }
    return null;
}

function isDescendant(folder: SidebarFolderNode, id: string): boolean {
    for (const child of folder.children) {
        if (nodeId(child) === id) return true;
        if (child.kind === 'folder' && isDescendant(child, id)) return true;
    }
    return false;
}

function removeNode(nodes: SidebarNode[], id: string): { nodes: SidebarNode[]; removed: SidebarNode | null } {
    let removed: SidebarNode | null = null;
    function walk(list: SidebarNode[]): SidebarNode[] {
        const out: SidebarNode[] = [];
        for (const node of list) {
            if (!removed && nodeId(node) === id) {
                removed = node;
                continue;
            }
            out.push(node.kind === 'folder' ? { ...node, children: walk(node.children) } : node);
        }
        return out;
    }
    return { nodes: walk(nodes), removed };
}

function insertRelative(
    nodes: SidebarNode[],
    targetId: string,
    node: SidebarNode,
    position: 'before' | 'after',
): SidebarNode[] {
    const idx = nodes.findIndex((n) => nodeId(n) === targetId);
    if (idx >= 0) {
        const out = [...nodes];
        out.splice(position === 'before' ? idx : idx + 1, 0, node);
        return out;
    }
    return nodes.map((n) => (n.kind === 'folder' ? { ...n, children: insertRelative(n.children, targetId, node, position) } : n));
}

function insertInside(nodes: SidebarNode[], folderId: string, node: SidebarNode): SidebarNode[] {
    return nodes.map((n) => {
        if (n.kind !== 'folder') return n;
        if (n.id === folderId) return { ...n, children: [...n.children, node] };
        return { ...n, children: insertInside(n.children, folderId, node) };
    });
}

/**
 * Moves the node identified by `dragId` to sit before/after `targetId` (as a
 * sibling, wherever that target currently lives) or inside it (only valid
 * when the target is a folder — nests dragId as its last child). Refuses to
 * drop a folder into itself or into one of its own descendants.
 */
export function moveNode(
    nodes: SidebarNode[],
    dragId: string,
    targetId: string,
    position: 'before' | 'after' | 'inside',
): SidebarNode[] {
    if (dragId === targetId) return nodes;
    const { nodes: withoutDragged, removed } = removeNode(nodes, dragId);
    if (!removed) return nodes;
    if (removed.kind === 'folder' && isDescendant(removed, targetId)) return nodes;
    if (position === 'inside') return insertInside(withoutDragged, targetId, removed);
    return insertRelative(withoutDragged, targetId, removed, position);
}

/** Deletes a folder, promoting its children to the level it was removed from. */
export function deleteFolderNode(nodes: SidebarNode[], folderId: string): SidebarNode[] {
    const out: SidebarNode[] = [];
    for (const node of nodes) {
        if (node.kind === 'folder' && node.id === folderId) {
            out.push(...node.children);
            continue;
        }
        out.push(node.kind === 'folder' ? { ...node, children: deleteFolderNode(node.children, folderId) } : node);
    }
    return out;
}

export function renameFolderNode(nodes: SidebarNode[], folderId: string, label: string): SidebarNode[] {
    return nodes.map((node) => {
        if (node.kind !== 'folder') return node;
        if (node.id === folderId) return { ...node, label };
        return { ...node, children: renameFolderNode(node.children, folderId, label) };
    });
}
