import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Generator } from '@repo/shared';
import { AlertCircle, Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DataTable } from '../../../../components/data-table';
import { RowActions } from '../../../../components/row-actions';
import { GeneratorForm } from '../../../../components/waste/generators/GeneratorForm';
import { generatorDocumentLabel, generatorKeys, useGenerators } from '../../../../components/waste/generators/generators-api';

export function GeneratorsPanel({
    basePath,
    canAdd,
    canRemove,
    canEdit = false,
}: {
    basePath: string;
    canAdd: boolean;
    canRemove: boolean;
    canEdit?: boolean;
}) {
    const queryClient = useQueryClient();
    const generators = useGenerators(basePath);
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Generator | undefined>();
    const [removing, setRemoving] = useState<Generator | null>(null);

    const toggleActive = useMutation({
        mutationFn: (generator: Generator) =>
            apiClient.patch<Generator>(`${basePath}/${generator.id}/active`, { active: !generator.active }),
        onSuccess: (saved) => {
            toast.success(saved.active ? 'Generador activado.' : 'Generador desactivado.');
            queryClient.setQueryData<Generator[]>(generatorKeys.list(basePath), (previous) =>
                previous?.map((item) => (item.id === saved.id ? saved : item)),
            );
            void queryClient.invalidateQueries({ queryKey: generatorKeys.all });
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo actualizar el generador.'),
    });

    const remove = useMutation({
        mutationFn: (generator: Generator) => apiClient.delete(`${basePath}/${generator.id}`),
        onSuccess: (_, removed) => {
            toast.success('Generador quitado de la lista.');
            setRemoving(null);
            queryClient.setQueryData<Generator[]>(generatorKeys.list(basePath), (previous) =>
                previous?.filter((item) => item.id !== removed.id),
            );
            void queryClient.invalidateQueries({ queryKey: generatorKeys.all });
        },
    });

    const columns = useMemo<ColumnDef<Generator>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => {
                    const generator = row.original;
                    const items = [
                        ...(canEdit
                            ? [
                                  {
                                      label: 'Editar',
                                      icon: Pencil,
                                      onSelect: () => {
                                          setEditing(generator);
                                          setFormOpen(true);
                                      },
                                  },
                                  {
                                      label: generator.active ? 'Desactivar' : 'Activar',
                                      icon: generator.active ? PowerOff : Power,
                                      onSelect: () => toggleActive.mutate(generator),
                                  },
                              ]
                            : []),
                        ...(canRemove && !generator.isClient
                            ? [
                                  {
                                      label: 'Quitar de la lista',
                                      icon: Trash2,
                                      destructive: true,
                                      onSelect: () => setRemoving(generator),
                                  },
                              ]
                            : []),
                    ];
                    if (items.length === 0) return null;
                    return <RowActions label={`Acciones del generador ${generator.name}`} items={items} />;
                },
            },
            {
                id: 'name',
                header: 'Generador',
                accessorFn: (generator) => generator.name,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] text-foreground">{row.original.name}</span>
                        {row.original.isClient && <Badge variant="secondary">El mismo cliente</Badge>}
                    </div>
                ),
            },
            {
                id: 'document',
                header: 'Documento',
                accessorFn: (generator) => generatorDocumentLabel(generator),
                meta: { mobileLabel: 'Documento' },
                cell: ({ row }) => <span className="text-[13px]">{generatorDocumentLabel(row.original)}</span>,
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (generator) => (generator.active ? 'Activo' : 'Inactivo'),
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) =>
                    row.original.active ? (
                        <Badge variant="secondary">Activo</Badge>
                    ) : (
                        <Badge variant="outline">Inactivo</Badge>
                    ),
            },
        ],
        [canEdit, canRemove, toggleActive],
    );

    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-lg font-semibold text-foreground">Generadores</h2>
                    <p className="text-sm text-muted-foreground">
                        {generators.data
                            ? `${generators.data.length} registrado${generators.data.length === 1 ? '' : 's'}`
                            : 'Cargando…'}
                    </p>
                </div>
                {canAdd && (
                    <Button
                        size="sm"
                        onClick={() => {
                            setEditing(undefined);
                            setFormOpen(true);
                        }}
                    >
                        <Plus />
                        Agregar generador
                    </Button>
                )}
            </div>
            {generators.error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(generators.error as ApiError).message ?? 'No se pudieron cargar los generadores.'}
                    </AlertDescription>
                </Alert>
            )}
            {generators.isPending ? (
                <div className="flex flex-col gap-3">
                    <Skeleton className="h-14 w-full rounded-lg" />
                    <Skeleton className="h-14 w-full rounded-lg" />
                </div>
            ) : (
                <DataTable
                    columns={columns}
                    data={generators.data ?? []}
                    getRowId={(generator) => generator.id}
                    enableColumnFilters={false}
                    pageSizeOptions={[10, 25, 50]}
                    defaultPageSize={10}
                    emptyMessage="Aún no hay generadores registrados."
                />
            )}
            <ResponsiveDialog open={formOpen} onOpenChange={setFormOpen}>
                <ResponsiveDialogContent className="sm:max-w-xl">
                    {formOpen && (
                        <GeneratorForm basePath={basePath} generator={editing} onDone={() => setFormOpen(false)} />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
            <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Quitar generador</AlertDialogTitle>
                        <AlertDialogDescription>
                            {removing?.name} dejará de aparecer en la lista. Las solicitudes y pesajes anteriores no
                            cambian.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {remove.error && (
                        <p className="text-sm text-destructive">
                            {(remove.error as ApiError).message ?? 'No se pudo quitar el generador.'}
                        </p>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={(event) => {
                                event.preventDefault();
                                if (removing) remove.mutate(removing);
                            }}
                        >
                            {remove.isPending ? 'Quitando…' : 'Quitar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </section>
    );
}
