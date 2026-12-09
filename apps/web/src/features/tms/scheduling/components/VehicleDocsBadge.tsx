import type { VehicleDocumentView } from '@repo/shared';
import { cn } from '@/lib/utils';
import {
    summarizeVehicleDocumentsTraffic,
    VEHICLE_DOCUMENT_TRAFFIC_CLASS,
    VEHICLE_DOCUMENT_TRAFFIC_DOT_CLASS,
} from '@/features/tms/fleet/lib/vehicle-documents';

export function VehicleDocsBadge({
    documents,
    className,
}: {
    documents: VehicleDocumentView[] | undefined;
    className?: string;
}) {
    const { level, label } = summarizeVehicleDocumentsTraffic(documents);
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[11px] font-medium leading-none',
                VEHICLE_DOCUMENT_TRAFFIC_CLASS[level],
                className,
            )}
        >
            <span aria-hidden="true" className={cn('size-1.5 rounded-full', VEHICLE_DOCUMENT_TRAFFIC_DOT_CLASS[level])} />
            {label}
        </span>
    );
}
