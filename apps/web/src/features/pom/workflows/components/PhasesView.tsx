import { ArrowRight } from 'lucide-react';
import { asOrderStageTone, type WorkflowDefinition, type WorkflowStateCategory } from '@repo/shared';
import { cn } from '@/lib/utils';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL } from '../lib/labels';
import { pairId, pairLabel, type FlowAnalysis } from '../lib/graph';
import { ExitChips } from './StageNode';

const PHASES: ReadonlyArray<{ name: string; categories: readonly WorkflowStateCategory[] }> = [
    { name: 'Entrada', categories: ['OPEN'] },
    { name: 'Revisión', categories: ['BLOCKED'] },
    { name: 'Cotización', categories: ['QUOTING', 'QUOTED'] },
    { name: 'Programación', categories: ['SCHEDULED'] },
    { name: 'Ejecución', categories: ['IN_PROGRESS'] },
    { name: 'Fin', categories: ['COMPLETED', 'CANCELLED'] },
];

export function PhasesView({
    definition,
    analysis,
    ordersByState,
    selectedStage,
    selectedPair,
    onStage,
    onPair,
}: {
    definition: WorkflowDefinition;
    analysis: FlowAnalysis;
    ordersByState: Readonly<Record<string, number>>;
    selectedStage: string | null;
    selectedPair: string | null;
    onStage: (code: string) => void;
    onPair: (pair: string) => void;
}) {
    const names = new Map(definition.states.map((state) => [state.code, state.name]));
    const order = (code: string) => {
        const index = analysis.main.indexOf(code);
        return index >= 0 ? index : 1000 + definition.states.findIndex((state) => state.code === code);
    };
    const columns = PHASES.map((phase) => ({
        ...phase,
        states: definition.states
            .filter((state) => phase.categories.includes(state.category))
            .sort((a, b) => order(a.code) - order(b.code)),
    })).filter((phase) => phase.states.length > 0);

    return (
        <div className="flex h-full gap-4 overflow-auto p-5">
            {columns.map((phase, i) => (
                <section key={phase.name} aria-label={phase.name} className="flex w-56 shrink-0 flex-col gap-3">
                    <header className="relative flex h-10 items-center gap-2 rounded-lg bg-primary/10 px-3 text-[13px] font-semibold text-primary">
                        <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">
                            {i + 1}
                        </span>
                        {phase.name}
                        {i < columns.length - 1 && (
                            <ArrowRight aria-hidden className="absolute top-2.5 -right-3.5 size-4 text-primary" />
                        )}
                    </header>
                    {i === 0 && (
                        <div className="flex flex-col gap-1.5 rounded-xl border-[1.5px] border-dashed border-zinc-400 bg-background px-3 py-2.5">
                            <span className="text-sm font-semibold">Entrada</span>
                            <ul className="flex flex-col gap-1">
                                {definition.transitions
                                    .filter((t) => t.from === null)
                                    .filter((t, idx, all) => all.findIndex((o) => o.to === t.to) === idx)
                                    .map((t) => (
                                        <ExitRow
                                            key={t.to}
                                            label={names.get(t.to) ?? t.to}
                                            why={pairLabel(definition.transitions.filter((o) => o.from === null && o.to === t.to))}
                                            selected={selectedPair === pairId(t)}
                                            onClick={() => onPair(pairId(t))}
                                        />
                                    ))}
                            </ul>
                        </div>
                    )}
                    {phase.states.map((state) => {
                        const tone = orderStageToneClasses(asOrderStageTone(state.color));
                        const chips = (analysis.chips.get(state.code) ?? []).filter((chip) => chip.kind === 'close' || chip.kind === 'cancel');
                        const exits = [...new Set(definition.transitions.filter((t) => t.from === state.code).map((t) => t.to))]
                            .map((to) => ({ to, pair: `${state.code}>${to}` }))
                            .filter(({ pair }) => !chips.some((chip) => chip.pair === pair));
                        const requirements = state.requirements?.length ?? 0;
                        const open = ordersByState[state.code] ?? 0;
                        return (
                            <div
                                key={state.code}
                                className={cn(
                                    'flex flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground shadow-xs',
                                    selectedStage === state.code ? 'border-2 border-primary ring-4 ring-primary/15' : 'border-border',
                                )}
                            >
                                <button type="button" onClick={() => onStage(state.code)} className="flex flex-col gap-1 text-left">
                                    <span className="flex items-start gap-2">
                                        <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', tone.dot)} />
                                        <span className="text-sm leading-[18px] font-semibold">{state.name}</span>
                                        {open > 0 && (
                                            <span className="ml-auto rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground">
                                                {open}
                                            </span>
                                        )}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {[
                                            CATEGORY_LABEL[state.category],
                                            requirements > 0 ? `${requirements} ${requirements === 1 ? 'requisito' : 'requisitos'}` : null,
                                            analysis.main.includes(state.code) ? 'camino principal' : null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                </button>
                                {exits.length > 0 ? (
                                    <ul className="flex flex-col gap-1">
                                        {exits.map(({ to, pair }) => (
                                            <ExitRow
                                                key={pair}
                                                label={names.get(to) ?? to}
                                                why={pairLabel(definition.transitions.filter((t) => t.from === state.code && t.to === to))}
                                                selected={selectedPair === pair}
                                                onClick={() => onPair(pair)}
                                            />
                                        ))}
                                    </ul>
                                ) : (
                                    chips.length === 0 && (
                                        <span className="text-xs text-muted-foreground">
                                            {state.isFinal || state.category === 'COMPLETED' || state.category === 'CANCELLED' ? 'Etapa final' : 'Sin salidas todavía'}
                                        </span>
                                    )
                                )}
                                <ExitChips chips={chips} onChip={onPair} />
                            </div>
                        );
                    })}
                </section>
            ))}
        </div>
    );
}

function ExitRow({ label, why, selected, onClick }: { label: string; why: string; selected: boolean; onClick: () => void }) {
    return (
        <li>
            <button
                type="button"
                onClick={onClick}
                className={cn(
                    'flex w-full items-baseline gap-1.5 rounded px-1 py-0.5 text-left text-xs leading-4 hover:bg-muted',
                    selected && 'bg-primary/10',
                )}
            >
                <span aria-hidden className="text-primary">
                    →
                </span>
                <span>
                    <span className="font-medium text-foreground">{label}</span>
                    {why && why !== label && <span className="text-muted-foreground"> · {why}</span>}
                </span>
            </button>
        </li>
    );
}
