import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { asOrderStageTone } from '@repo/shared';
import { cn } from '@/lib/utils';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL } from '../lib/labels';
import { STAGE_HEIGHT, STAGE_WIDTH, type EntryNode, type StageNode as StageNodeType } from '../lib/graph';

const handleClass = '!size-2.5 !border-2 !border-background !bg-zinc-400';

export const StageNode = memo(function StageNode({ data, selected }: NodeProps<StageNodeType>) {
    const { state, openOrders, highlight } = data;
    const tone = orderStageToneClasses(asOrderStageTone(state.color));
    const requirements = state.requirements?.length ?? 0;
    const meta = [
        CATEGORY_LABEL[state.category],
        state.isInitial ? 'Inicial' : null,
        state.isFinal ? 'Final' : null,
        requirements > 0 ? `${requirements} ${requirements === 1 ? 'requisito' : 'requisitos'}` : null,
    ].filter(Boolean);
    return (
        <div
            style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT }}
            className={cn(
                'flex flex-col justify-center gap-0.5 rounded-[10px] border bg-card px-3 text-card-foreground transition-opacity',
                selected ? 'border-2 border-primary ring-4 ring-primary/15' : 'border-border',
                highlight === 'dim' && 'opacity-60',
            )}
        >
            <Handle type="target" position={Position.Left} className={handleClass} />
            <div className="flex items-center gap-2">
                <span className={cn('size-2 shrink-0 rounded-full', tone.dot)} />
                <span className="truncate text-sm font-semibold">{state.name}</span>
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
            <Handle type="source" position={Position.Right} className={handleClass} />
        </div>
    );
});

export const EntryNodeView = memo(function EntryNodeView({ data }: NodeProps<EntryNode>) {
    return (
        <div
            className={cn(
                'flex h-14 w-[140px] items-center gap-2 rounded-full border-[1.5px] border-dashed border-zinc-400 bg-background px-4 text-sm',
                data.highlight === 'dim' && 'opacity-60',
            )}
        >
            <span className="flex flex-col leading-tight">
                <span className="font-semibold">Entrada</span>
                <span className="text-xs text-muted-foreground">Al registrar</span>
            </span>
            <Handle type="source" position={Position.Right} className={handleClass} />
        </div>
    );
});
