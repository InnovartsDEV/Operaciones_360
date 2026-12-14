import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ArrowUpRight, CircleCheck, CircleX, Undo2 } from 'lucide-react';
import { asOrderStageTone } from '@repo/shared';
import { cn } from '@/lib/utils';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL } from '../lib/labels';
import { STAGE_WIDTH, type Chip, type ChipKind, type EntryNode, type StageNode as StageNodeType } from '../lib/graph';

const handleClass = '!size-2.5 !border-2 !border-background !bg-zinc-400';

const CHIP_STYLE: Record<ChipKind, string> = {
    jump: 'bg-green-50 text-green-800 hover:bg-green-100 dark:bg-green-950 dark:text-green-300',
    back: 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300',
    close: 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300',
    cancel: 'bg-rose-50 text-rose-800 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-300',
};

const CHIP_ICON: Record<ChipKind, typeof ArrowUpRight> = {
    jump: ArrowUpRight,
    back: Undo2,
    close: CircleCheck,
    cancel: CircleX,
};

export function ExitChips({ chips, onChip }: { chips: readonly Chip[]; onChip?: (pair: string) => void }) {
    if (chips.length === 0) return null;
    return (
        <div className="flex flex-wrap gap-1">
            {chips.map((chip) => {
                const Icon = CHIP_ICON[chip.kind];
                return (
                    <button
                        key={chip.pair}
                        type="button"
                        title={chip.title}
                        onClick={(event) => {
                            event.stopPropagation();
                            onChip?.(chip.pair);
                        }}
                        className={cn(
                            'nodrag nopan inline-flex h-5 max-w-full items-center gap-1 rounded-full px-1.5 text-[11px] leading-none',
                            CHIP_STYLE[chip.kind],
                        )}
                    >
                        <Icon aria-hidden className="size-3 shrink-0" />
                        <span className="truncate">{chip.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

export const StageNode = memo(function StageNode({ data, selected }: NodeProps<StageNodeType>) {
    const { state, openOrders, highlight, chips, onChip, onMain } = data;
    const tone = orderStageToneClasses(asOrderStageTone(state.color));
    const requirements = state.requirements?.length ?? 0;
    const meta = [
        CATEGORY_LABEL[state.category],
        state.isFinal ? 'Final' : null,
        requirements > 0 ? `${requirements} ${requirements === 1 ? 'requisito' : 'requisitos'}` : null,
    ].filter(Boolean);
    return (
        <div
            style={{ width: STAGE_WIDTH }}
            className={cn(
                'flex min-h-[84px] flex-col gap-1.5 rounded-xl border bg-card px-3 py-2.5 text-card-foreground shadow-xs transition-opacity',
                selected ? 'border-2 border-primary ring-4 ring-primary/15' : onMain ? 'border-zinc-300 dark:border-zinc-600' : 'border-border',
                highlight === 'dim' && 'opacity-35',
            )}
        >
            <Handle type="target" position={Position.Left} className={handleClass} />
            <div className="flex items-start gap-2">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', tone.dot)} />
                <span title={state.name} className="line-clamp-2 text-sm leading-[18px] font-semibold">
                    {state.name}
                </span>
                {openOrders > 0 && (
                    <span
                        title={`${openOrders} solicitudes abiertas en esta etapa`}
                        className="ml-auto rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground"
                    >
                        {openOrders}
                    </span>
                )}
            </div>
            <span className="truncate text-xs text-muted-foreground">{meta.join(' · ')}</span>
            <ExitChips chips={chips} onChip={onChip} />
            <Handle type="source" position={Position.Right} className={handleClass} />
        </div>
    );
});

export const EntryNodeView = memo(function EntryNodeView({ data }: NodeProps<EntryNode>) {
    return (
        <div
            className={cn(
                'flex w-40 flex-col gap-1.5 rounded-2xl border-[1.5px] border-dashed border-zinc-400 bg-background px-3.5 py-2.5 text-sm',
                data.highlight === 'dim' && 'opacity-35',
            )}
        >
            <span className="flex flex-col leading-tight">
                <span className="font-semibold">Entrada</span>
                <span className="text-xs text-muted-foreground">Al registrar</span>
            </span>
            <ExitChips chips={data.chips} onChip={data.onChip} />
            <Handle type="source" position={Position.Right} className={handleClass} />
        </div>
    );
});
