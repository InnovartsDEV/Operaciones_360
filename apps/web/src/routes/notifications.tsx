import { formatDate, formatTime } from '@/lib/date-time';
import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { EmailLog, EmailLogStatus } from '@repo/shared';
import { AlertCircle, Info } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { PageSizeSelect } from '../components/page-size-select';
import { DEFAULT_PAGE_SIZE } from '../lib/page-size';

type NotificationsSearch = {
    clientId?: string;
};

export const Route = createFileRoute('/notifications')({
    validateSearch: (search: Record<string, unknown>): NotificationsSearch => ({
        clientId: typeof search.clientId === 'string' ? search.clientId : undefined,
    }),
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'notification', 'read');
    },
    component: NotificationsPage,
});

const ALL_STATUSES = 'all';

const STATUS_LABELS: Record<EmailLogStatus, string> = {
    QUEUED: 'En cola',
    SENT: 'Enviado',
    FAILED: 'Fallido',
};

const STATUS_VARIANTS: Record<EmailLogStatus, 'default' | 'outline' | 'destructive'> = {
    QUEUED: 'outline',
    SENT: 'default',
    FAILED: 'destructive',
};

type EmailLogResponse = { items: EmailLog[]; total: number };

function statusInfo(status: EmailLogStatus) {
    return { label: STATUS_LABELS[status], variant: STATUS_VARIANTS[status] };
}

function formatDateTime(value: Date | string) {
    const date = new Date(value);
    return `${formatDate(date)} ${formatTime(date)}`;
}

function NotificationsPage() {
    const { clientId } = Route.useSearch();
    const [status, setStatus] = useState<EmailLogStatus | ''>('');
    const [offset, setOffset] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

    const { data, isPending, error } = useQuery({
        queryKey: ['email-logs', clientId, status, offset, pageSize],
        queryFn: () => {
            const params = new URLSearchParams();
            params.set('limit', String(pageSize));
            params.set('offset', String(offset));
            if (clientId) params.set('clientId', clientId);
            if (status) params.set('status', status);
            return apiClient.get<EmailLogResponse>(`/api/email-logs?${params.toString()}`);
        },
    });

    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + pageSize, total);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Correos enviados' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Correos enviados</h1>
            </div>
            <Alert className="border-border bg-muted/50">
                <Info />
                <AlertDescription>
                    Historial de correos enviados a clientes. El estado refleja el resultado del envío SMTP en
                    el momento del envío (aceptado o rechazado por el servidor destino); no detecta rebotes
                    posteriores que el proveedor de correo reporte más tarde.
                </AlertDescription>
            </Alert>

            <div className="grid max-w-xs gap-2">
                <Label htmlFor="filter-status">Filtrar por estado</Label>
                <Select
                    value={status || ALL_STATUSES}
                    onValueChange={(value) => {
                        setStatus(value === ALL_STATUSES ? '' : (value as EmailLogStatus));
                        setOffset(0);
                    }}
                >
                    <SelectTrigger id="filter-status" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL_STATUSES}>Todos</SelectItem>
                        {(Object.keys(STATUS_LABELS) as EmailLogStatus[]).map((value) => (
                            <SelectItem key={value} value={value}>
                                {STATUS_LABELS[value]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar el historial de notificaciones.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && (!data || data.items.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin notificaciones registradas.</p>
            )}

            {!!data?.items.length && (
                <>
                    <RecordCardList>
                        {data.items.map((entry) => {
                            const info = statusInfo(entry.status);
                            return (
                                <RecordCard
                                    key={entry.id}
                                    title={entry.clientName ?? 'Correo de sistema'}
                                    subtitle={entry.template}
                                    badge={<Badge variant={info.variant}>{info.label}</Badge>}
                                    fields={[
                                        { label: 'Destinatarios', value: entry.to.join(', ') || '—' },
                                        { label: 'Fecha de envío', value: formatDateTime(entry.queuedAt) },
                                        ...(entry.status === 'FAILED' && entry.error
                                            ? [{ label: 'Error', value: entry.error }]
                                            : []),
                                    ]}
                                />
                            );
                        })}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Plantilla</TableHead>
                                    <TableHead>Destinatarios</TableHead>
                                    <TableHead>Fecha y hora de envío</TableHead>
                                    <TableHead className="text-right">Estado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody
                                variants={rowStagger}
                                initial="hidden"
                                animate="visible"
                                key={`${clientId ?? ''}-${status}-${offset}`}
                            >
                                {data.items.map((entry) => {
                                    const info = statusInfo(entry.status);
                                    return (
                                        <MotionTableRow variants={rowFade} key={entry.id}>
                                            <TableCell className="font-medium text-foreground">
                                                {entry.clientName ?? (
                                                    <span className="text-muted-foreground">Correo de sistema</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-muted-foreground">{entry.template}</TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {entry.to.join(', ') || '—'}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-muted-foreground">
                                                {formatDateTime(entry.queuedAt)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Badge variant={info.variant}>{info.label}</Badge>
                                            </TableCell>
                                        </MotionTableRow>
                                    );
                                })}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                            <span>
                                {from}–{to} de {total}
                            </span>
                            <PageSizeSelect
                                id="email-logs-page-size"
                                value={pageSize}
                                onChange={(value) => {
                                    setPageSize(value);
                                    setOffset(0);
                                }}
                            />
                        </div>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={offset === 0}
                                onClick={() => setOffset(Math.max(0, offset - pageSize))}
                            >
                                Anterior
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={offset + pageSize >= total}
                                onClick={() => setOffset(offset + pageSize)}
                            >
                                Siguiente
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </AppLayout>
    );
}
