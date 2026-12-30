import { statusBadgeClass } from '@/lib/tone-colors';
import { EmptyState } from '@/components/empty-state';
import { TruncatedText } from '@/components/truncated-text';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WasteType } from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { usePermissions } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { wasteTypesPageQuery, wasteTypesQueryKey } from '../lib/waste-types';
import { useParametersForType, WASTE_REQUEST_CATALOG_CODES, wasteRequestCatalogsQueryKey } from '../../../../lib/waste-request-catalogs';
import { AppLayout } from '../../../../components/AppLayout';
import { WasteTypeForm } from '../components/WasteTypeForm';
import { PageSizeSelect } from '../../../../components/page-size-select';
import { SearchInput } from '../../../../components/search-input';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../../../../components/ui/select';
import { useDebouncedValue } from '../../../../hooks/use-debounced-value';
import { DEFAULT_PAGE_SIZE } from '../../../../lib/page-size';
import { WasteClassificationBadges } from '../../../../components/waste/waste-classification-badges';
import { Button } from '../../../../components/ui/button';
import { Badge } from '../../../../components/ui/badge';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../../../../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../../../../components/motion-table';
import { DesktopOnly, RecordCard, RecordCardList } from '../../../../components/record-card';
import { rowFade, rowStagger } from '../../../../lib/motion';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { RowActions } from '../../../../components/row-actions';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

export function ItemsPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const terms = useBusinessTerms();
    const isOnline = useOnlineStatus();
    const [search, setSearch] = useState('');
    const debouncedSearch = useDebouncedValue(search);
    const [respelCode, setRespelCode] = useState('');
    const debouncedRespelCode = useDebouncedValue(respelCode);
    const [classification, setClassification] = useState<'ALL' | 'RESPEL' | 'ORDINARIO' | 'UNCLASSIFIED'>(
        'ALL',
    );
    const [offset, setOffset] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const {
        data: wasteTypesPage,
        isPending,
        error,
    } = useQuery(
        wasteTypesPageQuery({
            search: debouncedSearch,
            respelCode: debouncedRespelCode,
            classification: classification === 'ALL' ? undefined : classification,
            offset,
            pageSize,
        }),
    );
    const hasFilters =
        debouncedSearch.trim() !== '' ||
        debouncedRespelCode.trim() !== '' ||
        classification !== 'ALL';
    const wasteTypes = wasteTypesPage?.items;
    const total = wasteTypesPage?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + pageSize, total);
    const { data: measurementUnits } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit, {
        includeInactive: true,
    });

    const [editingWasteType, setEditingWasteType] = useState<WasteType | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<WasteType | null>(null);

    const unitNameById = useMemo(
        () => new Map((measurementUnits ?? []).map((unit) => [unit.id, unit.name])),
        [measurementUnits],
    );

    function startCreate() {
        setEditingWasteType(null);
        setShowForm(true);
    }

    function startEdit(wasteType: WasteType) {
        setEditingWasteType(wasteType);
        setShowForm(true);
    }

    async function refresh() {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: wasteTypesQueryKey }),
            queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
        ]);
    }

    const remove = useMutation({
        mutationFn: (id: string) => apiClient.delete<WasteType>(`/api/items/${id}`),
        onSuccess: async () => {
            setDeleteTarget(null);
            toast.success(`${terms.itemTitle} eliminado.`);
            await refresh();
        },
        onError: (error) => {
            setDeleteTarget(null);
            toast.error((error as ApiError).message ?? `No se pudo eliminar el ${terms.item}.`);
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<WasteType>(`/api/items/${id}/active`, { active }),
        onSuccess: refresh,
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const unitLabel = (wasteType: WasteType) => {
        if (!wasteType.defaultMeasurementUnitId) return '—';
        const name = unitNameById.get(wasteType.defaultMeasurementUnitId) ?? '—';
        return wasteType.lockMeasurementUnit ? `${name} (fija)` : name;
    };

    const renderStatus = (wasteType: WasteType) =>
        can('wasteType', 'toggleActive') ? (
            <Badge variant="outline" className={statusBadgeClass(wasteType.active)} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() => toggleActive.mutate({ id: wasteType.id, active: !wasteType.active })}
                >
                    {wasteType.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant="outline" className={statusBadgeClass(wasteType.active)}>{wasteType.active ? 'Activo' : 'Inactivo'}</Badge>
        );

    const renderActions = (wasteType: WasteType) => (
        <RowActions
            label={`Acciones del ${terms.item}`}
            items={[
                ...(can('wasteType', 'update')
                    ? [{ label: 'Editar', icon: Pencil, onSelect: () => startEdit(wasteType) }]
                    : []),
                ...(can('wasteType', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTarget(wasteType),
                          },
                      ]
                    : []),
            ]}
        />
    );

    const renderClassification = (wasteType: WasteType) => (
        <WasteClassificationBadges hazardous={wasteType.peligroso} ordinary={wasteType.ordinario} />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: terms.itemsTitle }]}>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold text-foreground">{terms.itemsTitle}</h1>
                {can('wasteType', 'create') && (
                    <Button disabled={!isOnline} onClick={startCreate}>
                        <Plus />
                        Crear {terms.item}
                    </Button>
                )}
            </div>

            <div className="@container w-full">
                <div className="grid gap-3 @md:grid-cols-2 @4xl:grid-cols-[minmax(0,1fr)_14rem_13rem]">
                    <div className="grid min-w-0 gap-2 @md:col-span-2 @4xl:col-span-1">
                        <Label htmlFor="filter-search-items">Buscar</Label>
                        <SearchInput
                            className="max-w-none min-w-0"
                            id="filter-search-items"
                            value={search}
                            onValueChange={(value) => {
                                setSearch(value);
                                setOffset(0);
                            }}
                            placeholder={`Buscar por nombre o código`}
                            aria-label={`Buscar ${terms.items}`}
                        />
                    </div>
                    {terms.wasteEnabled && (
                        <>
                            <div className="grid min-w-0 gap-2">
                                <Label htmlFor="filter-respel-items">Código RESPEL</Label>
                                <Input
                                    id="filter-respel-items"
                                    value={respelCode}
                                    onChange={(event) => {
                                        setRespelCode(event.target.value);
                                        setOffset(0);
                                    }}
                                    placeholder="Ej. A1060"
                                />
                            </div>
                            <div className="grid min-w-0 gap-2">
                                <Label htmlFor="filter-classification-items">Clasificación</Label>
                                <Select
                                    value={classification}
                                    onValueChange={(value) => {
                                        setClassification(value as typeof classification);
                                        setOffset(0);
                                    }}
                                >
                                    <SelectTrigger id="filter-classification-items" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ALL">Todas</SelectItem>
                                        <SelectItem value="RESPEL">Peligroso</SelectItem>
                                        <SelectItem value="ORDINARIO">Ordinario</SelectItem>
                                        <SelectItem value="UNCLASSIFIED">Sin clasificar</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </>
                    )}
                </div>
            </div>

            <ResponsiveDialog open={showForm} onOpenChange={setShowForm}>
                <ResponsiveDialogContent size="form">
                    <WasteTypeForm wasteType={editingWasteType ?? undefined} onDone={() => setShowForm(false)} />
                </ResponsiveDialogContent>
            </ResponsiveDialog>

            {error && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>
                        {(error as ApiError).message ?? `No se pudieron cargar los ${terms.items}.`}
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

            {!isPending && (!wasteTypes || wasteTypes.length === 0) && (
                <EmptyState
                    title={hasFilters ? 'Sin coincidencias' : `Todavía no hay ${terms.items}`}
                    description={
                        hasFilters
                            ? `No hay ${terms.items} que coincidan con los filtros aplicados.`
                            : `Crea el primer ${terms.item} para empezar.`
                    }
                />
            )}

            {!!wasteTypes?.length && (
                <>
                    <RecordCardList>
                        {wasteTypes.map((wasteType) => (
                            <RecordCard
                                key={wasteType.id}
                                title={wasteType.name}
                                subtitle={
                                    <TruncatedText
                                        value={wasteType.code}
                                        width="max-w-full"
                                        className="font-mono text-xs"
                                    />
                                }
                                badge={renderStatus(wasteType)}
                                fields={[
                                    ...(terms.wasteEnabled
                                        ? [
                                              { label: 'Código RESPEL', value: wasteType.codigoRespel ?? '—' },
                                              { label: 'Clasificación', value: renderClassification(wasteType) },
                                          ]
                                        : []),
                                    { label: 'Unidad por defecto', value: unitLabel(wasteType) },
                                ]}
                                actions={renderActions(wasteType)}
                            />
                        ))}
                    </RecordCardList>
                    <DesktopOnly className="rounded-lg border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Acciones</TableHead>
                                    <TableHead>Código</TableHead>
                                    <TableHead>Nombre</TableHead>
                                    {terms.wasteEnabled && <TableHead>Código RESPEL</TableHead>}
                                    {terms.wasteEnabled && <TableHead>Clasificación</TableHead>}
                                    <TableHead>Unidad por defecto</TableHead>
                                    <TableHead>Estado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                {wasteTypes.map((wasteType) => (
                                    <MotionTableRow variants={rowFade} key={wasteType.id}>
                                        <TableCell>{renderActions(wasteType)}</TableCell>
                                        <TableCell>
                                            <TruncatedText
                                                value={wasteType.code}
                                                width="max-w-56"
                                                className="font-mono text-xs"
                                            />
                                        </TableCell>
                                        <TableCell>{wasteType.name}</TableCell>
                                        {terms.wasteEnabled && (
                                            <TableCell className="text-muted-foreground">
                                                {wasteType.codigoRespel ?? '—'}
                                            </TableCell>
                                        )}
                                        {terms.wasteEnabled && (
                                            <TableCell>{renderClassification(wasteType)}</TableCell>
                                        )}
                                        <TableCell className="text-muted-foreground">{unitLabel(wasteType)}</TableCell>
                                        <TableCell>{renderStatus(wasteType)}</TableCell>
                                    </MotionTableRow>
                                ))}
                            </MotionTableBody>
                        </Table>
                    </DesktopOnly>
                </>
            )}

            {!!wasteTypes?.length && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <span>
                            {from}–{to} de {total}
                        </span>
                        <PageSizeSelect
                            id="items-page-size"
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
