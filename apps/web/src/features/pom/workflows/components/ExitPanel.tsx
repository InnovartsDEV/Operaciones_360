import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
    MODULE_ENABLED_CHECK,
    WORKFLOW_CODE_PATTERN,
    type WorkflowDefinition,
    type WorkflowEditorCatalog,
    type WorkflowTransition,
    type WorkflowTrigger,
} from '@repo/shared';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { TRIGGER_LABEL } from '../lib/labels';
import { EmailEffectEditor } from './EmailEffectEditor';

const CUSTOM = '__propia__';
const NONE = '__ninguno__';

export function ExitPanel({
    transition,
    definition,
    catalog,
    readOnly,
    onChange,
    onDelete,
}: {
    transition: WorkflowTransition;
    definition: WorkflowDefinition;
    catalog: WorkflowEditorCatalog;
    readOnly: boolean;
    onChange: (next: WorkflowTransition) => void;
    onDelete: () => void;
}) {
    const spec = catalog.actions.find((action) => action.code === transition.action);
    const [customCode, setCustomCode] = useState(spec ? '' : transition.action);
    const set = (patch: Partial<WorkflowTransition>) => onChange({ ...transition, ...patch });
    const origin = definition.states.find((state) => state.code === transition.from);
    const conditions = transition.when ?? [];
    const triggers: readonly WorkflowTrigger[] = spec ? spec.triggers : ['MANUAL'];
    const canMail = transition.trigger === 'MANUAL' && transition.from !== null && !spec?.dedicated;

    function pickAction(value: string) {
        if (value === CUSTOM) {
            setCustomCode('');
            return;
        }
        const next = catalog.actions.find((action) => action.code === value);
        if (!next) return;
        set({
            action: next.code,
            label: transition.label || next.label,
            trigger: next.triggers.includes(transition.trigger) ? transition.trigger : next.triggers[0],
        });
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
                {transition.from
                    ? `De ${origin?.name ?? transition.from}`
                    : 'Regla de entrada al registrar la solicitud'}
            </p>
            <div className="grid gap-1.5">
                <Label htmlFor="exit-action">Acción</Label>
                <Select value={spec ? transition.action : CUSTOM} disabled={readOnly} onValueChange={pickAction}>
                    <SelectTrigger id="exit-action" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {catalog.actions.map((action) => (
                            <SelectItem key={action.code} value={action.code}>
                                {action.label}
                                {action.dedicated ? ' · la dispara el sistema' : ''}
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
            </div>
            <div className="grid gap-1.5">
                <Label htmlFor="exit-label">Nombre que ve el usuario</Label>
                <Input
                    id="exit-label"
                    value={transition.label}
                    disabled={readOnly}
                    maxLength={120}
                    onChange={(e) => set({ label: e.target.value })}
                />
            </div>
            <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                    <Label htmlFor="exit-to">Lleva a</Label>
                    <Select value={transition.to} disabled={readOnly} onValueChange={(to) => set({ to })}>
                        <SelectTrigger id="exit-to" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {definition.states.map((state) => (
                                <SelectItem key={state.code} value={state.code}>
                                    {state.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="exit-trigger">La dispara</Label>
                    <Select
                        value={transition.trigger}
                        disabled={readOnly || triggers.length < 2}
                        onValueChange={(value) => set({ trigger: value as WorkflowTrigger })}
                    >
                        <SelectTrigger id="exit-trigger" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {triggers.map((trigger) => (
                                <SelectItem key={trigger} value={trigger}>
                                    {TRIGGER_LABEL[trigger]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1.5">
                    <Label htmlFor="exit-permission">Permiso</Label>
                    <Select
                        value={transition.permission ?? NONE}
                        disabled={readOnly || transition.trigger !== 'MANUAL'}
                        onValueChange={(value) => set({ permission: value === NONE ? null : value })}
                    >
                        <SelectTrigger id="exit-permission" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={NONE}>Sin permiso propio</SelectItem>
                            {catalog.permissions.map((permission) => (
                                <SelectItem key={permission} value={permission}>
                                    {permission}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="exit-priority">Prioridad</Label>
                    <Input
                        id="exit-priority"
                        type="number"
                        min={1}
                        max={99}
                        value={transition.priority}
                        disabled={readOnly}
                        onChange={(e) => set({ priority: Math.min(99, Math.max(1, Number(e.target.value) || 1)) })}
                    />
                </div>
            </div>
            <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                        checked={transition.requiresReason ?? false}
                        disabled={readOnly}
                        onCheckedChange={(checked) => set({ requiresReason: checked === true })}
                    />
                    Pide motivo
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                        checked={transition.allowsLoop ?? false}
                        disabled={readOnly}
                        onCheckedChange={(checked) => set({ allowsLoop: checked === true })}
                    />
                    Permite volver
                </label>
            </div>

            {origin && (origin.requirements?.length ?? 0) > 0 && (
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-foreground/80">Exige estos requisitos de la etapa</span>
                    {(origin.requirements ?? []).map((requirement) => (
                        <label key={requirement.code} className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={(transition.requires ?? []).includes(requirement.code)}
                                disabled={readOnly}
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
                </div>
            )}

            <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground/80">Solo si</span>
                {conditions.length === 0 && <p className="text-xs text-muted-foreground">Sin condiciones: siempre aplica.</p>}
                {conditions.map((condition, index) => (
                    <div key={index} className="flex items-center gap-2">
                        <Select
                            value={condition.check === MODULE_ENABLED_CHECK ? `module:${String(condition.params?.module)}` : condition.check}
                            disabled={readOnly}
                            onValueChange={(value) => {
                                const next = value.startsWith('module:')
                                    ? { check: MODULE_ENABLED_CHECK, params: { module: value.slice(7) }, negate: condition.negate }
                                    : { check: value, negate: condition.negate };
                                set({ when: conditions.map((c, i) => (i === index ? next : c)) });
                            }}
                        >
                            <SelectTrigger aria-label="Condición" className="w-full">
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
                                        Servicio {module} prendido
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <label className="flex shrink-0 items-center gap-1.5 text-xs">
                            <Checkbox
                                checked={condition.negate ?? false}
                                disabled={readOnly}
                                onCheckedChange={(checked) =>
                                    set({ when: conditions.map((c, i) => (i === index ? { ...c, negate: checked === true } : c)) })
                                }
                            />
                            No
                        </label>
                        {!readOnly && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7 shrink-0"
                                aria-label="Quitar condición"
                                onClick={() => set({ when: conditions.filter((_, i) => i !== index) })}
                            >
                                <Trash2 />
                            </Button>
                        )}
                    </div>
                ))}
                {!readOnly && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start"
                        onClick={() => set({ when: [...conditions, { check: catalog.checks[0]?.key ?? '' }] })}
                    >
                        <Plus />
                        Condición
                    </Button>
                )}
            </div>
            {(canMail || (transition.effects?.length ?? 0) > 0) && (
                <EmailEffectEditor
                    effects={transition.effects ?? []}
                    roles={catalog.roles}
                    readOnly={readOnly}
                    exitLabel={transition.label}
                    fromName={origin?.name ?? ''}
                    toName={definition.states.find((state) => state.code === transition.to)?.name ?? transition.to}
                    onChange={(effects) => set({ effects })}
                />
            )}
            {!canMail && spec?.dedicated && (
                <p className="text-xs text-muted-foreground">
                    Esta acción tiene su propia pantalla y sus correos ya los manda el sistema.
                </p>
            )}
            {!readOnly && (
                <Button type="button" variant="outline" className="self-start text-destructive" onClick={onDelete}>
                    <Trash2 />
                    Quitar salida
                </Button>
            )}
        </div>
    );
}
