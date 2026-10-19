import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    isHazardousWasteType,
    isOrdinaryWasteType,
    RESPEL_CODE_PARAMETER_ATTRIBUTE,
    type Parameter,
    type ParameterType,
    type ParameterTypeAttribute,
} from '@repo/shared';
import { Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../lib/api-client';
import { requirePermission } from '../lib/route-guards';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { ParameterForm } from '../components/forms/ParameterForm';
import { ParameterTypeForm, parameterTypesQueryKey } from '../components/forms/ParameterTypeForm';
import { sortedAttributes, formatAttributeValue } from '../lib/parameter-attributes';
import {
    useParametersForType,
    WASTE_REQUEST_CATALOG_CODES,
    wasteRequestCatalogsQueryKey,
} from '../lib/waste-request-catalogs';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Skeleton } from '../components/ui/skeleton';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Table, TableHeader, TableRow, TableHead, TableCell } from '../components/ui/table';
import { MotionTableBody, MotionTableRow } from '../components/motion-table';
import { WasteClassificationBadges } from '../components/waste-classification-badges';
import { DesktopOnly, RecordCard, RecordCardList } from '../components/record-card';
import { rowFade, rowStagger } from '../lib/motion';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { PageSizeSelect } from '../components/page-size-select';
import { RowActions } from '../components/row-actions';
import { DEFAULT_PAGE_SIZE } from '../lib/page-size';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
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
import { useOnlineStatus } from '../hooks/use-online-status';

export const Route = createFileRoute('/parameters')({
    beforeLoad: async ({ context }) => {
        await requirePermission(context.queryClient, ['parameter', 'parameterType']);
    },
    component: ParametersPage,
});

type ParametersResponse = { items: Parameter[]; total: number };

function ParametersPage() {
    const queryClient = useQueryClient();
    const { can } = usePermissions();
    const isOnline = useOnlineStatus();
    const [activeTypeId, setActiveTypeId] = useState<string | undefined>(undefined);
    const [offset, setOffset] = useState(0);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

    const {
        data: types,
        isPending: isTypesPending,
        error: typesError,
    } = useQuery({
        queryKey: parameterTypesQueryKey,
        queryFn: () => apiClient.get<ParameterType[]>('/api/parameter-types'),
    });

    useEffect(() => {
        if (!activeTypeId && types && types.length > 0) {
            setActiveTypeId(types[0].id);
        }
    }, [types, activeTypeId]);

    const {
        data: parametersPage,
        isPending: isParametersPending,
        error: parametersError,
    } = useQuery({
        queryKey: ['parameters', activeTypeId, offset, pageSize],
        queryFn: () =>
            apiClient.get<ParametersResponse>(
                `/api/parameters?parameterTypeId=${activeTypeId}&limit=${pageSize}&offset=${offset}`,
            ),
        enabled: !!activeTypeId,
        placeholderData: keepPreviousData,
    });
    const parameters = parametersPage?.items;
    const total = parametersPage?.total ?? 0;
    const from = total === 0 ? 0 : offset + 1;
    const to = Math.min(offset + pageSize, total);

    const [editingParameter, setEditingParameter] = useState<Parameter | null>(null);
    const [showParameterForm, setShowParameterForm] = useState(false);
    const [deleteParameterTarget, setDeleteParameterTarget] = useState<Parameter | null>(null);

    const [editingType, setEditingType] = useState<ParameterType | null>(null);
    const [showTypeForm, setShowTypeForm] = useState(false);
    const [deleteTypeTarget, setDeleteTypeTarget] = useState<ParameterType | null>(null);

    function startParameterCreate() {
        setEditingParameter(null);
        setShowParameterForm(true);
    }

    function startParameterEdit(parameter: Parameter) {
        setEditingParameter(parameter);
        setShowParameterForm(true);
    }

    function startTypeCreate() {
        setEditingType(null);
        setShowTypeForm(true);
    }

    function startTypeEdit(parameterType: ParameterType) {
        setEditingType(parameterType);
        setShowTypeForm(true);
    }

    const removeParameter = useMutation({
        mutationFn: (id: string) => apiClient.delete<Parameter>(`/api/parameters/${id}`),
        onSuccess: async () => {
            setDeleteParameterTarget(null);
            toast.success('Parámetro eliminado.');
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['parameters'] }),
                queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
            ]);
        },
    });

    const toggleActive = useMutation({
        mutationFn: ({ id, active }: { id: string; active: boolean }) =>
            apiClient.patch<Parameter>(`/api/parameters/${id}/active`, { active }),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['parameters'] }),
                queryClient.invalidateQueries({ queryKey: wasteRequestCatalogsQueryKey }),
            ]);
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo cambiar el estado.');
        },
    });

    const removeType = useMutation({
        mutationFn: (id: string) => apiClient.delete<ParameterType>(`/api/parameter-types/${id}`),
        onSuccess: async () => {
            setDeleteTypeTarget(null);
            toast.success('Tipo de parámetro eliminado.');
            await queryClient.invalidateQueries({ queryKey: parameterTypesQueryKey });
        },
    });

    function typeName(parameterTypeId: string) {
        return types?.find((type) => type.id === parameterTypeId)?.name ?? parameterTypeId;
    }

    const selectedFilterType = types?.find((type) => type.id === activeTypeId);
    const isVehicleTypeFilter = selectedFilterType?.code === WASTE_REQUEST_CATALOG_CODES.vehicleType;
    const isWasteTypeFilter = selectedFilterType?.code === WASTE_REQUEST_CATALOG_CODES.wasteType;
    const isMeasurementUnitFilter = selectedFilterType?.code === WASTE_REQUEST_CATALOG_CODES.measurementUnit;
    const dynamicAttrs = sortedAttributes(selectedFilterType).filter(
        (attr) => !isWasteTypeFilter || attr.name === RESPEL_CODE_PARAMETER_ATTRIBUTE,
    );

    const renderWasteClassification = (parameter: Parameter) => (
        <WasteClassificationBadges
            hazardous={isHazardousWasteType(parameter.attributes)}
            ordinary={isOrdinaryWasteType(parameter.attributes)}
        />
    );

    const { data: measurementUnits } = useParametersForType(WASTE_REQUEST_CATALOG_CODES.measurementUnit);
    const measurementUnitNameById = new Map((measurementUnits ?? []).map((unit) => [unit.id, unit.name]));

    function attrDisplayValue(attr: ParameterTypeAttribute, parameter: Parameter) {
        const formatted = formatAttributeValue(attr, parameter.attributes[attr.name], parameter.id);
        if (isVehicleTypeFilter && attr.name === 'capacidad_maxima' && formatted !== '—') {
            const unitId = parameter.attributes.capacidadMaximaUnidadId;
            const unitName = typeof unitId === 'string' ? measurementUnitNameById.get(unitId) : undefined;
            if (unitName) {
                return `${formatted} ${unitName}`;
            }
        }
        return formatted;
    }

    const renderParameterStatus = (parameter: Parameter) =>
        can('parameter', 'toggleActive') && !isMeasurementUnitFilter ? (
            <Badge variant={parameter.active ? 'default' : 'outline'} asChild>
                <button
                    type="button"
                    disabled={toggleActive.isPending}
                    onClick={() =>
                        toggleActive.mutate({
                            id: parameter.id,
                            active: !parameter.active,
                        })
                    }
                >
                    {parameter.active ? 'Activo' : 'Inactivo'}
                </button>
            </Badge>
        ) : (
            <Badge variant={parameter.active ? 'default' : 'outline'}>
                {parameter.active ? 'Activo' : 'Inactivo'}
            </Badge>
        );

    const renderParameterActions = (parameter: Parameter) => (
        <>
            {!isMeasurementUnitFilter && can('parameter', 'update') && (
                <Button variant="ghost" size="icon-sm" onClick={() => startParameterEdit(parameter)}>
                    <Pencil />
                    <span className="sr-only">Editar</span>
                </Button>
            )}
            {!isMeasurementUnitFilter && can('parameter', 'delete') && (
                <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteParameterTarget(parameter)}
                >
                    <Trash2 />
                    <span className="sr-only">Eliminar</span>
                </Button>
            )}
        </>
    );

    const renderTypeActions = (type: ParameterType) => (
        <RowActions
            label="Acciones del tipo de parámetro"
            items={[
                ...(!type.isSystem && can('parameterType', 'update')
                    ? [
                          {
                              label: 'Editar',
                              icon: Pencil,
                              onSelect: () => startTypeEdit(type),
                          },
                      ]
                    : []),
                ...(!type.isSystem && can('parameterType', 'delete')
                    ? [
                          {
                              label: 'Eliminar',
                              icon: Trash2,
                              destructive: true,
                              onSelect: () => setDeleteTypeTarget(type),
                          },
                      ]
                    : []),
            ]}
        />
    );

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Parámetros' }]}>
            <div>
                <h1 className="text-2xl font-semibold text-foreground">Parámetros</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Gestiona los parámetros operativos y los tipos que definen su estructura.
                </p>
            </div>

            <Tabs defaultValue="parameters" className="mt-2 flex flex-col gap-6">
                <TabsList variant={"line"}>
                    <TabsTrigger value="parameters">Parámetros</TabsTrigger>
                    <TabsTrigger value="parameter-types">Tipos de parámetro</TabsTrigger>
                </TabsList>

                <TabsContent value="parameters" className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div className="grid max-w-xs gap-2">
                            <Label htmlFor="filter-type">Tipo de parámetro</Label>
                            {isTypesPending ? (
                                <Skeleton className="h-9 w-full" />
                            ) : (
                                <Select
                                    value={activeTypeId}
                                    onValueChange={(value) => {
                                        setActiveTypeId(value);
                                        setOffset(0);
                                    }}
                                >
                                    <SelectTrigger id="filter-type" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {types?.map((type) => (
                                            <SelectItem key={type.id} value={type.id}>
                                                {type.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                            {selectedFilterType?.description && (
                                <p className="text-xs text-muted-foreground">{selectedFilterType.description}</p>
                            )}
                            {isMeasurementUnitFilter && (
                                <p className="text-xs text-muted-foreground">
                                    Unidades estándar del sistema. El factor de conversión es relativo al kilogramo y no se puede modificar.
                                </p>
                            )}
                        </div>
                        {!isMeasurementUnitFilter && can('parameter', 'create') && (
                            <Button disabled={!isOnline} onClick={startParameterCreate}>
                                <Plus />
                                Crear parámetro
                            </Button>
                        )}
                    </div>

                    <ResponsiveDialog open={showParameterForm} onOpenChange={setShowParameterForm}>
                        <ResponsiveDialogContent size="wide" className="max-h-[85vh] overflow-y-auto">
                            <ParameterForm
                                parameter={editingParameter ?? undefined}
                                parameterTypes={types}
                                defaultParameterTypeId={activeTypeId}
                                onDone={() => setShowParameterForm(false)}
                            />
                        </ResponsiveDialogContent>
                    </ResponsiveDialog>

                    {parametersError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(parametersError as ApiError).message ?? 'No se pudieron cargar los parámetros.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {isParametersPending && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {!isParametersPending && (!parameters || parameters.length === 0) && (
                        <p className="py-8 text-center text-sm text-muted-foreground">Todavía no hay parámetros.</p>
                    )}

                    {!!parameters?.length && (
                        <RecordCardList>
                            {parameters.map((parameter) => (
                                <RecordCard
                                    key={parameter.id}
                                    title={parameter.name}
                                    subtitle={<span className="font-mono text-xs">{parameter.code}</span>}
                                    badge={renderParameterStatus(parameter)}
                                    fields={[
                                        ...(isWasteTypeFilter
                                            ? []
                                            : [{ label: 'Tipo', value: typeName(parameter.parameterTypeId) }]),
                                        ...dynamicAttrs.map((attr) => ({
                                            label: attr.label,
                                            value: attrDisplayValue(attr, parameter),
                                        })),
                                        ...(isWasteTypeFilter
                                            ? [{ label: 'Clasificación', value: renderWasteClassification(parameter) }]
                                            : []),
                                    ]}
                                    actions={renderParameterActions(parameter)}
                                />
                            ))}
                        </RecordCardList>
                    )}

                    {!!parameters?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Código</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        {!isWasteTypeFilter && <TableHead>Tipo</TableHead>}
                                        {dynamicAttrs.map((attr) => (
                                            <TableHead key={attr.id}>{attr.label}</TableHead>
                                        ))}
                                        {isWasteTypeFilter && <TableHead>Clasificación</TableHead>}
                                        <TableHead>Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody
                                    variants={rowStagger}
                                    initial="hidden"
                                    animate="visible"
                                    key={`${activeTypeId}-${offset}`}
                                >
                                    {parameters.map((parameter) => (
                                        <MotionTableRow variants={rowFade} key={parameter.id}>
                                            <TableCell>{renderParameterActions(parameter)}</TableCell>
                                            <TableCell className="font-mono text-xs">{parameter.code}</TableCell>
                                            <TableCell>{parameter.name}</TableCell>
                                            {!isWasteTypeFilter && (
                                                <TableCell className="text-muted-foreground">
                                                    {typeName(parameter.parameterTypeId)}
                                                </TableCell>
                                            )}
                                            {dynamicAttrs.map((attr) => (
                                                <TableCell key={attr.id} className="text-muted-foreground">
                                                    {attrDisplayValue(attr, parameter)}
                                                </TableCell>
                                            ))}
                                            {isWasteTypeFilter && (
                                                <TableCell>{renderWasteClassification(parameter)}</TableCell>
                                            )}
                                            <TableCell>{renderParameterStatus(parameter)}</TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}

                    {!!parameters?.length && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                            <div className="flex items-center gap-2">
                                <span>
                                    {from}–{to} de {total}
                                </span>
                                <PageSizeSelect
                                    id="parameters-page-size"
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

                    <AlertDialog
                        open={!!deleteParameterTarget}
                        onOpenChange={(open) => !open && setDeleteParameterTarget(null)}
                    >
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar {deleteParameterTarget?.name}?</AlertDialogTitle>
                                <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    disabled={removeParameter.isPending}
                                    onClick={() => deleteParameterTarget && removeParameter.mutate(deleteParameterTarget.id)}
                                >
                                    {removeParameter.isPending ? 'Eliminando…' : 'Eliminar'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </TabsContent>

                <TabsContent value="parameter-types" className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="text-sm text-muted-foreground">
                            Los tipos definen la estructura de los parámetros que los usan.
                        </p>
                        {can('parameterType', 'create') && (
                            <Button disabled={!isOnline} onClick={startTypeCreate}>
                                <Plus />
                                Crear tipo
                            </Button>
                        )}
                    </div>

                    <ResponsiveDialog open={showTypeForm} onOpenChange={setShowTypeForm}>
                        <ResponsiveDialogContent size="detail" className="max-h-[85vh] overflow-y-auto">
                            <ParameterTypeForm parameterType={editingType ?? undefined} onDone={() => setShowTypeForm(false)} />
                        </ResponsiveDialogContent>
                    </ResponsiveDialog>

                    {typesError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(typesError as ApiError).message ?? 'No se pudieron cargar los tipos de parámetro.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    {isTypesPending && (
                        <div className="flex flex-col gap-2">
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    )}

                    {!isTypesPending && (!types || types.length === 0) && (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            Todavía no hay tipos de parámetro.
                        </p>
                    )}

                    {!!types?.length && (
                        <RecordCardList>
                            {types.map((type) => (
                                <RecordCard
                                    key={type.id}
                                    title={type.name}
                                    subtitle={
                                        <span className="flex flex-col gap-0.5">
                                            <span className="font-mono text-xs">{type.code}</span>
                                            {type.description && (
                                                <span className="text-xs">{type.description}</span>
                                            )}
                                        </span>
                                    }
                                    badge={type.isSystem ? <Badge variant="secondary">Sistema</Badge> : undefined}
                                    fields={[{ label: 'Atributos', value: type.attributeDefinitions.length }]}
                                    actions={
                                        !type.isSystem && (can('parameterType', 'update') || can('parameterType', 'delete'))
                                            ? renderTypeActions(type)
                                            : undefined
                                    }
                                />
                            ))}
                        </RecordCardList>
                    )}

                    {!!types?.length && (
                        <DesktopOnly className="rounded-lg border border-border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Acciones</TableHead>
                                        <TableHead>Código</TableHead>
                                        <TableHead>Nombre</TableHead>
                                        <TableHead>Atributos</TableHead>
                                        <TableHead>Sistema</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <MotionTableBody variants={rowStagger} initial="hidden" animate="visible">
                                    {types.map((type) => (
                                        <MotionTableRow variants={rowFade} key={type.id}>
                                            <TableCell>{renderTypeActions(type)}</TableCell>
                                            <TableCell className="font-mono text-xs">{type.code}</TableCell>
                                            <TableCell className="whitespace-normal">
                                                <div className="flex flex-col gap-0.5">
                                                    <span>{type.name}</span>
                                                    {type.description && (
                                                        <span className="text-xs text-muted-foreground">
                                                            {type.description}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {type.attributeDefinitions.length}
                                            </TableCell>
                                            <TableCell>
                                                {type.isSystem ? <Badge variant="secondary">Sistema</Badge> : '—'}
                                            </TableCell>
                                        </MotionTableRow>
                                    ))}
                                </MotionTableBody>
                            </Table>
                        </DesktopOnly>
                    )}

                    <AlertDialog open={!!deleteTypeTarget} onOpenChange={(open) => !open && setDeleteTypeTarget(null)}>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar {deleteTypeTarget?.name}?</AlertDialogTitle>
                                <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                    disabled={removeType.isPending}
                                    onClick={() => deleteTypeTarget && removeType.mutate(deleteTypeTarget.id)}
                                >
                                    {removeType.isPending ? 'Eliminando…' : 'Eliminar'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}
