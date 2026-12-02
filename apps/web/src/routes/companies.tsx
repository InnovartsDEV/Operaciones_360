import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_LABELS, type Organization } from '@repo/shared';
import { AlertCircle, SlidersHorizontal } from 'lucide-react';
import { apiClient, type ApiError } from '../lib/api-client';
import {
    FLEET_OPTIONS,
    MODULE_OPTIONS,
    organizationConfigQueryOptions,
    type OrganizationConfig,
} from '../lib/organization-config';
import { requireSuperAdmin } from '../lib/route-guards';
import { rowFade, rowStagger } from '../lib/motion';
import { AppLayout } from '../components/AppLayout';
import { OrganizationConfigForm } from '../components/forms/OrganizationConfigForm';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { OfflineOrSkeleton } from '../components/pwa/OfflineOrSkeleton';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { ResponsiveDialog, ResponsiveDialogContent } from '../components/responsive-dialog';
import { RowActions } from '../components/row-actions';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { Table, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

export const Route = createFileRoute('/companies')({
    beforeLoad: async ({ context }) => {
        await requireSuperAdmin(context.queryClient);
    },
    component: CompaniesPage,
});

type ConfigState = { config?: OrganizationConfig; failed: boolean };

function ModulesSummary({ config, failed }: ConfigState) {
    if (failed) return <span className="text-sm text-destructive">No se pudo cargar</span>;
    if (!config) return <Skeleton className="h-5 w-32" />;
    const active = MODULE_OPTIONS.filter(({ code }) => config.modules.includes(code));
    if (!active.length) return <span className="text-muted-foreground">Ninguno</span>;
    return (
        <span className="flex flex-wrap gap-1">
            {active.map(({ code }) => (
                <Badge key={code} variant="outline">
                    {ORGANIZATION_MODULE_LABELS[code]}
                </Badge>
            ))}
        </span>
    );
}

function FleetSummary({ config, failed }: ConfigState) {
    if (failed) return <span className="text-sm text-destructive">No se pudo cargar</span>;
    if (!config) return <Skeleton className="h-5 w-32" />;
    const required = FLEET_OPTIONS.filter(({ key }) => config.fleet[key]).map(({ label }) => label);
    return <span className="text-muted-foreground">{required.length ? required.join(', ') : 'Ninguno'}</span>;
}

function CompaniesPage() {
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<{ organization: Organization; config: OrganizationConfig } | null>(null);
    const {
        data: organizations,
        isPending,
        error,
    } = useQuery({
        queryKey: ['admin-organizations'],
        queryFn: () => apiClient.get<Organization[]>('/api/admin/organizations'),
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        const list = organizations ?? [];
        if (!term) return list;
        return list.filter((org) =>
            [org.name, org.slug, org.nit].some((value) => (value ?? '').toLowerCase().includes(term)),
        );
    }, [organizations, search]);

    const configs = useQueries({ queries: filtered.map((org) => organizationConfigQueryOptions(org.id)) });

    const rows = filtered.map((organization, index) => {
        const { data: config, isError } = configs[index];
        return {
            organization,
            state: { config, failed: isError && !config },
            actions: (
                <RowActions
                    label={`Acciones de ${organization.name}`}
                    items={[
                        {
                            label: 'Configurar',
                            icon: SlidersHorizontal,
                            disabled: !config,
                            onSelect: () => {
                                if (config) setEditing({ organization, config });
                            },
                        },
                    ]}
                />
            ),
        };
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Empresas' }]}>
            <h1 className="text-2xl font-semibold text-foreground">Empresas</h1>

            <div className="grid max-w-xs gap-2">
                <Input
                    aria-label="Buscar empresa"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, slug o NIT"
                />
            </div>

            <ResponsiveDialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
                <ResponsiveDialogContent>
                    {editing && (
                        <OrganizationConfigForm
                            key={editing.organization.id}
                            organization={editing.organization}
                            config={editing.config}
                            onDone={() => setEditing(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar las empresas.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {organizations && !rows.length && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                    {organizations.length
                        ? 'No hay empresas que coincidan con la búsqueda.'
                        : 'Todavía no hay empresas.'}
                </p>
            )}

            {!!rows.length && (
                <RecordCardList>
                    {rows.map(({ organization, state, actions }) => (
                        <RecordCard
                            key={organization.id}
                            title={organization.name}
                            subtitle={organization.nit ? `NIT ${organization.nit}` : undefined}
                            fields={[
                                { label: 'Módulos', value: <ModulesSummary {...state} /> },
                                { label: 'Obligatorio', value: <FleetSummary {...state} /> },
                            ]}
                            actions={actions}
                        />
                    ))}
                </RecordCardList>
            )}

            {!!rows.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>NIT</TableHead>
                                <TableHead>Módulos</TableHead>
                                <TableHead>Datos obligatorios del vehículo</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {rows.map(({ organization, state, actions }) => (
                                <MotionTableRow variants={rowFade} key={organization.id}>
                                    <TableCell>{actions}</TableCell>
                                    <TableCell>{organization.name}</TableCell>
                                    <TableCell className="font-mono text-xs text-muted-foreground">
                                        {organization.nit ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                        <ModulesSummary {...state} />
                                    </TableCell>
                                    <TableCell>
                                        <FleetSummary {...state} />
                                    </TableCell>
                                </MotionTableRow>
                            ))}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}
        </AppLayout>
    );
}
