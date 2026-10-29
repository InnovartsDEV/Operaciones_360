import { useMemo, useState, type DragEvent, type MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import {
    Check,
    ChevronRight,
    Folder,
    FolderOpen,
    GripVertical,
    Pencil,
    Plus,
    Trash2,
    type LucideIcon,
} from 'lucide-react';
import {
    deleteFolderNode,
    mergeLayout,
    moveNode,
    nodeId,
    renameFolderNode,
    resolveLayout,
    type SidebarFolderNode,
    type SidebarNode,
} from '../lib/sidebar-layout';
import { usePersistedSidebarLayout } from '../lib/user-preferences';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import {
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuSub,
    SidebarMenuSubItem,
    SidebarMenuSubButton,
    SidebarSeparator,
} from './ui/sidebar';

export type SidebarNavLink = { to: string; label: string; icon: LucideIcon; badge?: number };
export type SidebarNavGroup = { label: string; icon: LucideIcon; defaultOpen: boolean; items: SidebarNavLink[] };

type DropPosition = 'before' | 'after' | 'inside';

type Shared = {
    editMode: boolean;
    expanded: Record<string, boolean>;
    setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    defaultOpenByLabel: Map<string, boolean>;
    renamingId: string | null;
    renameValue: string;
    setRenameValue: (v: string) => void;
    startRename: (folderId: string, currentLabel: string, e: MouseEvent) => void;
    commitRename: () => void;
    cancelRename: () => void;
    onDeleteFolder: (folderId: string, e: MouseEvent) => void;
    itemsByKey: Map<string, SidebarNavLink>;
    pathname: string;
    dragId: string | null;
    dropTarget: { id: string; position: DropPosition } | null;
    onRowDragStart: (id: string) => (e: DragEvent) => void;
    onRowDragOver: (id: string, kind: SidebarNode['kind']) => (e: DragEvent<HTMLElement>) => void;
    onRowDrop: (id: string) => (e: DragEvent) => void;
    onRowDragEnd: () => void;
};

function dropIndicatorClass(pos: DropPosition | undefined) {
    if (pos === 'inside') return 'rounded-md bg-sidebar-accent outline-2 outline-dashed outline-sidebar-primary -outline-offset-2';
    if (pos === 'before') return 'rounded-t-none border-t-2 border-sidebar-primary';
    if (pos === 'after') return 'rounded-b-none border-b-2 border-sidebar-primary';
    return '';
}

/**
 * Renders one node at depth >= 1 (inside a `SidebarMenuSub`), recursing into
 * its own `SidebarMenuSub` when it's an expanded folder — nested folders
 * simply compound the built-in sub indent/guide-line, unlimited depth.
 */
function TreeNode({ node, shared }: { node: SidebarNode; shared: Shared }) {
    const id = nodeId(node);
    const isOver = shared.dropTarget?.id === id;
    const dragProps = {
        draggable: shared.editMode,
        onDragStart: shared.onRowDragStart(id),
        onDragOver: shared.onRowDragOver(id, node.kind),
        onDrop: shared.onRowDrop(id),
        onDragEnd: shared.onRowDragEnd,
    };

    if (node.kind === 'item') {
        const link = shared.itemsByKey.get(node.key);
        if (!link) return null;
        return (
            <SidebarMenuSubItem {...dragProps} className={cn(isOver && dropIndicatorClass(shared.dropTarget?.position))}>
                <SidebarMenuSubButton asChild isActive={shared.pathname.startsWith(link.to)}>
                    <Link to={link.to}>
                        {shared.editMode && <GripVertical className="size-3.5 cursor-grab text-muted-foreground" />}
                        <link.icon />
                        <span className="min-w-0 truncate">{link.label}</span>
                        {!!link.badge && <span className="ml-auto shrink-0 rounded-md bg-primary px-1.5 text-xs font-medium tabular-nums text-primary-foreground">{link.badge}</span>}
                    </Link>
                </SidebarMenuSubButton>
            </SidebarMenuSubItem>
        );
    }

    const folder = node;
    if (folder.children.length === 0 && !shared.editMode) return null;
    const open = shared.expanded[folder.id] ?? shared.defaultOpenByLabel.get(folder.label) ?? true;

    return (
        <SidebarMenuSubItem {...dragProps} className={cn(isOver && dropIndicatorClass(shared.dropTarget?.position))}>
            <Collapsible open={open} onOpenChange={(next) => shared.setExpanded((e) => ({ ...e, [folder.id]: next }))}>
                {shared.renamingId === folder.id ? (
                    <RenameField shared={shared} />
                ) : (
                    <CollapsibleTrigger asChild>
                        <SidebarMenuSubButton role="button" tabIndex={0}>
                            {shared.editMode && <GripVertical className="size-3.5 cursor-grab text-muted-foreground" />}
                            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
                            {open ? <FolderOpen className="size-3.5" /> : <Folder className="size-3.5" />}
                            <span className="truncate">{folder.label}</span>
                            {shared.editMode && <FolderActions folder={folder} shared={shared} />}
                        </SidebarMenuSubButton>
                    </CollapsibleTrigger>
                )}
                <CollapsibleContent>
                    <SidebarMenuSub>
                        {folder.children.map((child) => (
                            <TreeNode key={nodeId(child)} node={child} shared={shared} />
                        ))}
                        {folder.children.length === 0 && shared.editMode && (
                            <p className="px-2 py-1 text-[11px] text-muted-foreground">Arrastra elementos aquí</p>
                        )}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </Collapsible>
        </SidebarMenuSubItem>
    );
}

function RenameField({ shared }: { shared: Shared }) {
    return (
        <div className="flex items-center gap-1 py-1 pl-1">
            <Input
                autoFocus
                value={shared.renameValue}
                onChange={(e) => shared.setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') shared.commitRename();
                    if (e.key === 'Escape') shared.cancelRename();
                }}
                onBlur={shared.commitRename}
                className="h-7"
            />
        </div>
    );
}

function FolderActions({ folder, shared }: { folder: SidebarFolderNode; shared: Shared }) {
    return (
        <span className="ml-auto flex items-center gap-1">
            <button
                type="button"
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                onClick={(e) => shared.startRename(folder.id, folder.label, e)}
            >
                <Pencil className="size-3.5" />
            </button>
            <button
                type="button"
                className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                onClick={(e) => shared.onDeleteFolder(folder.id, e)}
            >
                <Trash2 className="size-3.5" />
            </button>
        </span>
    );
}

/**
 * Keyed by `${organizationId}-${userId}` from AppLayout so switching org or
 * user remounts this component — that's how `rawLayout`/`expanded` re-seed
 * from storage without needing an effect that calls setState on prop change.
 */
export function SidebarTree({ groups, pinned, pathname, canCustomize, userId }: {
    groups: SidebarNavGroup[];
    pinned: SidebarNavLink[];
    pathname: string;
    canCustomize: boolean;
    userId: string;
}) {
    // Seeded from localStorage at mount, replaced by the server copy once
    // `GET /api/me/preferences` resolves; every edit writes through to both.
    // Kept in sync with live permission/org changes by deriving `layout` below.
    const { layout: rawLayout, save } = usePersistedSidebarLayout(userId, () =>
        resolveLayout(userId, groups),
    );
    const layout = useMemo(() => mergeLayout(rawLayout, groups), [rawLayout, groups]);

    const defaultOpenByLabel = useMemo(() => new Map(groups.map((g) => [g.label, g.defaultOpen])), [groups]);

    // Seeded once at mount: the folder holding the initially-active route starts
    // open (mirrors the previous uncontrolled `defaultOpen` behavior); any folder
    // not yet in this map falls back to its default openness at render time.
    const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
        function findActiveFolderId(nodes: SidebarNode[]): string | null {
            for (const node of nodes) {
                if (node.kind !== 'folder') continue;
                if (node.children.some((c) => c.kind === 'item' && pathname.startsWith(c.key))) return node.id;
                const nested = findActiveFolderId(node.children);
                if (nested) return nested;
            }
            return null;
        }
        const activeId = findActiveFolderId(layout.nodes);
        return activeId ? { [activeId]: true } : {};
    });

    const [editMode, setEditMode] = useState(false);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [dragId, setDragId] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<{ id: string; position: DropPosition } | null>(null);
    const [folderCounter, setFolderCounter] = useState(1);

    const itemsByKey = useMemo(() => {
        const map = new Map<string, SidebarNavLink>();
        groups.forEach((g) => g.items.forEach((i) => map.set(i.to, i)));
        return map;
    }, [groups]);

    function persist(nodes: SidebarNode[]) {
        save({ nodes });
    }

    function toggleEdit() {
        setEditMode((v) => !v);
        setDragId(null);
        setDropTarget(null);
        setRenamingId(null);
    }

    function addFolder() {
        const id = `custom-${Date.now()}`;
        persist([...layout.nodes, { kind: 'folder', id, label: `Nueva subdivisión ${folderCounter}`, children: [] }]);
        setFolderCounter((n) => n + 1);
        setExpanded((e) => ({ ...e, [id]: true }));
    }

    function onDeleteFolder(folderId: string, e: MouseEvent) {
        e.stopPropagation();
        persist(deleteFolderNode(layout.nodes, folderId));
    }

    function startRename(folderId: string, currentLabel: string, e: MouseEvent) {
        e.stopPropagation();
        setRenamingId(folderId);
        setRenameValue(currentLabel);
    }

    function commitRename() {
        if (!renamingId) return;
        const label = renameValue.trim();
        if (label) persist(renameFolderNode(layout.nodes, renamingId, label));
        setRenamingId(null);
    }

    function cancelRename() {
        setRenamingId(null);
    }

    function onRowDragStart(id: string) {
        return (e: DragEvent) => {
            e.stopPropagation();
            e.dataTransfer.effectAllowed = 'move';
            setDragId(id);
        };
    }

    function onRowDragOver(id: string, kind: SidebarNode['kind']) {
        return (e: DragEvent<HTMLElement>) => {
            if (!dragId || dragId === id) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientY - rect.top) / rect.height;
            const position: DropPosition =
                kind === 'folder' && ratio > 0.25 && ratio < 0.75 ? 'inside' : ratio <= 0.5 ? 'before' : 'after';
            setDropTarget((prev) => (prev?.id === id && prev.position === position ? prev : { id, position }));
        };
    }

    function onRowDrop(id: string) {
        return (e: DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (dragId && dropTarget && dropTarget.id === id) {
                persist(moveNode(layout.nodes, dragId, dropTarget.id, dropTarget.position));
            }
            onRowDragEnd();
        };
    }

    function onRowDragEnd() {
        setDragId(null);
        setDropTarget(null);
    }

    const shared: Shared = {
        editMode,
        expanded,
        setExpanded,
        defaultOpenByLabel,
        renamingId,
        renameValue,
        setRenameValue,
        startRename,
        commitRename,
        cancelRename,
        onDeleteFolder,
        itemsByKey,
        pathname,
        dragId,
        dropTarget,
        onRowDragStart,
        onRowDragOver,
        onRowDrop,
        onRowDragEnd,
    };

    return (
        <>
            {pinned.length > 0 && (
                <>
                    <SidebarMenu>
                        {pinned.map((link) => (
                            <SidebarMenuItem key={link.to}>
                                <SidebarMenuButton
                                    asChild
                                    isActive={pathname.startsWith(link.to)}
                                    tooltip={link.label}
                                >
                                    <Link to={link.to}>
                                        <link.icon />
                                        <span>{link.label}</span>
                                    </Link>
                                </SidebarMenuButton>
                                {!!link.badge && (
                                    <SidebarMenuBadge className="bg-primary text-primary-foreground">
                                        {link.badge}
                                    </SidebarMenuBadge>
                                )}
                            </SidebarMenuItem>
                        ))}
                    </SidebarMenu>
                    <SidebarSeparator className="my-2" />
                </>
            )}

            {canCustomize && (
                <div className="px-2 pt-2 pb-1 group-data-[collapsible=icon]:hidden">
                    <Button
                        type="button"
                        variant={editMode ? 'outline' : 'ghost'}
                        size="sm"
                        className={cn('h-7 w-full justify-start gap-2 text-xs', editMode && 'border-primary')}
                        onClick={toggleEdit}
                    >
                        {editMode ? <Check className="text-primary" /> : <Pencil />}
                        {editMode ? 'Listo' : 'Personalizar'}
                    </Button>
                    {editMode && (
                        <p className="mt-1.5 px-1 text-[11px] leading-snug text-muted-foreground">
                            Arrastra elementos y subdivisiones. Soltar en medio de una subdivisión la anida adentro;
                            soltar arriba o abajo de una fila la reordena.
                        </p>
                    )}
                </div>
            )}

            <SidebarMenu>
                {layout.nodes.map((node) => {
                    const id = nodeId(node);
                    const isOver = dropTarget?.id === id;
                    const rowClassName = cn(isOver && dropIndicatorClass(dropTarget?.position));
                    const dragProps = {
                        draggable: editMode,
                        onDragStart: onRowDragStart(id),
                        onDragOver: onRowDragOver(id, node.kind),
                        onDrop: onRowDrop(id),
                        onDragEnd: onRowDragEnd,
                    };

                    if (node.kind === 'item') {
                        const link = itemsByKey.get(node.key);
                        if (!link) return null;
                        return (
                            <SidebarMenuItem key={id} {...dragProps} className={rowClassName}>
                                <SidebarMenuButton asChild isActive={pathname.startsWith(link.to)} tooltip={link.label}>
                                    <Link to={link.to}>
                                        {editMode && <GripVertical className="cursor-grab text-muted-foreground" />}
                                        <link.icon />
                                        <span>{link.label}</span>
                                    </Link>
                                </SidebarMenuButton>
                                {!!link.badge && <SidebarMenuBadge className="bg-primary text-primary-foreground">{link.badge}</SidebarMenuBadge>}
                            </SidebarMenuItem>
                        );
                    }

                    const folder = node;
                    if (folder.children.length === 0 && !editMode) return null;
                    const open = expanded[folder.id] ?? defaultOpenByLabel.get(folder.label) ?? true;

                    return (
                        <SidebarMenuItem key={id} {...dragProps} className={rowClassName}>
                            <Collapsible open={open} onOpenChange={(next) => setExpanded((e) => ({ ...e, [folder.id]: next }))}>
                                {renamingId === folder.id ? (
                                    <RenameField shared={shared} />
                                ) : (
                                    <CollapsibleTrigger asChild>
                                        <SidebarMenuButton tooltip={folder.label}>
                                            {editMode && <GripVertical className="cursor-grab text-muted-foreground" />}
                                            <ChevronRight className={cn('transition-transform', open && 'rotate-90')} />
                                            {open ? <FolderOpen /> : <Folder />}
                                            <span className="truncate">{folder.label}</span>
                                            {editMode && <FolderActions folder={folder} shared={shared} />}
                                        </SidebarMenuButton>
                                    </CollapsibleTrigger>
                                )}
                                <CollapsibleContent>
                                    <SidebarMenuSub>
                                        {folder.children.map((child) => (
                                            <TreeNode key={nodeId(child)} node={child} shared={shared} />
                                        ))}
                                        {folder.children.length === 0 && editMode && (
                                            <p className="px-2 py-1 text-[11px] text-muted-foreground">Arrastra elementos aquí</p>
                                        )}
                                    </SidebarMenuSub>
                                </CollapsibleContent>
                            </Collapsible>
                        </SidebarMenuItem>
                    );
                })}
            </SidebarMenu>

            {editMode && (
                <div className="px-2 pb-2 group-data-[collapsible=icon]:hidden">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 w-full gap-2 border-dashed text-xs text-muted-foreground"
                        onClick={addFolder}
                    >
                        <Plus />
                        Nueva subdivisión
                    </Button>
                </div>
            )}
        </>
    );
}
