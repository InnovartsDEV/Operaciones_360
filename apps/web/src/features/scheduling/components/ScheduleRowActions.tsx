import { isScheduledServiceCompleted, type ScheduleServiceRow, type ScheduledService } from '@repo/shared';
import { ArrowRightLeft, Ban, CheckCircle2, Eye, Flag, Pencil } from 'lucide-react';
import { RowActions, type RowAction } from '@/components/row-actions';
import { isServiceEditable } from '../lib/service-origin';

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

    const items: RowAction[] = [
        {
            label: 'Ver detalle',
            icon: Eye,
            onSelect: () => handlers.onOpenDetail(service),
        },
        ...(hasEditActions
            ? [
                  {
                      label: 'Editar servicio',
                      icon: Pencil,
                      disabled: !isOnline,
                      separatorBefore: true,
                      onSelect: () => handlers.onEdit(service),
                  },
              ]
            : []),
        ...(showPriority
            ? [
                  {
                      label: 'Cambiar prioridad',
                      icon: Flag,
                      onSelect: () => handlers.onOpenPriority(service),
                  },
              ]
            : []),
        ...(showReassign
            ? [
                  {
                      label: 'Cambiar vehículo',
                      icon: ArrowRightLeft,
                      onSelect: () => handlers.onReassignVehicle(service),
                  },
              ]
            : []),
        ...(showResult
            ? [
                  {
                      label: service.result ? 'Editar resultado' : 'Registrar resultado',
                      icon: CheckCircle2,
                      onSelect: () => handlers.onOpenResult(service),
                  },
              ]
            : []),
        ...(showExclude
            ? [
                  {
                      label: 'Excluir para esta fecha',
                      icon: Ban,
                      destructive: true,
                      separatorBefore: hasDestructive,
                      onSelect: () => handlers.onExclude(service),
                  },
              ]
            : []),
        ...(showCancel
            ? [
                  {
                      label: 'Cancelar servicio',
                      icon: Ban,
                      destructive: true,
                      separatorBefore: hasDestructive && !showExclude,
                      onSelect: () => handlers.onCancel(service),
                  },
              ]
            : []),
    ];

    return <RowActions items={items} label="Acciones del servicio" />;
}
