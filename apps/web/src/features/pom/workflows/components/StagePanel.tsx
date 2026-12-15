import { useState } from 'react';
import { ChevronRight, Lock, Plus, Settings2, Trash2, UserCheck } from 'lucide-react';
import {
    ORDER_STAGE_TONES,
    WORKFLOW_STATE_CATEGORIES,
    asOrderStageTone,
    type WorkflowDefinition,
    type WorkflowEditorCatalog,
    type WorkflowRequirement,
    type WorkflowState,
    type WorkflowStateCategory,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_HINT, CATEGORY_LABEL, TRIGGER_WHO, isLockedExit, permissionLabel } from '../lib/labels';
import { uniqueCode } from '../lib/graph';

const DEFAULT_PERMISSION = 'wasteRequest:update';

export function StagePanel({
    state,
    definition,
    catalog,
    readOnly,
    openOrders,
    autoMain,
    codeFollowsName,
    focusName,
    onRename,
    onChange,
    onDelete,
    onPickExit,
    onAddExit,
}: {
    state: WorkflowState;
    definition: WorkflowDefinition;
    catalog: WorkflowEditorCatalog;
    readOnly: boolean;
    openOrders: number;
    autoMain: boolean;
    codeFollowsName: boolean;
    focusName: boolean;
    onRename: () => void;
    onChange: (next: WorkflowState) => void;
    onDelete: () => void;
    onPickExit: (index: number) => void;
    onAddExit: (to: string) => void;
}) {
    const [adding, setAdding] = useState<'MANUAL' | 'AUTO' | null>(null);
    const [newLabel, setNewLabel] = useState('');
    const requirements = state.requirements ?? [];
    const manual = requirements.filter((requirement) => requirement.kind === 'MANUAL');
    const set = (patch: Partial<WorkflowState>) => onChange({ ...state, ...patch });
    const tone = asOrderStageTone(state.color);
    const stageName = (code: string) => definition.states.find((s) => s.code === code)?.name ?? code;
    const exits = definition.transitions.map((t, index) => ({ t, index })).filter(({ t }) => t.from === state.code);

    function addRequirement(requirement: Omit<WorkflowRequirement, 'code'>) {
        const taken = new Set(requirements.map((r) => r.code));
        set({ requirements: [...requirements, { ...requirement, code: uniqueCode(requirement.label, taken) } as WorkflowRequirement] });
        setAdding(null);
        setNewLabel('');
    }

    return (
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-0.5 pr-8">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                    <span className={cn('size-2.5 shrink-0 rounded-full', orderStageToneClasses(tone).dot)} />
                    <span className="truncate">{state.name || 'Sin nombre'}</span>
                </h2>
                <span className="text-xs text-muted-foreground">
                    {openOrders === 0
                        ? 'Ninguna solicitud está en esta etapa'
                        : `${openOrders} ${openOrders === 1 ? 'solicitud está' : 'solicitudes están'} en esta etapa`}
                </span>
            </div>

            <div className="flex gap-3">
                <div className="grid flex-1 gap-1.5">
                    <Label htmlFor="stage-name">Nombre</Label>
                    <Input
                        id="stage-name"
                        value={state.name}
                        disabled={readOnly}
                        maxLength={120}
                        autoFocus={focusName}
                        onFocus={(e) => focusName && e.target.select()}
                        onBlur={onRename}
                        onKeyDown={(e) => e.key === 'Enter' && onRename()}
                        onChange={(e) => set({ name: e.target.value })}
                    />
                </div>
                <fieldset className="grid gap-1.5" disabled={readOnly}>
                    <legend className="mb-1.5 text-sm font-medium">Color</legend>
                    <div className="flex h-9 max-w-[124px] flex-wrap items-center gap-1.5">
                        {ORDER_STAGE_TONES.map((option) => (
                            <button
                                key={option}
                                type="button"
                                aria-label={`Color ${option}`}
                                aria-pressed={tone === option}
                                onClick={() => set({ color: option })}
                                className={cn(
                                    'size-4 rounded-full disabled:cursor-not-allowed',
                                    orderStageToneClasses(option).dot,
                                    tone === option && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                                )}
                            />
                        ))}
                    </div>
                </fieldset>
            </div>

            <div className="grid gap-1.5">
                <Label htmlFor="stage-category">¿Qué pasa en esta etapa?</Label>
                <Select value={state.category} disabled={readOnly} onValueChange={(value) => set({ category: value as WorkflowStateCategory })}>
                    <SelectTrigger id="stage-category" className="h-auto w-full py-1.5 text-left">
                        <SelectValue>
                            <span className="flex flex-col">
                                <span>{CATEGORY_LABEL[state.category]}</span>
                                <span className="text-xs text-muted-foreground">{CATEGORY_HINT[state.category]}</span>
                            </span>
                        </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        {WORKFLOW_STATE_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category}>
                                <span className="flex flex-col">
                                    <span>{CATEGORY_LABEL[category]}</span>
                                    <span className="text-xs text-muted-foreground">{CATEGORY_HINT[category]}</span>
                                </span>
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <section className="flex flex-col gap-2">
                <h3 className="text-[13px] font-semibold">Antes de salir hay que…</h3>
                {requirements.length === 0 && <p className="text-xs text-muted-foreground">Nada: se puede salir en cualquier momento.</p>}
                <ul className="flex flex-col gap-1.5">
                    {requirements.map((requirement) => (
                        <li key={requirement.code} className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2">
                            {requirement.kind === 'MANUAL' ? (
                                <UserCheck aria-hidden className="size-4 shrink-0 text-primary" />
                            ) : (
                                <Settings2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="text-sm">{requirement.label}</span>
                                <span className="text-xs text-muted-foreground">
                                    {requirement.kind === 'MANUAL' ? 'Alguien lo marca' : 'Lo revisa el sistema'}
                                </span>
                            </span>
                            {!readOnly && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    aria-label={`Quitar ${requirement.label}`}
                                    onClick={() => set({ requirements: requirements.filter((r) => r.code !== requirement.code) })}
                                >
                                    <Trash2 />
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
                {!readOnly && adding === null && (
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" className="flex-1 border-dashed" onClick={() => setAdding('MANUAL')}>
                            <Plus />
                            Alguien lo marca
                        </Button>
                        <Button type="button" variant="outline" size="sm" className="flex-1 border-dashed" onClick={() => setAdding('AUTO')}>
                            <Plus />
                            Lo revisa el sistema
                        </Button>
                    </div>
                )}
                {!readOnly && adding === 'MANUAL' && (
                    <form
                        className="flex gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            const label = newLabel.trim();
                            if (label) addRequirement({ kind: 'MANUAL', label, permission: DEFAULT_PERMISSION });
                        }}
                    >
                        <Input
                            autoFocus
                            aria-label="Qué hay que marcar"
                            placeholder="Ej. Visto bueno del gerente"
                            value={newLabel}
                            maxLength={120}
                            onChange={(e) => setNewLabel(e.target.value)}
                            onKeyDown={(e) => e.key === 'Escape' && setAdding(null)}
                        />
                        <Button type="submit" variant="outline" disabled={!newLabel.trim()}>
                            Agregar
                        </Button>
                    </form>
                )}
                {!readOnly && adding === 'AUTO' && (
                    <div className="flex gap-2">
                        <Select
                            defaultOpen
                            value=""
                            onOpenChange={(open) => !open && setAdding((current) => (current === 'AUTO' ? null : current))}
                            onValueChange={(key) => {
                                const label = catalog.checks.find((check) => check.key === key)?.label ?? key;
                                addRequirement({ kind: 'AUTO', label, check: key });
                            }}
                        >
                            <SelectTrigger aria-label="Qué revisa el sistema" className="w-full">
                                <SelectValue placeholder="Elige qué revisa el sistema" />
                            </SelectTrigger>
                            <SelectContent>
                                {catalog.checks.map((check) => (
                                    <SelectItem key={check.key} value={check.key}>
                                        {check.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            </section>

            <section className="flex flex-col gap-2">
                <h3 className="text-[13px] font-semibold">Salidas · {exits.length}</h3>
                {exits.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                        {state.category === 'COMPLETED' || state.category === 'CANCELLED'
                            ? 'Sin salidas: es una etapa final.'
                            : 'Todavía no tiene salidas.'}
                    </p>
                ) : (
                    <ul className="flex flex-col overflow-hidden rounded-lg border border-border">
                        {exits.map(({ t, index }) => {
                            const locked = isLockedExit(t, catalog);
                            const notes = [
                                TRIGGER_WHO[t.trigger],
                                t.requiresReason ? 'pide motivo' : null,
                                (t.when?.length ?? 0) > 0 ? 'con condición' : null,
                                (t.effects?.length ?? 0) > 0 ? 'manda correo' : null,
                            ].filter(Boolean);
                            return (
                                <li key={index} className="border-t border-border first:border-t-0">
                                    <button
                                        type="button"
                                        className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-muted/50"
                                        onClick={() => onPickExit(index)}
                                    >
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="text-sm font-medium">
                                                {t.label} <span className="font-normal text-muted-foreground">→ {stageName(t.to)}</span>
                                            </span>
                                            <span className="text-xs text-muted-foreground">{notes.join(' · ')}</span>
                                        </span>
                                        {locked && <Lock role="img" aria-label="Solo lectura" className="size-3.5 shrink-0 text-muted-foreground" />}
                                        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {!readOnly && (
                    <Select value="" onValueChange={onAddExit}>
                        <SelectTrigger aria-label="Agregar salida" className="w-auto self-start">
                            <SelectValue placeholder="+ Salida hacia…" />
                        </SelectTrigger>
                        <SelectContent>
                            {definition.states
                                .filter((s) => s.code !== state.code)
                                .map((s) => (
                                    <SelectItem key={s.code} value={s.code}>
                                        {s.name}
                                    </SelectItem>
                                ))}
                        </SelectContent>
                    </Select>
                )}
            </section>

            <Collapsible className="border-t border-border pt-3">
                <CollapsibleTrigger className="group flex w-full items-center gap-2 text-left">
                    <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                    <span className="flex flex-col">
                        <span className="text-sm font-medium">Más opciones</span>
                        <span className="text-xs text-muted-foreground">Nombre para el cliente, camino principal, código</span>
                    </span>
                </CollapsibleTrigger>
                <CollapsibleContent className="flex flex-col gap-4 pt-4">
                    <div className="grid gap-1.5">
                        <Label htmlFor="stage-client">Nombre que ve el cliente en el portal</Label>
                        <Input
                            id="stage-client"
                            value={state.clientName ?? ''}
                            placeholder="Igual al nombre"
                            disabled={readOnly}
                            maxLength={120}
                            onChange={(e) => set({ clientName: e.target.value.trim() ? e.target.value : null })}
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="stage-main-path">Camino principal</Label>
                        <Select
                            value={state.mainPath === true ? 'yes' : state.mainPath === false ? 'no' : 'auto'}
                            disabled={readOnly}
                            onValueChange={(value) => set({ mainPath: value === 'yes' ? true : value === 'no' ? false : null })}
                        >
                            <SelectTrigger id="stage-main-path" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="auto">Automático · {autoMain ? 'va en el camino' : 'queda fuera'}</SelectItem>
                                <SelectItem value="yes">Siempre en el camino</SelectItem>
                                <SelectItem value="no">Nunca en el camino</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">El camino es la fila central del lienzo.</p>
                    </div>
                    {manual.map((requirement) => (
                        <div key={requirement.code} className="grid gap-1.5">
                            <Label htmlFor={`req-${requirement.code}`}>Quién puede marcar «{requirement.label}»</Label>
                            <Select
                                value={requirement.permission ?? DEFAULT_PERMISSION}
                                disabled={readOnly}
                                onValueChange={(permission) =>
                                    set({
                                        requirements: requirements.map((r) => (r.code === requirement.code ? { ...r, permission } : r)),
                                    })
                                }
                            >
                                <SelectTrigger id={`req-${requirement.code}`} className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {catalog.permissions.map((permission) => (
                                        <SelectItem key={permission} value={permission}>
                                            {permissionLabel(permission)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                        Código <span className="font-mono text-foreground/80">{state.code}</span> ·{' '}
                        {codeFollowsName ? 'sale del nombre hasta publicar' : 'ya no se cambia'}
                    </p>
                </CollapsibleContent>
            </Collapsible>

            {!readOnly && (
                <Button type="button" variant="outline" size="sm" className="self-start text-destructive" onClick={onDelete}>
                    <Trash2 />
                    Quitar etapa
                </Button>
            )}
        </div>
    );
}
