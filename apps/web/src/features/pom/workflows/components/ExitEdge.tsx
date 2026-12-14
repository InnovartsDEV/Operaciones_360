import { memo } from 'react';
import { Mail } from 'lucide-react';
import { BaseEdge, EdgeLabelRenderer, useInternalNode, type EdgeProps, type InternalNode } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { EDGE_COLOR } from '../lib/labels';
import { exitGeometry, pairLabel, type ExitEdge as ExitEdgeType, type FlowNode } from '../lib/graph';

function rectOf(node: InternalNode<FlowNode>) {
    return {
        x: node.internals.positionAbsolute.x,
        y: node.internals.positionAbsolute.y,
        width: node.measured.width ?? 0,
        height: node.measured.height ?? 0,
    };
}

export const ExitEdge = memo(function ExitEdge({ id, source, target, markerEnd, data, selected }: EdgeProps<ExitEdgeType>) {
    const sourceNode = useInternalNode<FlowNode>(source);
    const targetNode = useInternalNode<FlowNode>(target);
    if (!sourceNode || !targetNode || !data) return null;
    const { path, labelX, labelY } = exitGeometry(rectOf(sourceNode), rectOf(targetNode), data.hasReverse);
    const triggers = new Set(data.transitions.map((transition) => transition.trigger));
    const trigger = triggers.has('CLIENT') ? 'CLIENT' : triggers.has('MANUAL') ? 'MANUAL' : 'SYSTEM';
    const status = data.status;
    const track = data.display === 'track';
    const synthetic = data.transitions.length === 0;
    const color =
        status === 'ok'
            ? EDGE_COLOR.ok
            : status === 'blocked'
              ? EDGE_COLOR.blocked
              : track
                ? EDGE_COLOR.track
                : selected
                  ? '#055114'
                  : EDGE_COLOR[trigger];
    const dashed = synthetic || (!track && trigger === 'SYSTEM' && !selected) || status === 'blocked';
    const count = data.transitions.length;
    const label = pairLabel(data.transitions);
    return (
        <>
            <BaseEdge
                id={id}
                path={path}
                markerEnd={markerEnd}
                interactionWidth={18}
                style={{
                    stroke: color,
                    strokeWidth: track ? (synthetic ? 1.5 : 2) : selected ? 1.5 : 1.6,
                    strokeDasharray: dashed ? '6 5' : undefined,
                    opacity: status === 'dim' ? 0.2 : synthetic ? 0.45 : 1,
                }}
            />
            {data.showLabel && !synthetic && (
                <EdgeLabelRenderer>
                    <div
                        className={cn(
                            'nodrag nopan pointer-events-auto absolute flex max-w-48 items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 text-[11px] leading-4 shadow-xs',
                            selected ? 'border-primary text-foreground' : 'border-border text-muted-foreground',
                            status === 'ok' && 'border-green-600/40 text-green-800 dark:text-green-300',
                            status === 'blocked' && 'border-amber-500/50 text-amber-800 dark:text-amber-300',
                        )}
                        style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${track ? labelY - 13 : labelY}px)` }}
                        title={data.note ?? data.transitions.map((transition) => transition.label).join('\n')}
                    >
                        {trigger === 'CLIENT' && <span aria-hidden className="text-sky-700">●</span>}
                        {data.transitions.some((transition) => (transition.effects?.length ?? 0) > 0) && (
                            <Mail aria-label="Manda correo" className="size-3 shrink-0 text-foreground/70" />
                        )}
                        <span className="truncate">{data.note ? `${label} · ${data.note}` : label}</span>
                        {count > 1 && (
                            <span className="shrink-0 rounded bg-muted px-1 text-[10px] font-medium text-foreground/70">
                                {count}
                            </span>
                        )}
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    );
});
