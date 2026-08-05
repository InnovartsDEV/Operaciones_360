import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client, Member } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { ClientForm, clientsQueryKey } from '../components/forms/ClientForm';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { rowFade, rowStagger } from '../lib/motion';
import { Dialog, DialogContent } from '../components/ui/dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../components/ui/alert-dialog';

export const Route = createFileRoute('/clients')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, 'client');
    },
    component: ClientsPage,
});

const PAGE_SIZE_OPTIONS = [5, 10, 15, 20];
const DEFAULT_PAGE_SIZE = 5;

type ClientsResponse = { items: Client[]; total: number };

function ClientsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const [search, setSearch] = useState('');
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [offset, setOffset] = useState(0);

    const {
        data,
        isPending,
        error,
    } = useQuery({
        queryKey: [...clientsQueryKey, search, pageSize, offset],
        queryFn: () =>
            apiClient.get<ClientsResponse>(
                `/api/clients?limit=${pageSize}&offset=${offset}${search ? `&search=${encodeURIComponent(search)}` : ''}`,
            ),
    });

    const clients = data?.items;
    const total = data?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + pageSize, total);

    const { data: members } = useQuery({
        queryKey: ['members'],
        queryFn: () => apiClient.get<Member[]>('/api/members'),
    });

    const memberNameById = new Map((members ?? []).map((member) => [member.id, member.user.name]));

    const [editingClient, setEditingClient] = useState<Client | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

    function startCreate() {
        setEditingClient(null);
        setShowForm(true);
    }

    function startEdit(client: Client) {
        setEditingClient(client);
        setShowForm(true);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<Client>(`/api/clients/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Cliente eliminado.');
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
            apiClient.patch<Client>(`/api/clients/${id}/active`, { isActive }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: clientsQueryKey });
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Clientes' }]}>
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold text-foreground">Clientes</h1>
                {can('client', 'create') && (
                    <Button onClick={startCreate}>
                        <Plus />
                        Crear cliente
                    </Button>
                )}
            </div>

            <div className="flex flex-wrap items-end gap-4">
                <div className="grid max-w-xs flex-1 gap-2">
                    <Label htmlFor="filter-search">Buscar por nombre o código</Label>
                    <Input
                        id="filter-search"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setOffset(0);
                        }}
                        placeholder="Ej. Usuarios Bolívar"
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="page-size">Tamaño de página</Label>
                    <Select
                        value={String(pageSize)}
                        onValueChange={(value) => {
                            setPageSize(Number(value));
                            setOffset(0);
                        }}
                    >
                        <SelectTrigger id="page-size" className="w-24">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {PAGE_SIZE_OPTIONS.map((size) => (
                                <SelectItem key={size} value={String(size)}>
                                    {size}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <Dialog open={showForm} onOpenChange={setShowForm}>
                <DialogContent className="sm:max-w-lg">
                    <ClientForm
                        client={editingClient ?? undefined}
                        members={members}
                        onDone={() => setShowForm(false)}
                    />
                </DialogContent>
            </Dialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los clientes.'}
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

            {!isPending && (!clients || clients.length === 0) && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    {search ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no hay clientes.'}
                </p>
            )}

            {!!clients?.length && (
                <>
                <div className="rounded-lg border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Código</TableHead>
                                <TableHead>Documento</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Miembro asignado</TableHead>
                                <TableHead>Estado de cartera</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                            {clients.map((client) => (
                                <MotionTableRow variants={rowFade} key={client.id}>
                                    <TableCell className="font-mono text-xs">{client.code}</TableCell>
                                    <TableCell className="font-mono text-xs">{client.document}</TableCell>
                                    <TableCell>{client.name}</TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {client.idAssignedMember
                                            ? (memberNameById.get(client.idAssignedMember) ?? '—')
                                            : '—'}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">{client.creditStatus}</TableCell>
                                    <TableCell>
                                        {can('client', 'toggleActive') ? (
                                            <Badge variant={client.isActive ? 'default' : 'outline'} asChild>
                                                <button
                                                    type="button"
                                                    disabled={toggleActive.isPending}
                                                    onClick={() =>
                                                        toggleActive.mutate({
                                                            id: client.id,
                                                            isActive: !client.isActive,
                                                        })
                                                    }
                                                >
                                                    {client.isActive ? 'Activo' : 'Inactivo'}
                                                </button>
                                            </Badge>
                                        ) : (
                                            <Badge variant={client.isActive ? 'default' : 'outline'}>
                                                {client.isActive ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {can('client', 'update') && (
                                            <Button variant="ghost" size="icon-sm" onClick={() => startEdit(client)}>
                                                <Pencil />
                                                <span className="sr-only">Editar</span>
                                            </Button>
                                        )}
                                        {can('client', 'delete') && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => setDeleteTarget(client)}
                                            >
                                                <Trash2 />
                                                <span className="sr-only">Eliminar</span>
                                            </Button>
                                        )}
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

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={() => deleteTarget && remove.mutate(deleteTarget.id)}
                        >
                            {remove.isPending ? 'Eliminando…' : 'Eliminar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AppLayout>
    );
}
