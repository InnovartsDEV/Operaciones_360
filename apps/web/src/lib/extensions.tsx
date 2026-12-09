import { Suspense, lazy, useState, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Client, DisposalSite, OrganizationModuleCode } from '@repo/shared';
import type { RowAction } from '../components/row-actions';
import { usePermissions } from './permissions';

export type RowActionDialogProps<T> = { target: T | null; onClose: () => void };

export type RowActionExtension<T> = {
    id: string;
    order: number;
    module?: OrganizationModuleCode;
    permission?: [resource: string, action: string];
    label: string;
    icon: LucideIcon;
    Dialog: LazyExoticComponent<ComponentType<RowActionDialogProps<T>>>;
};

export function lazyRowActionDialog<T>(load: () => Promise<ComponentType<RowActionDialogProps<T>>>) {
    return lazy(() => load().then((component) => ({ default: component })));
}

export type ExtensionPoints = {
    'clients.row-actions': RowActionExtension<Client>;
    'disposal-sites.row-actions': RowActionExtension<DisposalSite>;
};

export type ExtensionPoint = keyof ExtensionPoints;

const registry: { [P in ExtensionPoint]?: ExtensionPoints[P][] } = {};

export function extensionPoint<P extends ExtensionPoint>(point: P) {
    return {
        register(extension: ExtensionPoints[P]) {
            const list = (registry[point] ?? []) as ExtensionPoints[P][];
            if (list.some((item) => item.id === extension.id)) return;
            registry[point] = [...list, extension].sort((a, b) => a.order - b.order) as (typeof registry)[P];
        },
    };
}

export function useExtensions<P extends ExtensionPoint>(point: P): ExtensionPoints[P][] {
    const { can, hasModule } = usePermissions();
    const list = (registry[point] ?? []) as ExtensionPoints[P][];
    return list.filter(
        (item) =>
            (!item.module || hasModule(item.module)) &&
            (!item.permission || can(item.permission[0], item.permission[1])),
    );
}

export type OrderedRowAction = RowAction & { order: number };

export function sortRowActions(items: OrderedRowAction[]): RowAction[] {
    return [...items].sort((a, b) => a.order - b.order);
}

type RowActionPoint = {
    [P in ExtensionPoint]: ExtensionPoints[P] extends { label: string; Dialog: unknown } ? P : never;
}[ExtensionPoint];

type TargetOf<P extends RowActionPoint> = ExtensionPoints[P] extends RowActionExtension<infer T> ? T : never;

export function useRowActionExtensions<P extends RowActionPoint>(
    point: P,
): { actionsFor: (row: TargetOf<P>) => OrderedRowAction[]; dialogs: ReactNode } {
    const extensions = useExtensions(point) as RowActionExtension<TargetOf<P>>[];
    const [active, setActive] = useState<{ id: string; target: TargetOf<P> } | null>(null);
    const actionsFor = (row: TargetOf<P>) =>
        extensions.map((item) => ({
            order: item.order,
            label: item.label,
            icon: item.icon,
            onSelect: () => setActive({ id: item.id, target: row }),
        }));
    const dialogs = extensions.map((item) => (
        <Suspense key={item.id} fallback={null}>
            <item.Dialog target={active?.id === item.id ? active.target : null} onClose={() => setActive(null)} />
        </Suspense>
    ));
    return { actionsFor, dialogs };
}
