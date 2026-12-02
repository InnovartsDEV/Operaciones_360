import { useMemo, useState } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_LABELS, type Organization } from '@repo/shared';
import { AlertCircle, CheckCircle2, Eye, LifeBuoy, Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { authClient } from '../lib/auth-client';
import { switchOrganization } from '../lib/organization';
import {
    FLEET_OPTIONS,
    MODULE_OPTIONS,
    organizationConfigQueryOptions,
    type OrganizationConfig,
} from '../lib/organization-config';
import { usePermissions } from '../lib/permissions';
import { isOrgAdmin } from '../lib/roles';
import { useOnlineStatus } from '../hooks/use-online-status';
import { requireStaffSession } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
import { OrganizationConfigView } from '../components/OrganizationConfigView';
import { OrganizationConfigForm } from '../components/forms/OrganizationConfigForm';
import { OrganizationForm, type OrganizationTarget } from '../components/forms/OrganizationForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { RowActions, type RowAction } from '../components/row-actions';

export const Route = createFileRoute('/organizations')({
    beforeLoad: async ({ context }) => {
        await requireStaffSession(context.queryClient);
    },
    component: OrganizationsPage,
});

type ConfigState = { config?: OrganizationConfig; failed: boolean };

function ConfigSummary({ config, failed, kind }: ConfigState & { kind: 'modules' | 'fleet' }) {
    if (failed) return <span className="text-sm text-destructive">No se pudo cargar</span>;
    if (!config) return <Skeleton className="h-5 w-32" />;
    if (kind === 'fleet') {
        const required = FLEET_OPTIONS.filter(({ key }) => config.fleet[key]).map(({ label }) => label);
        return <span className="text-muted-foreground">{required.length ? required.join(', ') : 'Ninguno'}</span>;
    }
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

function OrganizationsPage() {
    const queryClient = useQueryClient();
    const router = useRouter();
    const { can, isSuperAdmin, role } = usePermissions();
    const isOnline = useOnlineStatus();
    const {
        data: ownOrganizations,
        isPending: ownLoading,
        refetch: refetchOrganizations,
    } = authClient.useListOrganizations();
    const { data: activeOrganization, refetch: refetchActiveOrganization } = authClient.useActiveOrganization();
    const allOrganizations = useQuery({
        queryKey: ['admin-organizations'],
        queryFn: () => apiClient.get<Organization[]>('/api/admin/organizations'),
        enabled: isSuperAdmin,
    });
    const organizations = isSuperAdmin ? (allOrganizations.data ?? ownOrganizations) : ownOrganizations;
    const organizationsLoading = ownLoading || (isSuperAdmin && allOrganizations.isLoading);
    const ownIds = useMemo(() => new Set((ownOrganizations ?? []).map((org) => org.id)), [ownOrganizations]);
    const [configuring, setConfiguring] = useState<{
        organization: OrganizationTarget;
        config: OrganizationConfig;
    } | null>(null);
    const [viewing, setViewing] = useState<OrganizationTarget | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [editingOrganization, setEditingOrganization] = useState<OrganizationTarget | null>(null);
    const [search, setSearch] = useState('');

    const setActive = useMutation({
        mutationFn: (variables: { organizationId: string; support?: boolean }) =>
            switchOrganization(queryClient, router, variables),
    });

    const switchError = setActive.error as { message?: string } | null;

    const filteredOrganizations = useMemo(() => {
        const term = search.trim().toLowerCase();
        const list = organizations ?? [];
        if (!term) return list;
        return list.filter((org) =>
            [org.name, org.slug, org.nit].some((value) =>
                (value ?? '').toLowerCase().includes(term),
            ),
        );
    }, [organizations, search]);

    const configQueries = useQueries({
        queries: isSuperAdmin ? filteredOrganizations.map((org) => organizationConfigQueryOptions(org.id)) : [],
    });
    const configStates = new Map<string, ConfigState>(
        configQueries.map(({ data, isError }, index) => [
            filteredOrganizations[index].id,
            { config: data, failed: isError && !data },
        ]),
    );
    const configOf = (organizationId: string): ConfigState => configStates.get(organizationId) ?? { failed: false };

    const canEdit = (organizationId: string) =>
        (isSuperAdmin && ownIds.has(organizationId)) ||
        (organizationId === activeOrganization?.id && can('organization', 'update'));

    const openCreate = () => {
        setEditingOrganization(null);
        setShowForm(true);
    };

    const openEdit = (organization: OrganizationTarget) => {
        setEditingOrganization(organization);
        setShowForm(true);
    };

    const handleFormDone = async () => {
        setShowForm(false);
        setEditingOrganization(null);
        await refetchOrganizations();
        await refetchActiveOrganization();
        await queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
    };

    const buildActions = (org: OrganizationTarget, isActive: boolean): RowAction[] => [
        ...(!isActive
            ? [
                  {
                      label: ownIds.has(org.id) ? 'Activar' : 'Entrar en modo soporte',
                      icon: ownIds.has(org.id) ? CheckCircle2 : LifeBuoy,
                      disabled: setActive.isPending,
                      onSelect: () =>
                          setActive.mutate({ organizationId: org.id, support: !ownIds.has(org.id) }),
                  },
              ]
            : []),
        ...(canEdit(org.id)
            ? [
                  {
                      label: 'Editar',
                      icon: Pencil,
                      onSelect: () => openEdit(org),
                  },
              ]
            : []),
        ...(isSuperAdmin
            ? [
                  {
                      label: 'Configurar',
                      icon: SlidersHorizontal,
                      disabled: !configOf(org.id).config,
                      onSelect: () => {
                          const { config } = configOf(org.id);
                          if (config) setConfiguring({ organization: org, config });
                      },
                  },
              ]
            : []),
        ...(!isSuperAdmin && isActive && isOrgAdmin(role)
            ? [
                  {
                      label: 'Ver configuración',
                      icon: Eye,
                      onSelect: () => setViewing(org),
                  },
              ]
            : []),
    ];

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio' }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">Organizaciones</h1>
                {isSuperAdmin && (
                    <Button disabled={!isOnline} onClick={openCreate}>
                        <Plus />
                        Crear organización
                    </Button>
                )}
            </div>

            <div className="grid max-w-xs gap-2">
                <Input
                    id="filter-search-organizations"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, slug o NIT"
                />
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent>
                    <OrganizationForm organization={editingOrganization ?? undefined} onDone={handleFormDone} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!configuring} onOpenChange={(open) => !open && setConfiguring(null)}>
                <ResponsiveDialogContent>
                    {configuring && (
                        <OrganizationConfigForm
                            key={configuring.organization.id}
                            organization={configuring.organization}
                            config={configuring.config}
                            onDone={() => setConfiguring(null)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
                <ResponsiveDialogContent>
                    {viewing && <OrganizationConfigView organization={viewing} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {isSuperAdmin && allOrganizations.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {allOrganizations.error.message || 'No se pudieron cargar todas las organizaciones.'}
                    </AlertDescription>
                </Alert>
            )}

            {switchError && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {switchError.message ?? 'No se pudo cambiar de organización.'}
                    </AlertDescription>
                </Alert>
            )}

            {organizationsLoading && (
                <div className="flex flex-col gap-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </div>
            )}

            {!organizationsLoading && !organizations?.length && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                    Todavía no tenés organizaciones.
                </p>
            )}

            {!!organizations?.length && !filteredOrganizations.length && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                    No hay organizaciones que coincidan con la búsqueda.
                </p>
            )}

            {!!filteredOrganizations.length && (
                <RecordCardList>
                    {filteredOrganizations.map((org) => {
                        const isActive = org.id === activeOrganization?.id;
                        return (
                            <RecordCard
                                key={org.id}
                                title={org.name}
                                subtitle={
                                    <span className="font-mono text-xs">
                                        {org.slug}
                                        {org.nit ? ` · NIT ${org.nit}` : ''}
                                    </span>
                                }
                                badge={
                                    <Badge variant={isActive ? 'default' : 'outline'}>
                                        {isActive ? 'Activa' : 'Inactiva'}
                                    </Badge>
                                }
                                fields={
                                    isSuperAdmin
                                        ? [
                                              {
                                                  label: 'Módulos',
                                                  value: <ConfigSummary {...configOf(org.id)} kind="modules" />,
                                              },
                                              {
                                                  label: 'Obligatorio',
                                                  value: <ConfigSummary {...configOf(org.id)} kind="fleet" />,
                                              },
                                          ]
                                        : undefined
                                }
                                actions={
                                    <RowActions
                                        label="Acciones de la organización"
                                        items={buildActions(org, isActive)}
                                    />
                                }
                            />
                        );
                    })}
                </RecordCardList>
            )}

            {!!filteredOrganizations.length && (
                <DesktopOnly className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Acciones</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Slug</TableHead>
                                <TableHead>NIT</TableHead>
                                <TableHead>Estado</TableHead>
                                {isSuperAdmin && <TableHead>Módulos</TableHead>}
                                {isSuperAdmin && <TableHead>Datos obligatorios del vehículo</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {filteredOrganizations.map((org) => {
                                const isActive = org.id === activeOrganization?.id;
                                return (
                                    <MotionTableRow variants={rowFade} key={org.id}>
                                        <TableCell>
                                            <RowActions
                                                label="Acciones de la organización"
                                                items={buildActions(org, isActive)}
                                            />
                                        </TableCell>
                                        <TableCell>{org.name}</TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                            {org.slug}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                            {org.nit ?? '—'}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={isActive ? 'default' : 'outline'}>
                                                {isActive ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        </TableCell>
                                        {isSuperAdmin && (
                                            <TableCell>
                                                <ConfigSummary {...configOf(org.id)} kind="modules" />
                                            </TableCell>
                                        )}
                                        {isSuperAdmin && (
                                            <TableCell>
                                                <ConfigSummary {...configOf(org.id)} kind="fleet" />
                                            </TableCell>
                                        )}
                                    </MotionTableRow>
                                );
                            })}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}
        </AppLayout>
    );
}
