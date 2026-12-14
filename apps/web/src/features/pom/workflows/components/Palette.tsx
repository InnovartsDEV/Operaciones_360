import { GripVertical } from 'lucide-react';
import { ExitChips } from './StageNode';
import { WORKFLOW_STATE_CATEGORIES, type WorkflowStateCategory } from '@repo/shared';
import { cn } from '@/lib/utils';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL, CATEGORY_TONE, EDGE_COLOR } from '../lib/labels';

export const PALETTE_MIME = 'application/x-workflow-category';

export function Palette({ onAdd }: { onAdd: (category: WorkflowStateCategory) => void }) {
    return (
        <aside aria-label="Paleta" className="flex w-[184px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-border bg-card p-4">
            <h2 className="text-[13px] font-semibold">Etapas</h2>
            <p className="text-xs text-muted-foreground">
                Haz clic en una categoría para crear una etapa. Se acomoda sola: únela con otra etapa arrastrando desde su punto derecho.
            </p>
            <ul className="flex flex-col gap-1.5">
                {WORKFLOW_STATE_CATEGORIES.map((category) => (
                    <li key={category}>
                        <button
                            type="button"
                            draggable
                            onDragStart={(event) => {
                                event.dataTransfer.setData(PALETTE_MIME, category);
                                event.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => onAdd(category)}
                            className="flex h-9 w-full cursor-grab items-center gap-2.5 rounded-lg border border-border bg-background px-2.5 text-[13px] hover:bg-muted active:cursor-grabbing"
                        >
                            <GripVertical aria-hidden className="size-3.5 text-muted-foreground" />
                            <span className={cn('size-2 rounded-full', orderStageToneClasses(CATEGORY_TONE[category]).dot)} />
                            {CATEGORY_LABEL[category]}
                        </button>
                    </li>
                ))}
            </ul>
        </aside>
    );
}

export function Legend() {
    const line = (color: string, width: number, dashed: boolean) => (
        <svg aria-hidden width="22" height="6" viewBox="0 0 22 6">
            <path d="M1 3h20" stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 4' : undefined} />
        </svg>
    );
    return (
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-border bg-card/95 px-3 py-1.5 text-xs text-foreground/80 shadow-xs">
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.track, 4, false)}Camino principal</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.MANUAL, 2, false)}Desvío por una persona</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.SYSTEM, 2, true)}Desvío del sistema</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.CLIENT, 2, false)}Lo decide el cliente</li>
            <li className="flex items-center gap-1.5">
                <ExitChips
                    chips={[
                        { pair: 'a', label: 'Saltar', title: '', kind: 'jump' },
                        { pair: 'b', label: 'Volver', title: '', kind: 'back' },
                        { pair: 'c', label: 'Cerrar', title: '', kind: 'close' },
                        { pair: 'd', label: 'Rechazar', title: '', kind: 'cancel' },
                    ]}
                />
                Otras salidas: clic para verlas
            </li>
        </ul>
    );
}
