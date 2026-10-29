import { useMemo, useState } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Pencil, Plus } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { switchOrganization } from '../lib/organization';
import { usePermissions } from '../lib/permissions';
import { useOnlineStatus } from '../hooks/use-online-status';
import { requireStaffSession } from '../lib/route-guards';
import { AppLayout } from '../components/AppLayout';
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

function OrganizationsPage() {
    const queryClient = useQueryClient();
    const router = useRouter();
    const { can, isSuperAdmin } = usePermissions();
    const isOnline = useOnlineStatus();
    const {
        data: organizations,
        isPending: organizationsLoading,
        refetch: refetchOrganizations,
    } = authClient.useListOrganizations();
    const { data: activeOrganization, refetch: refetchActiveOrganization } = authClient.useActiveOrganization();
    const [showForm, setShowForm] = useState(false);
    const [editingOrganization, setEditingOrganization] = useState<OrganizationTarget | null>(null);
    const [search, setSearch] = useState('');

    const setActive = useMutation({
        mutationFn: (organizationId: string) => switchOrganization(queryClient, router, { organizationId }),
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

    const canEdit = (organizationId: string) =>
        isSuperAdmin ||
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
    };

    const buildActions = (org: OrganizationTarget, isActive: boolean): RowAction[] => [
        ...(!isActive
            ? [
                  {
                      label: 'Activar',
                      icon: CheckCircle2,
                      disabled: setActive.isPending,
                      onSelect: () => setActive.mutate(org.id),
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
