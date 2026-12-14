import { GripVertical } from 'lucide-react';
import { WORKFLOW_STATE_CATEGORIES, type WorkflowStateCategory } from '@repo/shared';
import { cn } from '@/lib/utils';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL, CATEGORY_TONE, EDGE_COLOR } from '../lib/labels';

export const PALETTE_MIME = 'application/x-workflow-category';

export function Palette({ readOnly, onAdd }: { readOnly: boolean; onAdd: (category: WorkflowStateCategory) => void }) {
    return (
        <aside aria-label="Paleta" className="flex w-[200px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-border bg-card p-4">
            <h2 className="text-[13px] font-semibold">Etapas</h2>
            <p className="text-xs text-muted-foreground">
                {readOnly ? 'Crea un borrador para editar.' : 'Arrastra una categoría al lienzo o haz clic para crear una etapa.'}
            </p>
            <ul className="flex flex-col gap-1.5">
                {WORKFLOW_STATE_CATEGORIES.map((category) => (
                    <li key={category}>
                        <button
                            type="button"
                            disabled={readOnly}
                            draggable={!readOnly}
                            onDragStart={(event) => {
                                event.dataTransfer.setData(PALETTE_MIME, category);
                                event.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => onAdd(category)}
                            className={cn(
                                'flex h-9 w-full items-center gap-2.5 rounded-lg border border-border bg-background px-2.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-50',
                                !readOnly && 'cursor-grab hover:bg-muted active:cursor-grabbing',
                            )}
                        >
                            <GripVertical aria-hidden className="size-3.5 text-muted-foreground" />
                            <span className={cn('size-2 rounded-full', orderStageToneClasses(CATEGORY_TONE[category]).dot)} />
                            {CATEGORY_LABEL[category]}
                        </button>
                    </li>
                ))}
            </ul>
            <h2 className="mt-3 text-[13px] font-semibold">Leyenda</h2>
            <ul className="flex flex-col gap-2 text-xs text-foreground/80">
                {(
                    [
                        ['Persona', EDGE_COLOR.MANUAL, false],
                        ['Cliente (portal)', EDGE_COLOR.CLIENT, false],
                        ['Sistema', EDGE_COLOR.SYSTEM, true],
                    ] as const
                ).map(([label, color, dashed]) => (
                    <li key={label} className="flex items-center gap-2">
                        <svg aria-hidden width="28" height="6" viewBox="0 0 28 6">
                            <path d="M1 3h26" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '6 5' : undefined} />
                        </svg>
                        {label}
                    </li>
                ))}
            </ul>
        </aside>
    );
}
