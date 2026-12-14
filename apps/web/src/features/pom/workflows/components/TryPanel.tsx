import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, CircleSlash } from 'lucide-react';
import { toast } from 'sonner';
import {
    MODULE_ENABLED_CHECK,
    resolveTransition,
    type WorkflowContext,
    type WorkflowDefinition,
    type WorkflowEditorCatalog,
    type WorkflowState,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { loadOrderTransitionsByFolio } from '../api/hooks';
import { TRIGGER_LABEL } from '../lib/labels';

export type TryResult = {
    action: string;
    label: string;
    to: string;
    toCode: string;
    status: 'ok' | 'blocked' | 'unavailable';
    note: string;
};

export function useTryResults(
    definition: WorkflowDefinition,
    stage: WorkflowState | null,
    assumptions: Record<string, boolean>,
    manualDone: ReadonlySet<string>,
    modules: ReadonlySet<string>,
    catalog: WorkflowEditorCatalog | undefined,
): TryResult[] {
    return useMemo(() => {
        if (!stage || !catalog) return [];
        const checks: Record<string, boolean> = {};
        for (const check of catalog.checks) checks[check.key] = check.key !== 'mora-confirmada';
        Object.assign(checks, assumptions);
        const ctx: WorkflowContext = { checks, modules, manualDone };
        const actions = [
            ...new Set(definition.transitions.filter((t) => t.from === stage.code).map((t) => t.action)),
        ];
        return actions.map((action): TryResult => {
            const first = definition.transitions.find((t) => t.from === stage.code && t.action === action)!;
            const resolution = resolveTransition(definition, stage.code, action, ctx);
            if (resolution.status === 'unavailable') {
                return { action, label: first.label, to: first.to, toCode: first.to, status: 'unavailable', note: 'No aplica con estos supuestos' };
            }
            const to = definition.states.find((s) => s.code === resolution.transition.to)?.name ?? resolution.transition.to;
            const who = TRIGGER_LABEL[resolution.transition.trigger];
            if (resolution.status === 'blocked') {
                const labels = resolution.missing.map(
                    (code) => stage.requirements?.find((r) => r.code === code)?.label.toLowerCase() ?? code,
                );
                return {
                    action,
                    label: resolution.transition.label,
                    to,
                    toCode: resolution.transition.to,
                    status: 'blocked',
                    note: `${who} · Falta: ${labels.join(', ')}`,
                };
            }
            return {
                action,
                label: resolution.transition.label,
                to,
                toCode: resolution.transition.to,
                status: 'ok',
                note: `${who}${resolution.transition.requiresReason ? ' · pide motivo' : ''}`,
            };
        });
    }, [definition, stage, assumptions, manualDone, modules, catalog]);
}

export function TryPanel({
    definition,
    stage,
    catalog,
    results,
    assumptions,
    manualDone,
    onAssumption,
    onManual,
    onLoad,
}: {
    definition: WorkflowDefinition;
    stage: WorkflowState;
    catalog: WorkflowEditorCatalog;
    results: TryResult[];
    assumptions: Record<string, boolean>;
    manualDone: ReadonlySet<string>;
    onAssumption: (check: string, value: boolean) => void;
    onManual: (code: string, value: boolean) => void;
    onLoad: (checks: Record<string, boolean>, manual: string[]) => void;
}) {
    const [folio, setFolio] = useState('');
    const [loading, setLoading] = useState(false);
    const exits = definition.transitions.filter((t) => t.from === stage.code);
    const relevantChecks = useMemo(() => {
        const keys = new Set<string>();
        for (const exit of exits) {
            for (const condition of exit.when ?? []) if (condition.check !== MODULE_ENABLED_CHECK) keys.add(condition.check);
            for (const code of exit.requires ?? []) {
                const requirement = stage.requirements?.find((r) => r.code === code);
                if (requirement?.check) keys.add(requirement.check);
            }
        }
        return [...keys];
    }, [exits, stage]);
    const manualRequirements = (stage.requirements ?? []).filter((r) => r.kind === 'MANUAL');
    const checkValue = (key: string) => assumptions[key] ?? key !== 'mora-confirmada';

    async function load() {
        if (!folio.trim()) return;
        setLoading(true);
        try {
            const view = await loadOrderTransitionsByFolio(folio);
            if (!view) {
                toast.error('No se encontró esa solicitud.');
                return;
            }
            if (view.status !== stage.code) {
                toast.info(`Esa solicitud está en «${view.name}»: usa sus datos igual.`);
            }
            const checks: Record<string, boolean> = {};
            const manual: string[] = [];
            for (const requirement of view.requirements) {
                const declared = stage.requirements?.find((r) => r.code === requirement.code);
                if (declared?.check && requirement.met !== null) checks[declared.check] = requirement.met;
                if (requirement.kind === 'MANUAL' && requirement.met) manual.push(requirement.code);
            }
            onLoad(checks, manual);
        } catch (error) {
            toast.error((error as ApiError).message ?? 'No se pudo cargar la solicitud.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="flex flex-col gap-4">
            <div>
                <h2 className="text-[15px] font-semibold">Probar desde «{stage.name}»</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                    Qué pasaría con una solicitud en esta etapa, con las reglas de esta versión. No cambia ninguna solicitud.
                </p>
            </div>
            {results.length === 0 ? (
                <p className="text-sm text-muted-foreground">Esta etapa no tiene salidas.</p>
            ) : (
                <ul className="flex flex-col gap-1.5">
                    {results.map((result) => (
                        <li
                            key={result.action}
                            className={cn(
                                'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
                                result.status === 'blocked'
                                    ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
                                    : 'border-border',
                            )}
                        >
                            {result.status === 'ok' ? (
                                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400" />
                            ) : result.status === 'blocked' ? (
                                <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                            ) : (
                                <CircleSlash aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="min-w-0">
                                <span className="font-medium">{result.label}</span> → {result.to}
                                <span
                                    className={cn(
                                        'block text-xs',
                                        result.status === 'blocked'
                                            ? 'text-amber-800 dark:text-amber-300'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {result.note}
                                </span>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {(relevantChecks.length > 0 || manualRequirements.length > 0) && (
                <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-foreground/80">Supuestos</span>
                    <span className="text-xs text-muted-foreground">Solo lo que piden las salidas de esta etapa.</span>
                    {relevantChecks.map((key) => (
                        <label key={key} className="flex h-8 items-center gap-2 text-sm">
                            <Checkbox
                                checked={checkValue(key)}
                                onCheckedChange={(checked) => onAssumption(key, checked === true)}
                            />
                            {catalog.checks.find((check) => check.key === key)?.label ?? key}
                        </label>
                    ))}
                    {manualRequirements.map((requirement) => (
                        <label key={requirement.code} className="flex h-8 items-center gap-2 text-sm">
                            <Checkbox
                                checked={manualDone.has(requirement.code)}
                                onCheckedChange={(checked) => onManual(requirement.code, checked === true)}
                            />
                            {requirement.label} <span className="text-xs text-muted-foreground">(manual)</span>
                        </label>
                    ))}
                </div>
            )}
            <div className="grid gap-1.5">
                <Label htmlFor="try-folio">Usar los datos de una solicitud real</Label>
                <div className="flex gap-2">
                    <Input
                        id="try-folio"
                        placeholder="Folio, ej. SIN-00002"
                        value={folio}
                        onChange={(e) => setFolio(e.target.value)}
                    />
                    <Button type="button" variant="outline" disabled={loading} onClick={() => void load()}>
                        {loading ? 'Cargando…' : 'Cargar'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
