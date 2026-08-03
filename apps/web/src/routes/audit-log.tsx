import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { AuditLog } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';

export const Route = createFileRoute('/audit-log')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'auditLog', 'read');
    },
    component: AuditLogPage,
});

const ALL_ENTITIES = 'all';
const ENTITY_TYPES = ['Area', 'Parameter', 'ParameterType', 'OrganizationSupportAccess'];
const PAGE_SIZE = 50;

type AuditLogResponse = { items: AuditLog[]; total: number };

function AuditLogPage() {
    const [entityType, setEntityType] = useState('');
    const [offset, setOffset] = useState(0);

    const { data, isPending, error } = useQuery({
        queryKey: ['audit-logs', entityType, offset],
        queryFn: () =>
            apiClient.get<AuditLogResponse>(
                `/api/audit-logs?limit=${PAGE_SIZE}&offset=${offset}${entityType ? `&entityType=${entityType}` : ''}`,
            ),
    });

    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + PAGE_SIZE, total);

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Auditoría' }]}>
            <h1 className="text-2xl font-semibold text-foreground">Auditoría</h1>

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
                        {ENTITY_TYPES.map((type) => (
                            <SelectItem key={type} value={type}>
                                {type}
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
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!isPending && (!data || data.items.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin eventos registrados.</p>
            )}

            {!!data?.items.length && (
                <>
                    <div className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Acción</TableHead>
                                    <TableHead>Entidad</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>IP</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody
                                variants={rowStagger}
                                initial="hidden"
                                animate="visible"
                                key={`${entityType}-${offset}`}
                            >
                                {data.items.map((entry) => (
                                    <MotionTableRow variants={rowFade} key={entry.id}>
                                        <TableCell className="text-muted-foreground">
                                            {new Date(entry.createdAt).toLocaleString()}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                                        <TableCell>
                                            {entry.entityType}
                                            {entry.entityId && (
                                                <span className="ml-1 font-mono text-xs text-muted-foreground">
                                                    {entry.entityId}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                            {entry.actorUserId ?? '—'}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {entry.ipAddress ?? '—'}
                                        </TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </div>

                    <div className="flex items-center justify-between text-sm text-muted-foreground">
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
