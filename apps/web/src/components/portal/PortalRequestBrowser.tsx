import { useState } from 'react';
import type { WasteRequest } from '@repo/shared';
import { Inbox } from 'lucide-react';
import { isOpenRequest, needsClientResponse, type WasteTypeNames } from '../../lib/portal';
import { PortalRequestList } from './PortalRequestList';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

type PortalFilter = 'accion' | 'curso' | 'todas';

const triggerClasses = 'text-xs data-active:shadow-none data-active:ring-1 data-active:ring-foreground/10 px-2';

export function PortalRequestBrowser({
    requests,
    wasteTypeNames,
    activeId,
}: {
    requests: WasteRequest[];
    wasteTypeNames?: WasteTypeNames;
    activeId?: string;
}) {
    const [filter, setFilter] = useState<PortalFilter | null>(null);

    const awaiting = requests.filter(needsClientResponse);
    const open = requests.filter(isOpenRequest);
    const activeFilter: PortalFilter = filter ?? (awaiting.length ? 'accion' : 'curso');
    const visible =
        activeFilter === 'accion' ? awaiting : activeFilter === 'curso' ? open : requests;

    return (
        <div className="flex flex-col gap-3.5">
            <Tabs value={activeFilter} onValueChange={(value) => setFilter(value as PortalFilter)}>
                <TabsList className="flex items-center gap-2">
                    <TabsTrigger value="accion" className={triggerClasses}>
                        Acción · {awaiting.length}
                    </TabsTrigger>
                    <TabsTrigger value="curso" className={triggerClasses}>
                        En curso · {open.length}
                    </TabsTrigger>
                    <TabsTrigger value="todas" className={triggerClasses}>
                        Todas · {requests.length}
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            {!!visible.length && (
                <PortalRequestList
                    requests={visible}
                    wasteTypeNames={wasteTypeNames}
                    activeId={activeId}
                />
            )}

            {!visible.length && (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-12 text-center">
                    <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                        <Inbox className="size-5 text-muted-foreground" />
                    </div>
                    <div className="flex flex-col gap-1">
                        <p className="text-sm font-medium text-foreground">Nada en este filtro</p>
                        <p className="text-sm text-muted-foreground">
                            Cambia de filtro para ver el resto de tus solicitudes.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
