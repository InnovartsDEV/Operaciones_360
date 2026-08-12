import { useState, type ComponentProps } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { AuditLog } from '@repo/shared';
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
import { rowFade, rowStagger } from '../lib/motion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';

export const Route = createFileRoute('/audit-log')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'auditLog', 'read');
    },
    component: AuditLogPage,
});

const ALL_ENTITIES = 'all';
const PAGE_SIZE = 50;

const ENTITY_TYPE_LABEL: Record<string, string> = {
    Area: 'Área',
    Zone: 'Zona',
    DisposalSite: 'Sitio de disposición',
    DisposalSiteWasteType: 'Tipo de residuo del sitio',
    Scale: 'Báscula',
    Parameter: 'Parámetro',
    ParameterType: 'Tipo de parámetro',
    Member: 'Miembro',
    Role: 'Rol',
    OrganizationSupportAccess: 'Acceso de soporte',
    OrganizationBranding: 'Marca de la organización',
    User: 'Usuario',
    UserSession: 'Sesión de usuario',
    SystemSettings: 'Configuración del sistema',
    Client: 'Cliente',
    ClientTariff: 'Tarifa de cliente',
    Treatment: 'Tratamiento',
    TreatmentWasteType: 'Tipo de residuo del tratamiento',
    Tariff: 'Tarifa',
    WasteRequest: 'Solicitud de recolección',
    WasteRequestDraft: 'Borrador de solicitud',
    WasteRequestDocument: 'Documento de solicitud',
    WasteRequestNotificationSettings: 'Configuración de notificaciones',
    SiesaSync: 'Sincronización SIESA',
};

function entityLabel(entityType: string): string {
    return ENTITY_TYPE_LABEL[entityType] ?? entityType;
}

const ACTION_LABEL: Record<string, { label: string; variant: ComponentProps<typeof Badge>['variant'] }> = {
    created: { label: 'Creación', variant: 'default' },
    updated: { label: 'Actualización', variant: 'secondary' },
    deleted: { label: 'Eliminación', variant: 'destructive' },
};

function actionInfo(action: string): { label: string; variant: ComponentProps<typeof Badge>['variant'] } {
    const parts = action.split('.');
    const verb = parts[parts.length - 1] ?? action;
    return ACTION_LABEL[verb] ?? { label: action, variant: 'outline' };
}

type EntityTypeCount = { entityType: string; count: number };

type AuditLogResponse = { items: AuditLog[]; total: number };

function displayName(entry: AuditLog): string | null {
    const source = (entry.metadata?.body ?? entry.metadata?.result) as
        | Record<string, unknown>
        | undefined;
    if (!source) return null;
    for (const key of ['name', 'folio', 'code', 'title']) {
        const value = source[key];
        if (typeof value === 'string' && value.trim()) return value;
    }
    return null;
}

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
                                    <TableHead>Detalle</TableHead>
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
                                    const entityName = displayName(entry);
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
                                            <TableCell className="text-muted-foreground">
                                                {entry.ipAddress ?? '—'}
                                            </TableCell>
                                        </MotionTableRow>
                                    );
                                })}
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
