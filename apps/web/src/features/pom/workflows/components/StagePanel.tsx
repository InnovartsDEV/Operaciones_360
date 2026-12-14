import { useState } from 'react';
import { Plus, Trash2, Settings2, UserCheck } from 'lucide-react';
import {
    ORDER_STAGE_TONES,
    WORKFLOW_STATE_CATEGORIES,
    asOrderStageTone,
    type WorkflowEditorCatalog,
    type WorkflowRequirement,
    type WorkflowState,
    type WorkflowStateCategory,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { orderStageToneClasses } from '@/features/pom/orders/components/waste-request-status-badge';
import { CATEGORY_LABEL } from '../lib/labels';
import { uniqueCode } from '../lib/graph';

export function StagePanel({
    state,
    catalog,
    readOnly,
    openOrders,
    autoMain,
    codeFollowsName,
    focusName,
    onRename,
    onChange,
    onDelete,
}: {
    state: WorkflowState;
    catalog: WorkflowEditorCatalog;
    readOnly: boolean;
    openOrders: number;
    autoMain: boolean;
    codeFollowsName: boolean;
    focusName: boolean;
    onRename: () => void;
    onChange: (next: WorkflowState) => void;
    onDelete: () => void;
}) {
    const [newKind, setNewKind] = useState<'AUTO' | 'MANUAL'>('MANUAL');
    const [newCheck, setNewCheck] = useState('');
    const [newLabel, setNewLabel] = useState('');
    const [newPermission, setNewPermission] = useState('wasteRequest:update');
    const requirements = state.requirements ?? [];
    const set = (patch: Partial<WorkflowState>) => onChange({ ...state, ...patch });
    const tone = asOrderStageTone(state.color);

    function addRequirement() {
        const taken = new Set(requirements.map((requirement) => requirement.code));
        const checkLabel = catalog.checks.find((check) => check.key === newCheck)?.label ?? '';
        const label = newLabel.trim() || checkLabel;
        if (!label || (newKind === 'AUTO' && !newCheck)) return;
        const requirement: WorkflowRequirement =
            newKind === 'AUTO'
                ? { code: uniqueCode(label, taken), kind: 'AUTO', label, check: newCheck }
                : { code: uniqueCode(label, taken), kind: 'MANUAL', label, permission: newPermission };
        set({ requirements: [...requirements, requirement] });
        setNewLabel('');
        setNewCheck('');
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
                Código <span className="font-mono text-foreground/80">{state.code}</span> ·{' '}
                {codeFollowsName ? 'sale del nombre hasta publicar' : 'no se cambia'}
                {openOrders > 0 && ` · ${openOrders} solicitudes abiertas aquí`}
            </p>
            <div className="grid gap-1.5">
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
            <div className="grid gap-1.5">
                <Label htmlFor="stage-client">Nombre para el cliente</Label>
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
                <Label htmlFor="stage-category">Categoría</Label>
                <Select
                    value={state.category}
                    disabled={readOnly}
                    onValueChange={(value) => set({ category: value as WorkflowStateCategory })}
                >
                    <SelectTrigger id="stage-category" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {WORKFLOW_STATE_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category}>
                                {CATEGORY_LABEL[category]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <fieldset className="grid gap-1.5" disabled={readOnly}>
                <legend className="mb-1.5 text-sm font-medium">Tono</legend>
                <div className="flex flex-wrap gap-2">
                    {ORDER_STAGE_TONES.map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-label={`Tono ${option}`}
                            aria-pressed={tone === option}
                            onClick={() => set({ color: option })}
                            className={cn(
                                'size-6 rounded-full border border-black/10 disabled:cursor-not-allowed',
                                orderStageToneClasses(option).dot,
                                tone === option && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                            )}
                        />
                    ))}
                </div>
            </fieldset>
            <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                        checked={state.isInitial ?? false}
                        disabled={readOnly}
                        onCheckedChange={(checked) => set({ isInitial: checked === true })}
                    />
                    Inicial
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                        checked={state.isFinal ?? false}
                        disabled={readOnly}
                        onCheckedChange={(checked) => set({ isFinal: checked === true })}
                    />
                    Final
                </label>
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
                <p className="text-xs text-muted-foreground">
                    El camino es la fila central del lienzo. En automático va el recorrido más largo de la entrada al cierre, sin bloqueos.
                </p>
            </div>

            <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-foreground/80">Requisitos para salir</span>
                {requirements.length === 0 && (
                    <p className="text-xs text-muted-foreground">Esta etapa no pide requisitos.</p>
                )}
                <ul className="flex flex-col gap-1.5">
                    {requirements.map((requirement) => (
                        <li
                            key={requirement.code}
                            className={cn(
                                'flex items-start gap-2 rounded-lg border px-3 py-2 text-sm',
                                requirement.kind === 'MANUAL' ? 'border-primary/40 bg-primary/5' : 'border-border',
                            )}
                        >
                            {requirement.kind === 'MANUAL' ? (
                                <UserCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                            ) : (
                                <Settings2 aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="min-w-0 flex-1">
                                {requirement.label}
                                <span className="block text-xs text-muted-foreground">
                                    {requirement.kind === 'MANUAL'
                                        ? `Manual · ${requirement.permission}`
                                        : `Automático · ${catalog.checks.find((check) => check.key === requirement.check)?.label ?? requirement.check}`}
                                </span>
                            </span>
                            {!readOnly && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    aria-label={`Quitar ${requirement.label}`}
                                    onClick={() =>
                                        set({ requirements: requirements.filter((r) => r.code !== requirement.code) })
                                    }
                                >
                                    <Trash2 />
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
                {!readOnly && (
                    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
                        <div className="grid grid-cols-2 gap-2">
                            <Select value={newKind} onValueChange={(value) => setNewKind(value as 'AUTO' | 'MANUAL')}>
                                <SelectTrigger aria-label="Tipo de requisito" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="MANUAL">Manual</SelectItem>
                                    <SelectItem value="AUTO">Automático</SelectItem>
                                </SelectContent>
                            </Select>
                            {newKind === 'AUTO' ? (
                                <Select value={newCheck || undefined} onValueChange={setNewCheck}>
                                    <SelectTrigger aria-label="Comprobación" className="w-full">
                                        <SelectValue placeholder="Comprobación" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {catalog.checks.map((check) => (
                                            <SelectItem key={check.key} value={check.key}>
                                                {check.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Select value={newPermission} onValueChange={setNewPermission}>
                                    <SelectTrigger aria-label="Permiso para marcarlo" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {catalog.permissions.map((permission) => (
                                            <SelectItem key={permission} value={permission}>
                                                {permission}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <Input
                                aria-label="Nombre del requisito"
                                placeholder={newKind === 'AUTO' ? 'Nombre (opcional)' : 'Ej. Visto bueno del gerente'}
                                value={newLabel}
                                maxLength={120}
                                onChange={(e) => setNewLabel(e.target.value)}
                            />
                            <Button type="button" variant="outline" onClick={addRequirement}>
                                <Plus />
                                Agregar
                            </Button>
                        </div>
                    </div>
                )}
            </div>
            {!readOnly && (
                <Button type="button" variant="outline" className="self-start text-destructive" onClick={onDelete}>
                    <Trash2 />
                    Quitar etapa
                </Button>
            )}
        </div>
    );
}
