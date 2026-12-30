import { statusBadgeClass } from '@/lib/tone-colors';
import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { Parameter, ParameterType } from '@repo/shared';
import { AlertCircle, AlertTriangle, Download, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { STALE } from '../../../../lib/query-config';
import { formatDownloadUrl } from '../../../../lib/parameter-attributes';
import { wasteRequestCatalogsQueryKey } from '../../../../lib/waste-request-catalogs';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import {
    QUOTE_SIGNABLE_DOCUMENT_TYPE_CODE,
    isQuoteSignableDocument,
    toQuoteSignableDocumentRow,
    type QuoteSignableDocumentRow,
} from '../lib/quote-signable-documents';
import { QuoteSignableDocumentForm } from './QuoteSignableDocumentForm';
import { DataTable } from '../../../../components/data-table';
import { TruncatedText } from '../../../../components/truncated-text';
import { RowActions, type RowAction } from '../../../../components/row-actions';
import { ResponsiveDialog, ResponsiveDialogContent } from '../../../../components/responsive-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { Button } from '../../../../components/ui/button';
import { SearchInput } from '../../../../components/search-input';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../../../components/ui/alert-dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function QuoteSignableDocumentsCard({ headerActions }: { headerActions?: ReactNode }) {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Parameter | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<QuoteSignableDocumentRow | null>(null);
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);

    const { data: parameterTypes } = useQuery({
        queryKey: ['parameter-types'],
        queryFn: () => apiClient.get<ParameterType[]>('/api/parameter-types'),
        staleTime: STALE.reference,
    });
    const typeId = parameterTypes?.find((type) => type.code === QUOTE_SIGNABLE_DOCUMENT_TYPE_CODE)?.id;

    const {
        data: parameters,
        isPending,
        error,
    } = useQuery({
        queryKey: ['parameters', typeId],
        queryFn: () => apiClient.get<Parameter[]>(`/api/parameters?parameterTypeId=${typeId}`),
        enabled: !!typeId,
    });

    const documents = useMemo(() => (parameters ?? []).filter(isQuoteSignableDocument), [parameters]);
    const rows = useMemo(() => documents.map(toQuoteSignableDocumentRow), [documents]);
    const filteredRows = useMemo(() => {
        const term = debouncedSearch.trim().toLowerCase();
        if (!term) return rows;
        return rows.filter(
            (row) => row.name.toLowerCase().includes(term) || row.code.toLowerCase().includes(term),
        );
    }, [rows, debouncedSearch]);

    async function invalidate() {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['parameters'] }),
            queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
        ]);
    }

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Parameter>(`/api/parameters/${id}/active`, { active }),
        onSuccess: invalidate,
        onError: (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete(`/api/parameters/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success('Documento eliminado.');
            await invalidate();
        },
        onError: (err) => {
            toast.error((err as ApiError).message ?? 'No se pudo eliminar el documento.');
        },
    });

    const columns = useMemo<ColumnDef<QuoteSignableDocumentRow>[]>(() => {
        const renderTemplate = (row: QuoteSignableDocumentRow) =>
            row.templateUrl ? (
                <a
                    href={formatDownloadUrl(row.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-2 hover:underline"
                >
                    <Download className="size-3.5 shrink-0" />
                    Descargar
                </a>
            ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-destructive">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    Sin plantilla — el cliente no podrá descargarlo
                </span>
            );

        const renderRequirement = (row: QuoteSignableDocumentRow) => (
            <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className={statusBadgeClass(row.required)}>
                    {row.required ? 'Obligatorio' : 'Opcional'}
                </Badge>
                {row.alsoAtIntake && (
                    <span className="text-xs text-muted-foreground">También se pide al solicitar</span>
                )}
            </div>
        );

        const renderStatus = (row: QuoteSignableDocumentRow) => (
            <Badge variant="outline" className={statusBadgeClass(row.active)}>
                {row.active ? 'Activo' : 'Inactivo'}
            </Badge>
        );

        const renderActions = (row: QuoteSignableDocumentRow) => {
            const items: RowAction[] = [];
            if (can('parameter', 'update')) {
                items.push({
                    label: 'Editar',
                    icon: Pencil,
                    disabled: !isOnline,
                    onSelect: () => {
                        setEditing(documents.find((doc) => doc.id === row.id) ?? null);
                        setShowForm(true);
                    },
                });
            }
            if (can('parameter', 'toggleActive')) {
                items.push({
                    label: row.active ? 'Desactivar' : 'Activar',
                    icon: Power,
                    disabled: !isOnline || toggleActive.isPending,
                    onSelect: () => toggleActive.mutate({ id: row.id, active: !row.active }),
                });
            }
            if (can('parameter', 'delete')) {
                items.push({
                    label: 'Eliminar',
                    icon: Trash2,
                    destructive: true,
                    disabled: !isOnline,
                    onSelect: () => setDeleteTarget(row),
                });
            }
            return items.length ? <RowActions label="Acciones del documento" items={items} /> : null;
        };

        return [
            {
                accessorKey: 'name',
                header: 'Documento',
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <TruncatedText value={row.original.name} width="max-w-55" className="font-medium" />
                ),
            },
            {
                id: 'template',
                header: 'Plantilla',
                enableSorting: false,
                cell: ({ row }) => renderTemplate(row.original),
            },
            {
                id: 'requirement',
                header: 'Requisito',
                enableSorting: false,
                cell: ({ row }) => renderRequirement(row.original),
            },
            {
                accessorKey: 'active',
                header: 'Estado',
                cell: ({ row }) => renderStatus(row.original),
            },
            {
                id: 'actions',
                header: () => <span className="sr-only">Acciones</span>,
                enableSorting: false,
                enableColumnFilter: false,
                cell: ({ row }) => renderActions(row.original),
            },
        ];
    }, [can, isOnline, toggleActive, documents]);

    const canCreate = can('parameter', 'create');

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">
                        Documentos para firmar en la cotización
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        El cliente verá estos documentos al abrir la cotización: los descarga, los firma y
                        los sube. Si es obligatorio, no podrá aceptar la cotización sin subirlo.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canCreate && (
                        <Button disabled={!isOnline || !typeId} onClick={() => { setEditing(null); setShowForm(true); }}>
                            <Plus />
                            Agregar documento para firmar
                        </Button>
                    )}
                    {headerActions}
                </div>
            </div>

            <div className="grid max-w-xs gap-2">
                <SearchInput
                    id="filter-search-quote-documents"
                    value={search}
                    onValueChange={setSearch}
                    placeholder="Buscar por nombre: Ej. Contrato de servicio"
                    aria-label="Buscar documentos para firmar"
                />
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? 'No se pudieron cargar los documentos.'}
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

            {!isPending && !error && (
                <DataTable
                    columns={columns}
                    data={filteredRows}
                    enableColumnFilters={false}
                    getRowId={(row) => row.id}
                    emptyTitle={
                        search ? 'Sin coincidencias' : 'Todavía no hay documentos para firmar'
                    }
                    emptyMessage={
                        search
                            ? 'Ningún documento coincide con la búsqueda. Ajusta la búsqueda para ver resultados.'
                            : 'Agrega un documento para que los clientes puedan firmarlo.'
                    }
                />
            )}

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form">
                    {typeId && (
                        <QuoteSignableDocumentForm
                            key={editing?.id ?? 'new'}
                            document={editing ?? undefined}
                            parameterTypeId={typeId}
                            onDone={() => setShowForm(false)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Eliminar {deleteTarget?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Dejará de pedirse en las cotizaciones. Los documentos que los clientes ya subieron
                            se conservan en cada solicitud.
                        </AlertDialogDescription>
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
        </>
    );
}
