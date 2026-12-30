import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { User } from '@repo/shared';
import { useState } from 'react';
import { AlertCircle, KeyRound, Lock, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '@/lib/date-time';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AppLayout } from '../../../../components/AppLayout';
import { BanUserForm, adminUsersQueryKey } from '../components/BanUserForm';
import { UserSessionsDialog } from '../components/UserSessionsDialog';
import { DataTable } from '../../../../components/data-table';
import { SearchInput } from '../../../../components/search-input';
import { TruncatedText } from '../../../../components/truncated-text';
import { Badge } from '../../../../components/ui/badge';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../../components/ui/tooltip';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { Skeleton } from '../../../../components/ui/skeleton';
import { RowActions } from '../../../../components/row-actions';

type AdminUser = User & {
    createdAt?: string;
    organizations: { id: string; name: string }[];
};

type UsersResponse = {
    items: AdminUser[];
    total: number;
    limit: number;
    offset: number;
};

export function UsersPage() {
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 50 });

    const {
        data: usersResult,
        isPending,
        error,
    } = useQuery({
        queryKey: [
            ...adminUsersQueryKey,
            debouncedSearch,
            pagination.pageIndex,
            pagination.pageSize,
        ],
        queryFn: () => {
            const params = new URLSearchParams({
                limit: String(pagination.pageSize),
                offset: String(pagination.pageIndex * pagination.pageSize),
            });
            if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
            return apiClient.get<UsersResponse>(`/api/admin/users?${params.toString()}`);
        },
        placeholderData: keepPreviousData,
    });

    const [banTarget, setBanTarget] = useState<User | null>(null);
    const [sessionsTarget, setSessionsTarget] = useState<User | null>(null);

    const unban = useMutation({
        mutationFn: (userId: string) => apiClient.post(`/api/admin/users/${userId}/unban`),
        onSuccess: async () => {
            toast.success('Usuario reactivado.');
            await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
        },
        onError: (mutationError) => {
            toast.error((mutationError as ApiError).message ?? 'No se pudo reactivar el usuario.');
        },
    });

    const users = usersResult?.items ?? [];
    const total = usersResult?.total ?? 0;
    const hasSearch = debouncedSearch.trim() !== '';

    const renderUserStatus = (user: User) => (
        <div className="flex flex-col gap-0.5">
            <Badge variant={user.banned ? 'destructive' : 'default'} className="w-fit">
                {user.banned ? 'Desactivado' : 'Activo'}
            </Badge>
            {user.banned && user.banExpires && (
                <span className="text-xs text-muted-foreground">
                    hasta {formatDateTime(user.banExpires)}
                </span>
            )}
        </div>
    );

    const renderOrganizations = (user: AdminUser) => {
        const organizations = user.organizations ?? [];
        if (organizations.length === 0) {
            return <span className="text-muted-foreground">Sin organización</span>;
        }
        const visible = organizations.slice(0, 2);
        const hidden = organizations.slice(2);
        return (
            <div className="flex flex-wrap items-center gap-1">
                {visible.map((org) => (
                    <Badge key={org.id} variant="outline" className="max-w-40">
                        <span className="truncate">{org.name}</span>
                    </Badge>
                ))}
                {hidden.length > 0 && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Badge variant="secondary" tabIndex={0} className="cursor-default">
                                +{hidden.length}
                            </Badge>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                            <ul className="flex flex-col gap-0.5">
                                {hidden.map((org) => (
                                    <li key={org.id}>{org.name}</li>
                                ))}
                            </ul>
                        </TooltipContent>
                    </Tooltip>
                )}
            </div>
        );
    };

    const renderUserActions = (user: User) => (
        <RowActions
            label="Acciones del usuario"
            items={[
                {
                    label: 'Sesiones activas',
                    icon: KeyRound,
                    onSelect: () => setSessionsTarget(user),
                },
                ...(user.banned
                    ? [
                          {
                              label: 'Reactivar',
                              icon: Unlock,
                              disabled: unban.isPending,
                              onSelect: () => unban.mutate(user.id),
                          },
                      ]
                    : [
                          {
                              label: 'Desactivar',
                              icon: Lock,
                              destructive: true,
                              onSelect: () => setBanTarget(user),
                          },
                      ]),
            ]}
        />
    );

    const columns: ColumnDef<AdminUser>[] = [
        {
            id: 'actions',
            header: 'Acciones',
            enableSorting: false,
            cell: ({ row }) => renderUserActions(row.original),
        },
        {
            id: 'name',
            header: 'Nombre',
            meta: { mobile: 'title' },
            cell: ({ row }) => (
                <TruncatedText value={row.original.name} width="max-w-64" className="font-medium" />
            ),
        },
        {
            id: 'email',
            header: 'Correo',
            meta: { mobile: 'subtitle' },
            cell: ({ row }) => (
                <TruncatedText
                    value={row.original.email}
                    width="max-w-64"
                    className="text-muted-foreground"
                />
            ),
        },
        {
            id: 'organizations',
            header: 'Organizaciones',
            cell: ({ row }) => renderOrganizations(row.original),
        },
        {
            id: 'status',
            header: 'Estado',
            cell: ({ row }) => renderUserStatus(row.original),
        },
    ];

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Usuarios' }]}>
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Usuarios</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Desactivar un usuario bloquea su acceso en todas las organizaciones a las que pertenece.
                </p>
            </div>

            <ResponsiveDialog open={!!banTarget} onOpenChange={(open) => !open && setBanTarget(null)}>
                <ResponsiveDialogContent size="form">
                    {banTarget && <BanUserForm user={banTarget} onDone={() => setBanTarget(null)} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <ResponsiveDialog open={!!sessionsTarget} onOpenChange={(open) => !open && setSessionsTarget(null)}>
                <ResponsiveDialogContent size="wide" className="max-h-[85vh] overflow-y-auto">
                    {sessionsTarget && <UserSessionsDialog user={sessionsTarget} />}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los usuarios.'}
                    </AlertDescription>
                </Alert>
            )}

            {isPending && !usersResult && (
                <OfflineOrSkeleton>
                    <div className="flex flex-col gap-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                    </div>
                </OfflineOrSkeleton>
            )}

            {!isPending && !error && (
                <DataTable
                    columns={columns}
                    data={users}
                    enableColumnFilters={false}
                    manualPagination
                    rowCount={total}
                    pagination={pagination}
                    onPaginationChange={(updater) => {
                        const next =
                            typeof updater === 'function' ? updater(pagination) : updater;
                        setPagination(next);
                    }}
                    toolbar={
                        <SearchInput
                            id="filter-search-users"
                            value={search}
                            onValueChange={(value) => {
                                setSearch(value);
                                setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                            }}
                            placeholder="Buscar por nombre o correo…"
                            aria-label="Buscar usuarios"
                            className="w-full max-w-sm"
                        />
                    }
                    emptyTitle={hasSearch ? 'Sin coincidencias' : 'No hay usuarios'}
                    emptyMessage={
                        hasSearch
                            ? 'No hay usuarios que coincidan con la búsqueda.'
                            : 'Los usuarios aparecerán aquí cuando se registren.'
                    }
                />
            )}
        </AppLayout>
    );
}
