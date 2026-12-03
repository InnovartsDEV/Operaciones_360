import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { vehicleNeedsTare, type ClientFleetDriver, type ClientFleetVehicle } from '@repo/shared';
import { AlertCircle, Pencil, Plus, Power, PowerOff, Search, Truck, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '../data-table';
import { RowActions } from '../row-actions';
import { ClientDriverForm } from './ClientDriverForm';
import { useHasModule } from '@/lib/permissions';
import { ClientVehicleForm } from './ClientVehicleForm';
import {
    CLIENT_DRIVER_DOCUMENT_TYPES,
    clientFleetKeys,
    useClientFleetCatalogs,
    useClientFleetDrivers,
    useClientFleetVehicles,
} from './client-fleet-api';

function normalize(value: string) {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();
}

const kgFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

function StatusBadge({ active }: { active: boolean }) {
    return active ? <Badge variant="secondary">Activo</Badge> : <Badge variant="outline">Inactivo</Badge>;
}

function SectionHeader({
    title,
    count,
    canEdit,
    addLabel,
    onAdd,
}: {
    title: string;
    count: number | null;
    canEdit: boolean;
    addLabel: string;
    onAdd: () => void;
}) {
    return (
        <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-0.5">
                <h2 className="text-lg font-semibold text-foreground">{title}</h2>
                <p className="text-sm text-muted-foreground">
                    {count === null ? 'Cargando…' : `${count} registrado${count === 1 ? '' : 's'}`}
                </p>
            </div>
            {canEdit && (
                <Button size="sm" onClick={onAdd}>
                    <Plus />
                    {addLabel}
                </Button>
            )}
        </div>
    );
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
    return (
        <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={label}
                aria-label={label}
                className="pl-8"
            />
        </div>
    );
}

function TableSkeleton() {
    return (
        <div className="flex flex-col gap-3">
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
        </div>
    );
}

function LoadError({ error, fallback }: { error: unknown; fallback: string }) {
    return (
        <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{(error as ApiError).message ?? fallback}</AlertDescription>
        </Alert>
    );
}

export function ClientFleetPanel({
    basePath,
    catalogsPath,
    canEdit,
    internal = false,
}: {
    basePath: string;
    catalogsPath: string;
    canEdit: boolean;
    internal?: boolean;
}) {
    const vehicles = useClientFleetVehicles(basePath);
    const drivers = useClientFleetDrivers(basePath);
    const [tab, setTab] = useState<FleetTab>('vehicles');

    return (
        <Tabs value={tab} onValueChange={(value) => setTab(value as FleetTab)} className="gap-4">
            <TabsList variant={'line'}>
                <TabsTrigger value="vehicles">
                    <Truck />
                    Vehículos
                    <TabCount count={vehicles.data?.length} />
                </TabsTrigger>
                <TabsTrigger value="drivers">
                    <UserRound />
                    Conductores
                    <TabCount count={drivers.data?.length} />
                </TabsTrigger>
            </TabsList>
            <TabsContent value="vehicles">
                <ClientVehiclesSection
                    basePath={basePath}
                    catalogsPath={catalogsPath}
                    canEdit={canEdit}
                    internal={internal}
                />
            </TabsContent>
            <TabsContent value="drivers">
                <ClientDriversSection basePath={basePath} canEdit={canEdit} />
            </TabsContent>
        </Tabs>
    );
}

type FleetTab = 'vehicles' | 'drivers';

function TabCount({ count }: { count: number | undefined }) {
    if (count === undefined) return null;
    return (
        <Badge variant="secondary" className="h-5 min-w-5 rounded-full px-1.5 tabular-nums">
            {count}
        </Badge>
    );
}

function ClientVehiclesSection({
    basePath,
    catalogsPath,
    canEdit,
    internal = false,
}: {
    basePath: string;
    catalogsPath: string;
    canEdit: boolean;
    internal?: boolean;
}) {
    const queryClient = useQueryClient();
    const vehicles = useClientFleetVehicles(basePath);
    const catalogs = useClientFleetCatalogs(catalogsPath);
    const [search, setSearch] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<ClientFleetVehicle | undefined>();

    const toggleActive = useMutation({
        mutationFn: (vehicle: ClientFleetVehicle) =>
            apiClient.patch<ClientFleetVehicle>(`${basePath}/vehicles/${vehicle.id}/active`, {
                isActive: !vehicle.isActive,
            }),
        onSuccess: async (saved) => {
            toast.success(saved.isActive ? 'Vehículo activado.' : 'Vehículo desactivado.');
            await queryClient.invalidateQueries({ queryKey: clientFleetKeys.vehicles(basePath) });
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo actualizar el vehículo.'),
    });

    const rows = useMemo(() => {
        const term = normalize(search.trim());
        const all = vehicles.data ?? [];
        if (!term) return all;
        return all.filter((vehicle) =>
            normalize(
                [vehicle.plate, vehicle.name ?? '', vehicle.vehicleTypeName ?? '', vehicle.codigoRunt ?? ''].join(' '),
            ).includes(term),
        );
    }, [vehicles.data, search]);

    const weighingEnabled = useHasModule('WEIGHING', internal);
    const columns = useMemo<ColumnDef<ClientFleetVehicle>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => {
                    const vehicle = row.original;
                    if (!canEdit) return null;
                    return (
                        <RowActions
                            label={`Acciones del vehículo ${vehicle.plate}`}
                            items={[
                                {
                                    label: 'Editar',
                                    icon: Pencil,
                                    onSelect: () => {
                                        setEditing(vehicle);
                                        setFormOpen(true);
                                    },
                                },
                                {
                                    label: vehicle.isActive ? 'Desactivar' : 'Activar',
                                    icon: vehicle.isActive ? PowerOff : Power,
                                    onSelect: () => toggleActive.mutate(vehicle),
                                },
                            ]}
                        />
                    );
                },
            },
            {
                id: 'plate',
                header: 'Placa',
                accessorFn: (vehicle) => vehicle.plate,
                meta: { mobile: 'title' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[13px] text-foreground">{row.original.plate}</span>
                        {internal && row.original.name && (
                            <span className="text-xs text-muted-foreground">{row.original.name}</span>
                        )}
                    </div>
                ),
            },
            {
                id: 'type',
                header: weighingEnabled ? 'Tipo y ejes' : 'Tipo',
                accessorFn: (vehicle) => vehicle.vehicleTypeName ?? '',
                meta: { mobileLabel: weighingEnabled ? 'Tipo y ejes' : 'Tipo' },
                cell: ({ row }) =>
                    row.original.vehicleTypeName ? (
                        <div className="flex flex-col gap-0.5">
                            <span className="text-[13px] text-foreground">{row.original.vehicleTypeName}</span>
                            {weighingEnabled && row.original.axleConfigurationName && (
                                <span className="text-xs text-muted-foreground">
                                    {row.original.axleConfigurationName}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
            {
                id: 'runt',
                header: 'RUNT',
                accessorFn: (vehicle) => vehicle.codigoRunt ?? '',
                meta: { mobileLabel: 'RUNT' },
                cell: ({ row }) =>
                    row.original.codigoRunt ? (
                        <span className="font-mono text-[13px]">{row.original.codigoRunt}</span>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
            ...(weighingEnabled ? [{
                id: 'weighing',
                header: 'Pesaje de salida',
                accessorFn: (vehicle) => (vehicle.requiresExitWeighing ? 'Sí' : 'No'),
                meta: { mobileLabel: 'Pesaje de salida' },
                cell: ({ row }) => (
                    <div className="flex flex-col items-start gap-0.5">
                        <span className="text-[13px]">{row.original.requiresExitWeighing ? 'Sí' : 'No'}</span>
                        {vehicleNeedsTare(row.original) ? (
                            <Badge variant="destructive">Falta tara</Badge>
                        ) : (
                            <span className="text-xs text-muted-foreground">
                                Tara {kgFormat.format(row.original.tareWeight as number)} kg
                            </span>
                        )}
                    </div>
                ),
            } satisfies ColumnDef<ClientFleetVehicle>] : []),
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (vehicle) => (vehicle.isActive ? 'Activo' : 'Inactivo'),
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => <StatusBadge active={row.original.isActive} />,
            },
        ],
        [canEdit, internal, weighingEnabled, toggleActive],
    );

    return (
        <section className="flex flex-col gap-3">
            <SectionHeader
                title="Vehículos"
                count={vehicles.data ? vehicles.data.length : null}
                canEdit={canEdit}
                addLabel="Agregar vehículo"
                onAdd={() => {
                    setEditing(undefined);
                    setFormOpen(true);
                }}
            />
            {vehicles.error && <LoadError error={vehicles.error} fallback="No se pudieron cargar los vehículos." />}
            {vehicles.isPending ? (
                <TableSkeleton />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    getRowId={(vehicle) => vehicle.id}
                    enableColumnFilters={false}
                    pageSizeOptions={[10, 25, 50]}
                    defaultPageSize={10}
                    emptyMessage={
                        vehicles.data?.length
                            ? 'Ningún vehículo coincide con la búsqueda.'
                            : 'Aún no hay vehículos registrados.'
                    }
                    toolbar={<SearchBox value={search} onChange={setSearch} label="Buscar por placa, nombre o tipo" />}
                />
            )}
            <ResponsiveDialog open={formOpen} onOpenChange={setFormOpen}>
                <ResponsiveDialogContent className="sm:max-w-xl">
                    {formOpen && (
                        <ClientVehicleForm
                            basePath={basePath}
                            vehicle={editing}
                            catalogs={catalogs.data}
                            internal={internal}
                            onDone={() => setFormOpen(false)}
                        />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}

function documentTypeLabel(value: string) {
    return CLIENT_DRIVER_DOCUMENT_TYPES.find((option) => option.value === value)?.label ?? value;
}

function ClientDriversSection({ basePath, canEdit }: { basePath: string; canEdit: boolean }) {
    const queryClient = useQueryClient();
    const drivers = useClientFleetDrivers(basePath);
    const [search, setSearch] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<ClientFleetDriver | undefined>();

    const toggleActive = useMutation({
        mutationFn: (driver: ClientFleetDriver) =>
            apiClient.patch<ClientFleetDriver>(`${basePath}/drivers/${driver.id}/active`, {
                isActive: !driver.isActive,
            }),
        onSuccess: async (saved) => {
            toast.success(saved.isActive ? 'Conductor activado.' : 'Conductor desactivado.');
            await queryClient.invalidateQueries({ queryKey: clientFleetKeys.drivers(basePath) });
        },
        onError: (error) => toast.error((error as ApiError).message ?? 'No se pudo actualizar el conductor.'),
    });

    const rows = useMemo(() => {
        const term = normalize(search.trim());
        const all = drivers.data ?? [];
        if (!term) return all;
        return all.filter((driver) =>
            normalize([driver.name, driver.numberDocument, driver.phone ?? ''].join(' ')).includes(term),
        );
    }, [drivers.data, search]);

    const columns = useMemo<ColumnDef<ClientFleetDriver>[]>(
        () => [
            {
                id: 'actions',
                header: '',
                enableSorting: false,
                cell: ({ row }) => {
                    const driver = row.original;
                    if (!canEdit) return null;
                    return (
                        <RowActions
                            label={`Acciones del conductor ${driver.name}`}
                            items={[
                                {
                                    label: 'Editar',
                                    icon: Pencil,
                                    onSelect: () => {
                                        setEditing(driver);
                                        setFormOpen(true);
                                    },
                                },
                                {
                                    label: driver.isActive ? 'Desactivar' : 'Activar',
                                    icon: driver.isActive ? PowerOff : Power,
                                    onSelect: () => toggleActive.mutate(driver),
                                },
                            ]}
                        />
                    );
                },
            },
            {
                id: 'name',
                header: 'Nombre',
                accessorFn: (driver) => driver.name,
                meta: { mobile: 'title' },
                cell: ({ row }) => <span className="text-[13px] text-foreground">{row.original.name}</span>,
            },
            {
                id: 'document',
                header: 'Documento',
                accessorFn: (driver) => `${driver.typeDocument} ${driver.numberDocument}`,
                meta: { mobile: 'subtitle' },
                cell: ({ row }) => (
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[13px] text-foreground">
                            {documentTypeLabel(row.original.typeDocument)}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">{row.original.numberDocument}</span>
                    </div>
                ),
            },
            {
                id: 'phone',
                header: 'Teléfono',
                accessorFn: (driver) => driver.phone ?? '',
                meta: { mobileLabel: 'Teléfono' },
                cell: ({ row }) =>
                    row.original.phone ? (
                        <span className="text-[13px]">{row.original.phone}</span>
                    ) : (
                        <span className="text-muted-foreground">—</span>
                    ),
            },
            {
                id: 'status',
                header: 'Estado',
                accessorFn: (driver) => (driver.isActive ? 'Activo' : 'Inactivo'),
                meta: { mobileLabel: 'Estado' },
                cell: ({ row }) => <StatusBadge active={row.original.isActive} />,
            },
        ],
        [canEdit, toggleActive],
    );

    return (
        <section className="flex flex-col gap-3">
            <SectionHeader
                title="Conductores"
                count={drivers.data ? drivers.data.length : null}
                canEdit={canEdit}
                addLabel="Agregar conductor"
                onAdd={() => {
                    setEditing(undefined);
                    setFormOpen(true);
                }}
            />
            {drivers.error && <LoadError error={drivers.error} fallback="No se pudieron cargar los conductores." />}
            {drivers.isPending ? (
                <TableSkeleton />
            ) : (
                <DataTable
                    columns={columns}
                    data={rows}
                    getRowId={(driver) => driver.id}
                    enableColumnFilters={false}
                    pageSizeOptions={[10, 25, 50]}
                    defaultPageSize={10}
                    emptyMessage={
                        drivers.data?.length
                            ? 'Ningún conductor coincide con la búsqueda.'
                            : 'Aún no hay conductores registrados.'
                    }
                    toolbar={<SearchBox value={search} onChange={setSearch} label="Buscar por nombre o documento" />}
                />
            )}
            <ResponsiveDialog open={formOpen} onOpenChange={setFormOpen}>
                <ResponsiveDialogContent className="sm:max-w-lg">
                    {formOpen && (
                        <ClientDriverForm basePath={basePath} driver={editing} onDone={() => setFormOpen(false)} />
                    )}
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </section>
    );
}
