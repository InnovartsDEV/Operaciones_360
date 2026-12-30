import { statusBadgeClass } from '@/lib/tone-colors';
import { useMemo, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_LABELS, type OrganizationPage } from '@repo/shared';
import { AlertCircle, CheckCircle2, Eye, LifeBuoy, Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import { apiClient } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { switchOrganization } from '../../../../lib/organization';
import { MODULE_OPTIONS, organizationConfigQueryOptions, type OrganizationConfig } from '../lib/organization-config';
import { usePermissions } from '../../../../lib/permissions';
import { isOrgAdmin } from '../../../../lib/roles';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { AppLayout } from '../../../../components/AppLayout';
import { OrganizationConfigView } from '../components/OrganizationConfigView';
import { OrganizationConfigForm } from '../components/OrganizationConfigForm';
import { OrganizationForm, type OrganizationTarget } from '../../../../components/forms/OrganizationForm';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { SearchInput } from '../../../../components/search-input';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { RowActions } from '../../../../components/row-actions';
import { sortRowActions, useRowActionExtensions, type OrganizationRow } from '../../../../lib/extensions';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { PageSizeSelect } from '../../../../components/page-size-select';
import { DEFAULT_PAGE_SIZE } from '../../../../lib/page-size';

type ConfigState = { config?: OrganizationConfig; failed: boolean };

function ConfigSummary({ config, failed }: ConfigState) {
    if (failed) return <span className="text-sm text-destructive">No se pudo cargar</span>;
    if (!config) return <Skeleton className="h-5 w-32" />;
    const active = MODULE_OPTIONS.filter(({ code }) => config.modules.includes(code));
    if (!active.length) return <span className="text-muted-foreground">Ninguno</span>;
    if (active.length === 1) {
        return (
            <Badge variant="outline" className="font-normal">
                {ORGANIZATION_MODULE_LABELS[active[0].code]}
            </Badge>
        );
    }
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Badge variant="outline" tabIndex={0} className="cursor-default font-normal">
                    {active.length} módulos
                </Badge>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
                <ul className="flex flex-col gap-0.5">
                    {active.map(({ code }) => (
                        <li key={code}>{ORGANIZATION_MODULE_LABELS[code]}</li>
                    ))}
                </ul>
            </TooltipContent>
        </Tooltip>
    );
}

export function OrganizationsPage() {
    const queryClient = useQueryClient();
    const router = useRouter();
    const { can, isSuperAdmin, role } = usePermissions();
    const isOnline = useOnlineStatus();
    const { data: ownOrganizations, isPending: ownLoading, refetch: refetchOrganizations } = authClient.useListOrganizations();
    const { data: activeOrganization, refetch: refetchActiveOrganization } = authClient.useActiveOrganization();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search.trim());
    const [offset, setOffset] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const organizationsQuery = useQuery({
        queryKey: ['organizations', isSuperAdmin ? 'admin' : 'mine', debouncedSearch, offset, pageSize],
        queryFn: () => {
            const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset) });
            if (debouncedSearch) params.set('search', debouncedSearch);
            const base = isSuperAdmin ? '/api/admin/organizations' : '/api/organizations';
            return apiClient.get<OrganizationPage>(`${base}?${params.toString()}`);
        },
        placeholderData: keepPreviousData,
    });
    const organizations = organizationsQuery.data?.items ?? [];
    const total = organizationsQuery.data?.total ?? 0;
    const organizationsLoading = organizationsQuery.isPending || ownLoading;
    const ownIds = useMemo(() => new Set((ownOrganizations ?? []).map((org) => org.id)), [ownOrganizations]);
    const [configuring, setConfiguring] = useState<{
        organization: OrganizationTarget;
        config: OrganizationConfig;
    } | null>(null);
    const [viewing, setViewing] = useState<OrganizationTarget | null>(null);
    const organizationExtensions = useRowActionExtensions('organizations.row-actions');
    const [showForm, setShowForm] = useState(false);
    const [editingOrganization, setEditingOrganization] = useState<OrganizationTarget | null>(null);

    const setActive = useMutation({
        mutationFn: (variables: { organizationId: string; support?: boolean }) =>
            switchOrganization(queryClient, router, variables),
    });

    const switchError = setActive.error as { message?: string } | null;

    const configQueries = useQueries({
        queries: isSuperAdmin ? organizations.map((org) => organizationConfigQueryOptions(org.id)) : [],
    });
    const configStates = new Map<string, ConfigState>(
        configQueries.map(({ data, isError }, index) => [
            organizations[index].id,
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
        await queryClient.invalidateQueries({ queryKey: ['organizations'] });
        await queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
    };

    const buildActions = (org: OrganizationRow, isActive: boolean) => sortRowActions([
        ...(!isActive
            ? [
                  {
                      order: 10,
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
                      order: 20,
                      label: 'Editar',
                      icon: Pencil,
                      onSelect: () => openEdit(org),
                  },
              ]
            : []),
        ...(isSuperAdmin
            ? [
                  {
                      order: 30,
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
                      order: 50,
                      label: 'Ver configuración',
                      icon: Eye,
                      onSelect: () => setViewing(org),
                  },
              ]
            : []),
        ...organizationExtensions.actionsFor(org),
    ]);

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
                <SearchInput
                    id="filter-search-organizations"
                    value={search}
                    onValueChange={(value) => {
                        setSearch(value);
                        setOffset(0);
                    }}
                    placeholder="Buscar por nombre, slug o NIT"
                    aria-label="Buscar organizaciones"
                />
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent>
                    <OrganizationForm organization={editingOrganization ?? undefined} onDone={handleFormDone} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!configuring} onOpenChange={(open) => !open && setConfiguring(null)}>
                <ResponsiveDialogContent size="wide" fixedChrome>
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

            {organizationExtensions.dialogs}

            <ResponsiveDialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
                <ResponsiveDialogContent size="wide">
                    {viewing && <OrganizationConfigView organization={viewing} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {organizationsQuery.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {organizationsQuery.error.message || 'No se pudieron cargar las organizaciones.'}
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

            {!organizationsLoading && total === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                    {debouncedSearch
                        ? 'No hay organizaciones que coincidan con la búsqueda.'
                        : 'Todavía no tenés organizaciones.'}
                </p>
            )}

            {!!organizations.length && (
                <RecordCardList>
                    {organizations.map((org) => {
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
                                    <Badge variant="outline" className={statusBadgeClass(isActive)}>
                                        {isActive ? 'Activa' : 'Inactiva'}
                                    </Badge>
                                }
                                fields={
                                    isSuperAdmin
                                        ? [
                                              {
                                                  label: 'Módulos',
                                                  value: <ConfigSummary {...configOf(org.id)} />,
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

            {!!organizations.length && (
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
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody
                            variants={rowStagger}
                            initial="hidden"
                            animate="visible"
                            key={`${isSuperAdmin ? 'admin' : 'mine'}-${debouncedSearch}-${offset}-${pageSize}`}
                        >
                            {organizations.map((org) => {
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
                                            <Badge variant="outline" className={statusBadgeClass(isActive)}>
                                                {isActive ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        </TableCell>
                                        {isSuperAdmin && (
                                            <TableCell>
                                                <ConfigSummary {...configOf(org.id)} />
                                            </TableCell>
                                        )}
                                    </MotionTableRow>
                                );
                            })}
                        </MotionTableBody>
                    </Table>
                </DesktopOnly>
            )}

            {total > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <span>
                            {offset + 1}–{Math.min(offset + pageSize, total)} de {total}
                        </span>
                        <PageSizeSelect
                            id="organizations-page-size"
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
            )}
        </AppLayout>
    );
}
