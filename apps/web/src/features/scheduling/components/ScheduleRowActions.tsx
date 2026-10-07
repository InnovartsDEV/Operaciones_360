import { isScheduledServiceCompleted, type ScheduleServiceRow, type ScheduledService } from '@repo/shared';
import { ArrowRightLeft, Ban, CheckCircle2, Eye, Flag, MoreHorizontal, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isServiceEditable } from '../lib/service-origin';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type ScheduleRowCapabilities = {
    canExclude: boolean;
    canCancel: boolean;
    canRecordResult: boolean;
    canUpdatePriority: boolean;
    canReassignVehicle: boolean;
    canUpdate: boolean;
};

export type ScheduleRowHandlers = {
    onOpenDetail: (service: ScheduleServiceRow) => void;
    onExclude: (service: ScheduledService) => void;
    onCancel: (service: ScheduledService) => void;
    onOpenResult: (service: ScheduledService) => void;
    onOpenPriority: (service: ScheduledService) => void;
    onReassignVehicle: (service: ScheduleServiceRow) => void;
    onEdit: (service: ScheduleServiceRow) => void;
};

export function ScheduleRowActions({
    service,
    capabilities,
    handlers,
    isOnline = true,
}: {
    service: ScheduleServiceRow;
    capabilities: ScheduleRowCapabilities;
    handlers: ScheduleRowHandlers;
    isOnline?: boolean;
}) {
    const isAdHoc = service.sourceType === 'AD_HOC';
    const isLocked = isScheduledServiceCompleted(service.status);
    const showExclude = capabilities.canExclude && !isAdHoc && !isLocked;
    const showCancel = capabilities.canCancel && isAdHoc && !isLocked;
    const showResult = capabilities.canRecordResult;
    const showPriority = capabilities.canUpdatePriority && !isLocked;
    const showReassign = capabilities.canReassignVehicle && !isLocked;
    const showEdit = capabilities.canUpdate && isServiceEditable(service);
    const hasEditActions = showEdit || showPriority || showReassign || showResult;
    const hasDestructive = showExclude || showCancel;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm">
                    <MoreHorizontal />
                    <span className="sr-only">Acciones del servicio</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="start" className="w-56">
                <DropdownMenuItem onClick={() => handlers.onOpenDetail(service)}>
                    <Eye />
                    Ver detalle
                </DropdownMenuItem>
                {hasEditActions && <DropdownMenuSeparator />}
                {showEdit && (
                    <DropdownMenuItem disabled={!isOnline} onClick={() => handlers.onEdit(service)}>
                        <Pencil />
                        Editar servicio
                    </DropdownMenuItem>
                )}
                {showPriority && (
                    <DropdownMenuItem onClick={() => handlers.onOpenPriority(service)}>
                        <Flag />
                        Cambiar prioridad
                    </DropdownMenuItem>
                )}
                {showReassign && (
                    <DropdownMenuItem onClick={() => handlers.onReassignVehicle(service)}>
                        <ArrowRightLeft />
                        Cambiar vehículo
                    </DropdownMenuItem>
                )}
                {showResult && (
                    <DropdownMenuItem onClick={() => handlers.onOpenResult(service)}>
                        <CheckCircle2 />
                        {service.result ? 'Editar resultado' : 'Registrar resultado'}
                    </DropdownMenuItem>
                )}
                {hasDestructive && <DropdownMenuSeparator />}
                {showExclude && (
                    <DropdownMenuItem variant="destructive" onClick={() => handlers.onExclude(service)}>
                        <Ban />
                        Excluir para esta fecha
                    </DropdownMenuItem>
                )}
                {showCancel && (
                    <DropdownMenuItem variant="destructive" onClick={() => handlers.onCancel(service)}>
                        <Ban />
                        Cancelar servicio
                    </DropdownMenuItem>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
