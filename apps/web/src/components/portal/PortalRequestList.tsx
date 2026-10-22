import { Link } from '@tanstack/react-router';
import { type WasteRequest } from '@repo/shared';
import { WasteRequestOverdueBadge, WasteRequestStatusBadge } from '../waste-request-status-badge';
import { ChevronRight } from 'lucide-react';
import { portalCurrency, portalShortDate, wasteSummary } from '../../lib/portal';
import { cn } from '../../lib/utils';
import { Card } from '../ui/card';

export function PortalRequestList({
    requests,
    activeId,
}: {
    requests: WasteRequest[];
    activeId?: string;
}) {
    return (
        <div className="flex flex-col gap-2.5">
            {requests.map((wasteRequest) => (
                <Link
                    key={wasteRequest.id}
                    to="/portal/$id"
                    params={{ id: wasteRequest.id }}
                    className="group block"
                >
                    <Card
                        size="sm"
                        className={cn(
                            'flex-row items-center gap-3 rounded-lg px-4 py-3 transition-colors group-hover:bg-muted/50',
                            activeId === wasteRequest.id && 'ring-primary/45',
                        )}
                    >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                <span className="font-mono">{wasteRequest.folio}</span>
                                <span aria-hidden="true">·</span>
                                <span>{portalShortDate.format(new Date(wasteRequest.submittedAt))}</span>
                            </div>
                            <span className="truncate text-sm font-medium text-foreground">
                                {wasteSummary(wasteRequest)}
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <WasteRequestStatusBadge
                                    status={wasteRequest.status}
                                    pendienteDeProgramacion={wasteRequest.pendienteDeProgramacion}
                                />
                                <WasteRequestOverdueBadge overdue={wasteRequest.overdue} />
                                {wasteRequest.quotedValue !== null && (
                                    <span className="text-xs text-muted-foreground">
                                        {portalCurrency.format(wasteRequest.quotedValue)}
                                    </span>
                                )}
                            </div>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Card>
                </Link>
            ))}
        </div>
    );
}
