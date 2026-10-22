import { useState } from 'react';
import {
    WASTE_REQUEST_DISPLAY_STATUSES,
    WASTE_REQUEST_DISPLAY_STATUS_LABEL,
    resolveWasteRequestDisplayStatus,
    type WasteRequest,
    type WasteRequestDisplayStatus,
} from '@repo/shared';
import { Inbox } from 'lucide-react';
import { PortalRequestList } from './PortalRequestList';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

type PortalStatusFilter = WasteRequestDisplayStatus | 'TODAS';

const PORTAL_FILTER_STATUSES = WASTE_REQUEST_DISPLAY_STATUSES.filter(
    (status) => status !== 'PENDIENTE_VALIDACION_CREACION',
);

function portalDisplayStatus(wasteRequest: WasteRequest): WasteRequestDisplayStatus {
    return resolveWasteRequestDisplayStatus({
        status: wasteRequest.status,
        pendienteDeProgramacion: wasteRequest.pendienteDeProgramacion,
    });
}

export function PortalRequestBrowser({ requests }: { requests: WasteRequest[] }) {
    const [filter, setFilter] = useState<PortalStatusFilter>('TODAS');

    const countByStatus = new Map<WasteRequestDisplayStatus, number>();
    for (const wasteRequest of requests) {
        const status = portalDisplayStatus(wasteRequest);
        countByStatus.set(status, (countByStatus.get(status) ?? 0) + 1);
    }
    const visible =
        filter === 'TODAS'
            ? requests
            : requests.filter((wasteRequest) => portalDisplayStatus(wasteRequest) === filter);

    return (
        <div className="flex flex-col gap-3.5">
            <div className="grid gap-2 sm:w-72">
                <Label htmlFor="portal-filter-status">Estado</Label>
                <Select value={filter} onValueChange={(value) => setFilter(value as PortalStatusFilter)}>
                    <SelectTrigger id="portal-filter-status" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="TODAS">Todas · {requests.length}</SelectItem>
                        {PORTAL_FILTER_STATUSES.map((status) => (
                            <SelectItem key={status} value={status}>
                                {WASTE_REQUEST_DISPLAY_STATUS_LABEL[status]} · {countByStatus.get(status) ?? 0}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {!!visible.length && (
                <PortalRequestList requests={visible} />
            )}

            {!visible.length && (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-12 text-center">
                    <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                        <Inbox className="size-5 text-muted-foreground" />
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-sm font-medium text-foreground">No tienes solicitudes en este estado</p>
                        <p className="text-sm text-muted-foreground">
                            Elige otro estado o "Todas" para ver el resto de tus solicitudes.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
