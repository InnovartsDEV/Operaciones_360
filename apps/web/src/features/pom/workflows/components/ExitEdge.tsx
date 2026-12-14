import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { EDGE_COLOR } from '../lib/labels';
import type { ExitEdge as ExitEdgeType } from '../lib/graph';

export const ExitEdge = memo(function ExitEdge({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerEnd,
    data,
    selected,
}: EdgeProps<ExitEdgeType>) {
    const [path, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        borderRadius: 12,
        offset: 24,
    });
    const transition = data?.transition;
    const status = data?.status ?? 'none';
    const trigger = transition?.trigger ?? 'MANUAL';
    const color =
        status === 'ok' ? EDGE_COLOR.ok : status === 'blocked' ? EDGE_COLOR.blocked : selected ? '#055114' : EDGE_COLOR[trigger];
    const dashed = trigger === 'SYSTEM' || status === 'blocked';
    return (
        <>
            <BaseEdge
                id={id}
                path={path}
                markerEnd={markerEnd}
                style={{
                    stroke: color,
                    strokeWidth: selected ? 2.5 : 2,
                    strokeDasharray: dashed ? '6 5' : undefined,
                    opacity: status === 'dim' ? 0.45 : 1,
                }}
            />
            <EdgeLabelRenderer>
                <div
                    className={cn(
                        'nodrag nopan pointer-events-auto absolute max-w-44 truncate rounded-md border bg-background px-1.5 py-0.5 text-[11px] leading-4',
                        selected ? 'border-primary text-foreground' : 'border-border text-muted-foreground',
                        status === 'ok' && 'border-green-600/40 text-green-800 dark:text-green-300',
                        status === 'blocked' && 'border-amber-500/50 text-amber-800 dark:text-amber-300',
                        status === 'dim' && 'opacity-50',
                    )}
                    style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
                    title={data?.note ?? transition?.label}
                >
                    {trigger === 'CLIENT' && <span aria-hidden>● </span>}
                    {transition?.label}
                    {transition && transition.priority > 1 ? ` · ${transition.priority}` : ''}
                    {data?.note ? ` · ${data.note}` : ''}
                </div>
            </EdgeLabelRenderer>
        </>
    );
});
