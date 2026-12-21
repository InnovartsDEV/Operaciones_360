import type { VehicleDocumentStatus, VehicleDocumentView } from '@repo/shared';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, FileX2, Trash2, Upload, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '../../../../../components/ui/badge';
import { Button } from '../../../../../components/ui/button';
import { cn } from '../../../../../lib/utils';
import {
    formatExpiryDate,
    VEHICLE_DOCUMENT_STATUS_CLASS,
    vehicleDocumentStatusLabel,
} from '../../lib/vehicle-documents';

const STATUS_ICON: Record<VehicleDocumentStatus, LucideIcon> = {
    VIGENTE: CheckCircle2,
    POR_VENCER: AlertTriangle,
    VENCIDO: XCircle,
    SIN_DOCUMENTO: FileX2,
};

const ACCENT_CLASS: Record<VehicleDocumentStatus, string> = {
    VIGENTE: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
    POR_VENCER: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    VENCIDO: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    SIN_DOCUMENTO: 'bg-muted text-muted-foreground',
};

export function VehicleDocumentStatusBadge({
    document,
    className,
}: {
    document: Pick<VehicleDocumentView, 'status' | 'daysRemaining'>;
    className?: string;
}) {
    const Icon = STATUS_ICON[document.status];
    return (
        <Badge className={cn('shrink-0', VEHICLE_DOCUMENT_STATUS_CLASS[document.status], className)}>
            <Icon aria-hidden="true" />
            {vehicleDocumentStatusLabel(document)}
        </Badge>
    );
}

export function VehicleDocumentRow({
    document,
    fileUrl,
    onUpload,
    onDelete,
    deleting = false,
}: {
    document: VehicleDocumentView;
    fileUrl: string;
    onUpload?: () => void;
    onDelete?: () => void;
    deleting?: boolean;
}) {
    const hasFile = document.hasFile;

    return (
        <li className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                    className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-lg',
                        ACCENT_CLASS[document.status],
                    )}
                >
                    <FileText className="size-5" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-sm font-semibold text-foreground">{document.label}</p>
                        <VehicleDocumentStatusBadge document={document} />
                        {document.required === false && <Badge variant="outline">Opcional</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                        {document.expiresAt ? `Vence el ${formatExpiryDate(document.expiresAt)}` : 'Sin fecha de vencimiento'}
                        {document.uploadedBy && (
                            <span> · Cargado por {document.uploadedBy === 'DRIVER' ? 'el conductor' : 'el personal'}</span>
                        )}
                    </p>
                    {hasFile && (
                        <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex w-fit max-w-full items-center gap-1.5 rounded-sm text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            title="Ver o descargar"
                        >
                            <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{document.fileName ?? 'Ver archivo'}</span>
                        </a>
                    )}
                </div>
            </div>
            {(onUpload || onDelete) && (
                <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                    {onUpload && (
                        <Button
                            type="button"
                            variant={hasFile ? 'outline' : 'default'}
                            size="sm"
                            className="h-9 flex-1 sm:flex-none"
                            onClick={onUpload}
                        >
                            <Upload />
                            {hasFile ? 'Reemplazar' : 'Cargar'}
                        </Button>
                    )}
                    {onDelete && hasFile && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive hover:text-destructive"
                            disabled={deleting}
                            onClick={onDelete}
                        >
                            <Trash2 />
                            <span className="sr-only">Eliminar {document.label}</span>
                        </Button>
                    )}
                </div>
            )}
        </li>
    );
}
