import { useState } from 'react';
import { CheckCircle2, ChevronDown, CircleDashed, CircleHelp } from 'lucide-react';
import { toast } from 'sonner';
import type { OrderWorkflowActionView, OrderWorkflowRequirementView } from '@repo/shared';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/date-time';
import { ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { Button } from '../../../../components/ui/button';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../../components/ui/collapsible';
import { useOrderTransitions, useToggleOrderRequirement } from '../api/workflow';

export function usePermissionString() {
    const { can } = usePermissions();
    return (permission: string | null | undefined) => {
        if (!permission) return true;
        const [resource, action] = permission.split(':');
        return can(resource as never, action as never);
    };
}

function RequirementRow({
    orderId,
    requirement,
}: {
    orderId: string;
    requirement: OrderWorkflowRequirementView;
}) {
    const hasPermission = usePermissionString();
    const toggle = useToggleOrderRequirement(orderId);
    const manual = requirement.kind === 'MANUAL';
    const Icon = requirement.met === null ? CircleHelp : requirement.met ? CheckCircle2 : CircleDashed;
    return (
        <li className="flex items-start gap-2 text-sm">
            {manual ? (
                <Checkbox
                    className="mt-0.5"
                    checked={requirement.met === true}
                    disabled={!hasPermission(requirement.permission) || toggle.isPending}
                    aria-label={requirement.label}
                    onCheckedChange={(checked) =>
                        toggle.mutate(
                            { code: requirement.code, checked: checked === true },
                            {
                                onError: (error) =>
                                    toast.error((error as ApiError).message ?? 'No se pudo marcar el requisito.'),
                            },
                        )
                    }
                />
            ) : (
                <Icon
                    aria-hidden
                    className={cn(
                        'mt-0.5 size-4 shrink-0',
                        requirement.met === true
                            ? 'text-muted-foreground'
                            : requirement.met === false
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-muted-foreground/60',
                    )}
                />
            )}
            <span className="flex min-w-0 flex-col">
                <span className={requirement.met === true ? 'text-muted-foreground' : 'text-foreground'}>
                    {requirement.label}
                </span>
                {manual && requirement.checkedAt && (
                    <span className="text-xs text-muted-foreground">
                        Marcado el {formatDateTime(requirement.checkedAt, { dateStyle: 'medium', timeStyle: 'short' })}
                        {requirement.note ? ` · ${requirement.note}` : ''}
                    </span>
                )}
                {requirement.met === null && (
                    <span className="text-xs text-muted-foreground">Se comprueba al ejecutar la acción</span>
                )}
            </span>
        </li>
    );
}

export function OrderNextStepPanel({
    orderId,
    canAct,
    onAction,
}: {
    orderId: string;
    canAct: boolean;
    onAction: (action: OrderWorkflowActionView) => void;
}) {
    const [open, setOpen] = useState(false);
    const { data } = useOrderTransitions(orderId);
    if (!data) return null;
    const requirements = data.requirements;
    const actions = canAct ? data.actions.filter((action) => action.allowed) : [];
    if (requirements.length === 0 && actions.length === 0) return null;
    const met = requirements.filter((requirement) => requirement.met === true).length;

    return (
        <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border border-border">
            <CollapsibleTrigger asChild>
                <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-foreground"
                >
                    <span>Qué falta para avanzar</span>
                    <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                        {requirements.length > 0 && `${met} de ${requirements.length} listos`}
                        <ChevronDown aria-hidden className={cn('size-4 transition-transform', open && 'rotate-180')} />
                    </span>
                </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-3 border-t border-border px-3 py-3">
                {requirements.length > 0 ? (
                    <ul className="flex flex-col gap-2">
                        {requirements.map((requirement) => (
                            <RequirementRow key={requirement.code} orderId={orderId} requirement={requirement} />
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted-foreground">Esta etapa no pide requisitos.</p>
                )}
                {actions.length > 0 && (
                    <div className="flex flex-col gap-2">
                        <span className="text-xs font-medium text-muted-foreground">Siguiente paso</span>
                        <div className="flex flex-wrap gap-2">
                            {actions.map((action) => (
                                <div key={action.action} className="flex flex-col gap-1">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={action.missing.length > 0}
                                        onClick={() => onAction(action)}
                                    >
                                        {action.label}
                                    </Button>
                                    {action.missing.length > 0 && (
                                        <span className="max-w-56 text-xs text-muted-foreground">
                                            Falta: {action.missing.map((item) => item.label.toLowerCase()).join(', ')}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </CollapsibleContent>
        </Collapsible>
    );
}
