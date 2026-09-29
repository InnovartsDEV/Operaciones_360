import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { AuditLog } from '@repo/shared';
import { AlertCircle, Eye, Info } from 'lucide-react';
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
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AuditLogDetailDialog } from '../components/AuditLogDetailDialog';
import {
    actionInfo,
    auditChangeSummary,
    auditDisplayName,
    entityLabel,
} from '../lib/audit-log';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';

export const Route = createFileRoute('/audit-log')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'auditLog', 'read');
    },
    component: AuditLogPage,
});

const ALL_ENTITIES = 'all';
const PAGE_SIZE = 50;

type EntityTypeCount = { entityType: string; count: number };

type AuditLogResponse = { items: AuditLog[]; total: number };

function AuditLogPage() {
    const [entityType, setEntityType] = useState('');
    const [detailTarget, setDetailTarget] = useState<AuditLog | null>(null);
    const [offset, setOffset] = useState(0);

    const { data, isPending, error } = useQuery({
        queryKey: ['audit-logs', entityType, offset],
        queryFn: () =>
            apiClient.get<AuditLogResponse>(
                `/api/audit-logs?limit=${PAGE_SIZE}&offset=${offset}${entityType ? `&entityType=${entityType}` : ''}`,
            ),
    });

    const entityTypesQuery = useQuery({
        queryKey: ['audit-logs', 'entity-types'],
        queryFn: () => apiClient.get<EntityTypeCount[]>('/api/audit-logs/entity-types'),
    });

    const entityOptions = entityTypesQuery.data ?? [];

    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + PAGE_SIZE, total);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Auditoría' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Auditoría</h1>
            </div>
            <Alert className="border-border bg-muted/50">
                <Info />
                <AlertDescription>
                    Registro de cambios realizados sobre los datos de la organización: quién hizo qué
                    y cuándo.
                </AlertDescription>
            </Alert>

            <div className="grid max-w-xs gap-2">
                <Label htmlFor="filter-entity">Filtrar por entidad</Label>
                <Select
                    value={entityType || ALL_ENTITIES}
                    onValueChange={(value) => {
                        setEntityType(value === ALL_ENTITIES ? '' : value);
                        setOffset(0);
                    }}
                >
                    <SelectTrigger id="filter-entity" className="w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL_ENTITIES}>Todas</SelectItem>
                        {entityOptions.map(({ entityType: type, count }) => (
                            <SelectItem key={type} value={type}>
                                {entityLabel(type)} ({count})
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudo cargar la auditoría.'}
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
                <p className="py-8 text-center text-sm text-muted-foreground">Sin eventos registrados.</p>
            )}

            <ResponsiveDialog open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
                <ResponsiveDialogContent size="detail" className="max-h-[85vh] overflow-y-auto">
                    {detailTarget && <AuditLogDetailDialog entry={detailTarget} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {!!data?.items.length && (
                <>
                    <RecordCardList>
                        {data.items.map((entry) => {
                            const info = actionInfo(entry.action);
                            const entityName = auditDisplayName(entry);
                            const summary = auditChangeSummary(entry);
                            return (
                                <RecordCard
                                    key={entry.id}
                                    title={entityLabel(entry.entityType)}
                                    subtitle={entityName ?? undefined}
                                    badge={<Badge variant={info.variant}>{info.label}</Badge>}
                                    fields={[
                                        {
                                            label: 'Fecha',
                                            value: `${new Date(entry.createdAt).toLocaleDateString('es-CO')} ${new Date(entry.createdAt).toLocaleTimeString('es-CO')}`,
                                        },
                                        { label: 'Actor', value: entry.actorName ?? '—' },
                                        { label: 'Resumen', value: summary || undefined },
                                    ]}
                                    actions={
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            title="Ver detalle"
                                            onClick={() => setDetailTarget(entry)}
                                        >
                                            <Eye />
                                            <span className="sr-only">Ver detalle</span>
                                        </Button>
                                    }
                                />
                            );
                        })}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Acción</TableHead>
                                    <TableHead>Entidad</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead className="text-right">Detalle</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody
                                variants={rowStagger}
                                initial="hidden"
                                animate="visible"
                                key={`${entityType}-${offset}`}
                            >
                                {data.items.map((entry) => {
                                    const info = actionInfo(entry.action);
                                    const entityName = auditDisplayName(entry);
                                    const summary = auditChangeSummary(entry);
                                    return (
                                        <MotionTableRow variants={rowFade} key={entry.id}>
                                            <TableCell className="whitespace-nowrap text-muted-foreground">
                                                {new Date(entry.createdAt).toLocaleDateString('es-CO')}
                                                <span className="ml-1">{new Date(entry.createdAt).toLocaleTimeString('es-CO')}</span>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={info.variant}>{info.label}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col">
                                                    <span className="font-medium text-foreground">
                                                        {entityLabel(entry.entityType)}
                                                    </span>
                                                    {entityName && (
                                                        <span className="text-sm text-muted-foreground">
                                                            {entityName}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                {entry.actorName ? (
                                                    <span className="text-foreground">{entry.actorName}</span>
                                                ) : (
                                                    <span className="text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center justify-end gap-2">
                                                    {summary && (
                                                        <span className="text-sm text-muted-foreground">
                                                            {summary}
                                                        </span>
                                                    )}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        title="Ver detalle"
                                                        onClick={() => setDetailTarget(entry)}
                                                    >
                                                        <Eye />
                                                        <span className="sr-only">Ver detalle</span>
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </MotionTableRow>
                                    );
                                })}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                        <span>
                            {from}–{to} de {total}
                        </span>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={offset === 0}
                                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                            >
                                Anterior
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={offset + PAGE_SIZE >= total}
                                onClick={() => setOffset(offset + PAGE_SIZE)}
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
