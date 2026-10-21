import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Parameter, ParameterType } from '@repo/shared';
import { AlertCircle, AlertTriangle, Download, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { usePermissions } from '../lib/permissions';
import { STALE } from '../lib/query-config';
import { formatDownloadUrl } from '../lib/parameter-attributes';
import { wasteRequestCatalogsQueryKey } from '../lib/waste-request-catalogs';
import {
    QUOTE_SIGNABLE_DOCUMENT_TYPE_CODE,
    isQuoteSignableDocument,
    toQuoteSignableDocumentRow,
    type QuoteSignableDocumentRow,
} from '../lib/quote-signable-documents';
import { QuoteSignableDocumentForm } from './forms/QuoteSignableDocumentForm';
import { RowActions, type RowAction } from './row-actions';
import { ResponsiveDialog, ResponsiveDialogContent } from './responsive-dialog';
import { OfflineOrSkeleton } from './pwa/OfflineOrSkeleton';
import { DesktopOnly, RecordCard, RecordCardList } from './record-card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Skeleton } from './ui/skeleton';
import { Alert, AlertDescription } from './ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from './ui/alert-dialog';
import { useOnlineStatus } from '../hooks/use-online-status';

export function QuoteSignableDocumentsCard() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Parameter | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<QuoteSignableDocumentRow | null>(null);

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

    function startCreate() {
        setEditing(null);
        setShowForm(true);
    }

    function startEdit(row: QuoteSignableDocumentRow) {
        setEditing(documents.find((doc) => doc.id === row.id) ?? null);
        setShowForm(true);
    }

    const renderActions = (row: QuoteSignableDocumentRow) => {
        const items: RowAction[] = [];
        if (can('parameter', 'update')) {
            items.push({ label: 'Editar', icon: Pencil, onSelect: () => startEdit(row), disabled: !isOnline });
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
            <Badge variant={row.required ? 'default' : 'outline'}>{row.required ? 'Obligatorio' : 'Opcional'}</Badge>
            {row.alsoAtIntake && (
                <span className="text-xs text-muted-foreground">También se pide al solicitar</span>
            )}
        </div>
    );

    const renderStatus = (row: QuoteSignableDocumentRow) => (
        <Badge variant={row.active ? 'default' : 'outline'}>{row.active ? 'Activo' : 'Inactivo'}</Badge>
    );

    const canCreate = can('parameter', 'create');

    return (
        <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                    <CardTitle>Documentos para firmar en la cotización</CardTitle>
                    <CardDescription>
                        El cliente verá estos documentos al abrir la cotización: los descarga, los firma y los sube.
                        Si es obligatorio, no podrá aceptar la cotización sin subirlo.
                    </CardDescription>
                </div>
                {canCreate && rows.length > 0 && (
                    <Button size="sm" disabled={!isOnline || !typeId} onClick={startCreate}>
                        <Plus />
                        Agregar documento para firmar
                    </Button>
                )}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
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
                        </div>
                    </OfflineOrSkeleton>
                )}

                {!isPending && !error && rows.length === 0 && (
                    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-8 text-center">
                        <p className="text-sm text-muted-foreground">Todavía no hay documentos para firmar.</p>
                        {canCreate && (
                            <Button size="sm" disabled={!isOnline || !typeId} onClick={startCreate}>
                                <Plus />
                                Agregar documento para firmar
                            </Button>
                        )}
                    </div>
                )}

                {rows.length > 0 && (
                    <RecordCardList>
                        {rows.map((row) => (
                            <RecordCard
                                key={row.id}
                                title={row.name}
                                badge={renderStatus(row)}
                                fields={[
                                    { label: 'Plantilla', value: renderTemplate(row) },
                                    { label: 'Requisito', value: renderRequirement(row) },
                                ]}
                                actions={renderActions(row)}
                            />
                        ))}
                    </RecordCardList>
                )}

                {rows.length > 0 && (
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="static w-12">Acciones</TableHead>
                                    <TableHead className="static">Documento</TableHead>
                                    <TableHead className="static">Plantilla</TableHead>
                                    <TableHead className="static">Requisito</TableHead>
                                    <TableHead className="static">Estado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell>{renderActions(row)}</TableCell>
                                        <TableCell className="font-medium">{row.name}</TableCell>
                                        <TableCell>{renderTemplate(row)}</TableCell>
                                        <TableCell>{renderRequirement(row)}</TableCell>
                                        <TableCell>{renderStatus(row)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </DesktopOnly>
                )}
            </CardContent>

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
                            Dejará de pedirse en las cotizaciones. Los documentos que los clientes ya subieron se
                            conservan en cada solicitud.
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
        </Card>
    );
}
