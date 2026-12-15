import { useState, type ReactNode } from 'react';
import { ChevronRight, Lock, Plus, Trash2 } from 'lucide-react';
import {
    MODULE_ENABLED_CHECK,
    WORKFLOW_CODE_PATTERN,
    asOrderStageTone,
    type WorkflowCondition,
    type WorkflowDefinition,
    type WorkflowEditorCatalog,
    type WorkflowTransition,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { TRIGGER_WHO, conditionSentence, isLockedExit, moduleLabel, permissionLabel } from '../lib/labels';
import { EmailEffectEditor } from './EmailEffectEditor';

const CUSTOM = '__propia__';
const NONE = '__ninguno__';

type Props = {
    transition: WorkflowTransition;
    definition: WorkflowDefinition;
    catalog: WorkflowEditorCatalog;
    readOnly: boolean;
    onChange: (next: WorkflowTransition) => void;
    onDelete: () => void;
};

export function ExitPanel(props: Props) {
    return isLockedExit(props.transition, props.catalog) ? <LockedExit {...props} /> : <ManualExit {...props} />;
}

function StageOption({ definition, code }: { definition: WorkflowDefinition; code: string }) {
    const state = definition.states.find((s) => s.code === code);
    return (
        <span className="flex items-center gap-2">
            <span className={cn('size-2 shrink-0 rounded-full', orderStageToneClasses(asOrderStageTone(state?.color)).dot)} />
            {state?.name ?? code}
        </span>
    );
}

function LabelField({ transition, readOnly, onChange, label }: Pick<Props, 'transition' | 'readOnly' | 'onChange'> & { label: string }) {
    return (
        <div className="grid gap-1.5">
            <Label htmlFor="exit-label">{label}</Label>
            <Input
                id="exit-label"
                value={transition.label}
                disabled={readOnly}
                maxLength={120}
                onChange={(e) => onChange({ ...transition, label: e.target.value })}
            />
        </div>
    );
}

function LockedExit({ transition, definition, catalog, readOnly, onChange }: Props) {
    const spec = catalog.actions.find((action) => action.code === transition.action);
    const origin = definition.states.find((state) => state.code === transition.from);
    const stageName = (code: string) => definition.states.find((s) => s.code === code)?.name ?? code;
    const actionName = spec?.label ?? transition.action;
    const who =
        transition.from === null
            ? 'El sistema aplica esta regla al registrar la solicitud.'
            : transition.trigger === 'CLIENT'
              ? `La usa el cliente desde el portal («${actionName}»).`
              : transition.trigger === 'SYSTEM'
                ? `La mueve el sistema al «${actionName.toLowerCase()}».`
                : `Una persona la usa desde su propia pantalla («${actionName}»).`;
    const requires = (transition.requires ?? []).map(
        (code) => origin?.requirements?.find((requirement) => requirement.code === code)?.label ?? code,
    );
    const conditions = (transition.when ?? []).map((condition) => conditionSentence(condition, catalog));
    const siblings = definition.transitions
        .filter((t) => t.from === transition.from && t.action === transition.action && t !== transition)
        .sort((a, b) => a.priority - b.priority);
    const later = siblings.filter((t) => t.priority > transition.priority);
    const rows: Array<[string, ReactNode]> = [
        ['Lleva a', <StageOption key="to" definition={definition} code={transition.to} />],
        ['La usa', transition.from === null ? 'El sistema, al registrar' : TRIGGER_WHO[transition.trigger]],
        ...(conditions.length > 0 ? ([['Solo si', conditions.join('; ')]] as Array<[string, string]>) : []),
        ...(requires.length > 0 ? ([['Exige', requires.join('; ')]] as Array<[string, string]>) : []),
        ...(transition.requiresReason ? ([['Motivo', 'Pide motivo']] as Array<[string, string]>) : []),
    ];

    return (
        <div className="flex flex-col gap-4">
            <div className="flex gap-2.5 rounded-lg bg-muted p-3">
                <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-foreground/70" />
                <p className="flex flex-col gap-1 text-[13px] leading-5 text-foreground/80">
                    <span className="text-sm font-semibold text-foreground">
                        {transition.trigger === 'CLIENT' ? 'La decide el cliente' : 'Es parte del sistema'}
                    </span>
                    {who} Por eso no se puede cambiar a dónde lleva ni quitarla.
                </p>
            </div>
            {transition.from !== null && <LabelField transition={transition} readOnly={readOnly} onChange={onChange} label="Nombre que ven los usuarios" />}
            <dl className="flex flex-col overflow-hidden rounded-lg border border-border">
                {rows.map(([term, value]) => (
                    <div key={term} className="flex justify-between gap-3 border-t border-border px-3 py-2 first:border-t-0">
                        <dt className="text-[13px] text-muted-foreground">{term}</dt>
                        <dd className="text-right text-sm">{value}</dd>
                    </div>
                ))}
            </dl>
            {conditions.length > 0 && later.length > 0 && (
                <p className="text-[13px] leading-5 text-foreground/80">
                    Si no se cumple, sigue la siguiente regla de «{transition.label}», que lleva a{' '}
                    <strong className="font-medium">{stageName(later[0].to)}</strong>.
                </p>
            )}
            {transition.from !== null && (
                <p className="text-xs text-muted-foreground">Los correos de esta acción ya los manda el sistema.</p>
            )}
        </div>
    );
}

function ConditionRow({
    condition,
    catalog,
    readOnly,
    onChange,
    onRemove,
}: {
    condition: WorkflowCondition;
    catalog: WorkflowEditorCatalog;
    readOnly: boolean;
    onChange: (next: WorkflowCondition) => void;
    onRemove: () => void;
}) {
    const isModule = condition.check === MODULE_ENABLED_CHECK;
    return (
        <div className="flex items-center gap-1.5">
            <Select
                value={isModule ? `module:${String(condition.params?.module)}` : condition.check}
                disabled={readOnly}
                onValueChange={(value) =>
                    onChange(
                        value.startsWith('module:')
                            ? { check: MODULE_ENABLED_CHECK, params: { module: value.slice(7) }, negate: condition.negate }
                            : { check: value, negate: condition.negate },
                    )
                }
            >
                <SelectTrigger aria-label="Qué se revisa" className="min-w-0 flex-1">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {catalog.checks.map((check) => (
                        <SelectItem key={check.key} value={check.key}>
                            {check.label}
                        </SelectItem>
                    ))}
                    {catalog.modules.map((module) => (
                        <SelectItem key={module} value={`module:${module}`}>
                            El servicio {moduleLabel(module)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Select
                value={condition.negate ? 'no' : 'yes'}
                disabled={readOnly}
                onValueChange={(value) => onChange({ ...condition, negate: value === 'no' })}
            >
                <SelectTrigger aria-label="Se cumple o no" className="w-[132px] shrink-0">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="yes">{isModule ? 'está prendido' : 'se cumple'}</SelectItem>
                    <SelectItem value="no">{isModule ? 'está apagado' : 'no se cumple'}</SelectItem>
                </SelectContent>
            </Select>
            {!readOnly && (
                <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Quitar condición" onClick={onRemove}>
                    <Trash2 />
                </Button>
            )}
        </div>
    );
}

function ManualExit({ transition, definition, catalog, readOnly, onChange, onDelete }: Props) {
    const spec = catalog.actions.find((action) => action.code === transition.action);
    const [customCode, setCustomCode] = useState(spec ? '' : transition.action);
    const set = (patch: Partial<WorkflowTransition>) => onChange({ ...transition, ...patch });
    const origin = definition.states.find((state) => state.code === transition.from);
    const conditions = transition.when ?? [];
    const manualActions = catalog.actions.filter((action) => !action.dedicated && action.triggers.includes('MANUAL'));

    function pickAction(value: string) {
        if (value === CUSTOM) {
            setCustomCode('');
            return;
        }
        const next = catalog.actions.find((action) => action.code === value);
        if (next) set({ action: next.code, label: transition.label || next.label, trigger: 'MANUAL' });
    }

    return (
        <div className="flex flex-col gap-4">
            <LabelField transition={transition} readOnly={readOnly} onChange={onChange} label="Nombre del botón" />
            <div className="grid gap-1.5">
                <Label htmlFor="exit-to">Lleva a</Label>
                <Select value={transition.to} disabled={readOnly} onValueChange={(to) => set({ to })}>
                    <SelectTrigger id="exit-to" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {definition.states.map((state) => (
                            <SelectItem key={state.code} value={state.code}>
                                <StageOption definition={definition} code={state.code} />
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <label className="flex items-start gap-2.5">
                <Checkbox
                    className="mt-0.5"
                    checked={transition.requiresReason ?? false}
                    disabled={readOnly}
                    onCheckedChange={(checked) => set({ requiresReason: checked === true })}
                />
                <span className="flex flex-col">
                    <span className="text-sm">Pedir un motivo</span>
                    <span className="text-xs text-muted-foreground">Quien la usa escribe por qué</span>
                </span>
            </label>

            {origin && (origin.requirements?.length ?? 0) > 0 && (
                <fieldset className="flex flex-col gap-1.5" disabled={readOnly}>
                    <legend className="mb-1.5 text-[13px] font-medium">Solo se puede si ya…</legend>
                    {(origin.requirements ?? []).map((requirement) => (
                        <label key={requirement.code} className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={(transition.requires ?? []).includes(requirement.code)}
                                onCheckedChange={(checked) =>
                                    set({
                                        requires:
                                            checked === true
                                                ? [...(transition.requires ?? []), requirement.code]
                                                : (transition.requires ?? []).filter((code) => code !== requirement.code),
                                    })
                                }
                            />
                            {requirement.label}
                        </label>
                    ))}
                </fieldset>
            )}

            <EmailEffectEditor
                effects={transition.effects ?? []}
                roles={catalog.roles}
                readOnly={readOnly}
                exitLabel={transition.label}
                fromName={origin?.name ?? ''}
                toName={definition.states.find((state) => state.code === transition.to)?.name ?? transition.to}
                onChange={(effects) => set({ effects })}
            />

            <Collapsible className="border-t border-border pt-3">
                <CollapsibleTrigger className="group flex w-full items-center gap-2 text-left">
                    <ChevronRight aria-hidden className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
                    <span className="flex flex-col">
                        <span className="text-sm font-medium">Más opciones</span>
                        <span className="text-xs text-muted-foreground">Quién puede usarla, condiciones, acción</span>
                    </span>
                </CollapsibleTrigger>
                <CollapsibleContent className="flex flex-col gap-4 pt-4">
                    <div className="grid gap-1.5">
                        <Label htmlFor="exit-permission">Quién puede usarla</Label>
                        <Select
                            value={transition.permission ?? NONE}
                            disabled={readOnly}
                            onValueChange={(value) => set({ permission: value === NONE ? null : value })}
                        >
                            <SelectTrigger id="exit-permission" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={NONE}>Quien puede cambiar el estado</SelectItem>
                                {catalog.permissions.map((permission) => (
                                    <SelectItem key={permission} value={permission}>
                                        {permissionLabel(permission)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <span className="text-[13px] font-medium">Mostrar solo si</span>
                        {conditions.length === 0 && <p className="text-xs text-muted-foreground">Siempre se muestra.</p>}
                        {conditions.map((condition, index) => (
                            <ConditionRow
                                key={index}
                                condition={condition}
                                catalog={catalog}
                                readOnly={readOnly}
                                onChange={(next) => set({ when: conditions.map((c, i) => (i === index ? next : c)) })}
                                onRemove={() => set({ when: conditions.filter((_, i) => i !== index) })}
                            />
                        ))}
                        {!readOnly && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="self-start px-0 text-primary hover:bg-transparent"
                                onClick={() => set({ when: [...conditions, { check: catalog.checks[0]?.key ?? '' }] })}
                            >
                                <Plus />
                                {conditions.length === 0 ? 'Condición' : 'Otra condición'}
                            </Button>
                        )}
                    </div>

                    <div className="grid gap-1.5">
                        <Label htmlFor="exit-action">Acción</Label>
                        <Select value={spec ? transition.action : CUSTOM} disabled={readOnly} onValueChange={pickAction}>
                            <SelectTrigger id="exit-action" className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {manualActions.map((action) => (
                                    <SelectItem key={action.code} value={action.code}>
                                        {action.label}
                                    </SelectItem>
                                ))}
                                <SelectItem value={CUSTOM}>Acción propia…</SelectItem>
                            </SelectContent>
                        </Select>
                        {!spec && (
                            <Input
                                aria-label="Código de la acción propia"
                                placeholder="EJ. REVISAR_POLIZA"
                                className="font-mono text-xs"
                                value={customCode}
                                disabled={readOnly}
                                maxLength={50}
                                onChange={(e) => {
                                    const value = e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
                                    setCustomCode(value);
                                    if (WORKFLOW_CODE_PATTERN.test(value)) set({ action: value, trigger: 'MANUAL' });
                                }}
                            />
                        )}
                        <p className="text-xs text-muted-foreground">
                            Las salidas con la misma acción son un solo botón: gana la primera que cumple sus condiciones.
                        </p>
                    </div>

                    <div className="grid gap-1.5">
                        <Label htmlFor="exit-priority">Orden entre salidas de la misma acción</Label>
                        <Input
                            id="exit-priority"
                            type="number"
                            min={1}
                            max={99}
                            className="w-24"
                            value={transition.priority}
                            disabled={readOnly}
                            onChange={(e) => set({ priority: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })}
                        />
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                        <Checkbox
                            checked={transition.allowsLoop ?? false}
                            disabled={readOnly}
                            onCheckedChange={(checked) => set({ allowsLoop: checked === true })}
                        />
                        Es una vuelta atrás a propósito (no se avisa como ciclo)
                    </label>
                </CollapsibleContent>
            </Collapsible>

            {!readOnly && (
                <Button type="button" variant="outline" size="sm" className="self-start text-destructive" onClick={onDelete}>
                    <Trash2 />
                    Quitar salida
                </Button>
            )}
        </div>
    );
}
