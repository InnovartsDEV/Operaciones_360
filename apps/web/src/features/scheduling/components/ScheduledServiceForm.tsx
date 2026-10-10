import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client, CreateScheduledService, CrewMemberDraft, ScheduledService } from '@repo/shared';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { TimePicker } from '@/components/ui/time-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useActiveVehicles, useClientWasteTypes, useDrivers, useVehicleAssignments } from '../api/hooks';
import { assignmentToast } from '../lib/assignment-toast';
import { CrewEditor } from './CrewEditor';
import { VehicleDocsBadge } from './VehicleDocsBadge';
import { CreateDriverButton } from './CreateDriverButton';
import { ClientCarteraNotice } from './ClientCarteraNotice';
import { WasteTypeMultiSelect } from './WasteTypeMultiSelect';

type ClientsResponse = { items: Client[]; total: number };

const DEFAULT_DURATION_MINUTES = 60;
const NO_WASTE_TYPES_MESSAGE = 'El cliente no tiene tarifas con tipo de residuo vigentes';

const PRIORITY_OPTIONS: { value: CreateScheduledService['priority']; label: string }[] = [
    { value: 'BAJA', label: 'Baja' },
    { value: 'MEDIA', label: 'Media' },
    { value: 'ALTA', label: 'Alta' },
    { value: 'URGENTE', label: 'Urgente' },
];

export function ScheduledServiceForm({ onDone }: { onDone: () => void }) {
    const queryClient = useQueryClient();
    const [vehicleId, setVehicleId] = useState('');
    const [clientId, setClientId] = useState('');
    const [clientSearch, setClientSearch] = useState('');
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);
    const [serviceDate, setServiceDate] = useState('');
    const [wasteTypeSelection, setWasteTypeSelection] = useState<string[]>([]);
    const [pickupTime, setPickupTime] = useState('');
    const [durationMinutes, setDurationMinutes] = useState(DEFAULT_DURATION_MINUTES);
    const [driverId, setDriverId] = useState('');
    const [driverName, setDriverName] = useState('');
    const [crew, setCrew] = useState<CrewMemberDraft[]>([]);
    const [label, setLabel] = useState('');
    const [estimatedLoad, setEstimatedLoad] = useState('');
    const [notificationEmail, setNotificationEmail] = useState('');
    const [priority, setPriority] = useState<CreateScheduledService['priority']>('MEDIA');

    const { data: activeVehicles } = useActiveVehicles();
    const { data: drivers } = useDrivers();
    const { data: assignments } = useVehicleAssignments();
    const activeDrivers = drivers?.filter((driver) => driver.isActive) ?? [];

    function handleVehicleChange(newVehicleId: string) {
        setVehicleId(newVehicleId);
        if (driverId) return;
        const assigned = (assignments ?? [])
            .filter((assignment) => assignment.vehicleId === newVehicleId && assignment.isActive)
            .map((assignment) => activeDrivers.find((driver) => driver.id === assignment.driverId))
            .filter((driver): driver is (typeof activeDrivers)[number] => !!driver);
        if (assigned.length === 1) {
            setDriverId(assigned[0].id);
            setDriverName(assigned[0].name);
        }
    }

    function handleSelectDriver(id: string) {
        setDriverId(id);
        setDriverName(activeDrivers.find((driver) => driver.id === id)?.name ?? '');
    }

    const { data: clientsData, isPending: clientsPending } = useQuery({
        queryKey: ['clients-picker', clientSearch] as const,
        queryFn: () =>
            apiClient.get<ClientsResponse>(`/api/clients?search=${encodeURIComponent(clientSearch)}&limit=50`),
        enabled: clientSearch.length > 0,
    });
    const clients = clientsData?.items ?? [];

    const wasteTypesQuery = useClientWasteTypes(clientId, serviceDate);
    const wasteTypeOptions = wasteTypesQuery.data;
    const wasteTypeIds = wasteTypeOptions
        ? wasteTypeSelection.filter((id) => wasteTypeOptions.some((option) => option.id === id))
        : [];
    const wasteTypesReady = !!clientId && !!serviceDate;
    const noWasteTypesAvailable = wasteTypesReady && !!wasteTypeOptions && wasteTypeOptions.length === 0;

    function handleSelectClient(client: Client) {
        setWasteTypeSelection([]);
        setClientId(client.id);
        setSelectedClient(client);
        setClientSearch('');
    }

    const isValid = !!vehicleId && !!clientId && !!serviceDate && !!pickupTime && wasteTypeIds.length > 0;

    const save = useMutation({
        mutationFn: () => {
            const body: CreateScheduledService = {
                vehicleId,
                clientId,
                wasteTypeIds,
                serviceDate,
                pickupTime,
                durationMinutes,
                driverId: driverId || undefined,
                driverName: driverName.trim() || undefined,
                label: label.trim() || undefined,
                estimatedLoad: estimatedLoad ? Number(estimatedLoad) : 0,
                notificationEmail: notificationEmail.trim() || undefined,
                priority,
                crew,
            };
            return apiClient.postWithMeta<ScheduledService>('/api/scheduled-services', body);
        },
        onSuccess: async ({ meta }) => {
            assignmentToast('Servicio puntual registrado.', meta?.notification);
            await queryClient.invalidateQueries({
                queryKey: schedulingKeys.routeSchedule(),
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!isValid) return;
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Registrar servicio puntual</DialogTitle>
                <DialogDescription>
                    Servicio no asociado a una ruta fija — se incluye en la programación operativa del
                    día que elijas.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo registrar el servicio.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="ss-vehicle">Vehículo</Label>
                    <Select value={vehicleId || undefined} onValueChange={handleVehicleChange}>
                        <SelectTrigger id="ss-vehicle" className="w-full">
                            <SelectValue placeholder="Selecciona un vehículo" />
                        </SelectTrigger>
                        <SelectContent>
                            {activeVehicles?.map((v) => (
                                <SelectItem key={v.id} value={v.id}>
                                    <span className="flex items-center gap-2">
                                        <span>
                                            {v.plate}
                                            {v.name ? ` — ${v.name}` : ''}
                                        </span>
                                        <VehicleDocsBadge documents={v.documents} />
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="ss-client">Cliente</Label>
                    {selectedClient ? (
                        <div className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
                            <span>{selectedClient.name}</span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setSelectedClient(null);
                                    setClientId('');
                                    setWasteTypeSelection([]);
                                }}
                            >
                                Cambiar
                            </Button>
                        </div>
                    ) : (
                        <>
                            <Input
                                id="ss-client"
                                placeholder="Buscar cliente por nombre o documento…"
                                value={clientSearch}
                                onChange={(e) => setClientSearch(e.target.value)}
                            />
                            {clientSearch.length > 0 && (
                                <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                                    {clientsPending && (
                                        <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
                                    )}
                                    {!clientsPending && clients.length === 0 && (
                                        <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
                                    )}
                                    {clients.map((client) => (
                                        <button
                                            key={client.id}
                                            type="button"
                                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent"
                                            onClick={() => handleSelectClient(client)}
                                        >
                                            {client.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                    <ClientCarteraNotice clientId={clientId} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="ss-waste-types">Tipo de residuo</Label>
                    <WasteTypeMultiSelect
                        id="ss-waste-types"
                        options={wasteTypeOptions ?? []}
                        value={wasteTypeIds}
                        onChange={setWasteTypeSelection}
                        disabled={!wasteTypesReady || noWasteTypesAvailable}
                        loading={wasteTypesReady && wasteTypesQuery.isPending}
                        describedBy="ss-waste-types-note"
                    />
                    <p
                        id="ss-waste-types-note"
                        className={noWasteTypesAvailable ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
                    >
                        {noWasteTypesAvailable
                            ? NO_WASTE_TYPES_MESSAGE
                            : wasteTypesQuery.isError
                              ? 'No se pudieron cargar los tipos de residuo del cliente.'
                              : wasteTypesReady
                                ? 'Solo se listan los tipos de las tarifas vigentes del cliente.'
                                : 'Elige primero el cliente y la fecha.'}
                    </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="ss-date">Fecha</Label>
                        <DatePicker
                            id="ss-date"
                            value={serviceDate}
                            onChange={(value) => setServiceDate(value ?? '')}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="ss-time">Hora</Label>
                        <TimePicker id="ss-time" value={pickupTime} onChange={setPickupTime} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="ss-duration">Duración (min)</Label>
                        <Input
                            id="ss-duration"
                            type="number"
                            min={15}
                            max={480}
                            step={15}
                            value={durationMinutes}
                            onChange={(e) => setDurationMinutes(Number(e.target.value))}
                            required
                        />
                    </div>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="ss-driver">Conductor (opcional)</Label>
                    {activeDrivers.length > 0 ? (
                        <div className="flex gap-2">
                            <Select value={driverId || undefined} onValueChange={handleSelectDriver}>
                                <SelectTrigger id="ss-driver" className="w-full">
                                    <SelectValue placeholder="Selecciona un conductor" />
                                </SelectTrigger>
                                <SelectContent>
                                    {activeDrivers.map((driver) => (
                                        <SelectItem key={driver.id} value={driver.id}>
                                            {driver.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <CreateDriverButton onCreated={(driver) => handleSelectDriver(driver.id)} />
                        </div>
                    ) : (
                        <div className="flex gap-2">
                            <Input
                                id="ss-driver"
                                value={driverName}
                                onChange={(e) => setDriverName(e.target.value)}
                            />
                            <CreateDriverButton onCreated={(driver) => handleSelectDriver(driver.id)} />
                        </div>
                    )}
                </div>

                <CrewEditor crew={crew} onChange={setCrew} />

                <div className="grid gap-2">
                    <Label htmlFor="ss-priority">Prioridad</Label>
                    <Select
                        value={priority}
                        onValueChange={(value) => setPriority(value as CreateScheduledService['priority'])}
                    >
                        <SelectTrigger id="ss-priority" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {PRIORITY_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {(priority === 'ALTA' || priority === 'URGENTE') && (
                    <Alert className="border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400">
                        <AlertTriangle />
                        <AlertDescription>
                            Se notificará por correo a la tripulación asignada al vehículo.
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="ss-label">Detalle (opcional)</Label>
                    <Input id="ss-label" value={label} onChange={(e) => setLabel(e.target.value)} />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="ss-load">Carga estimada (opcional)</Label>
                        <Input
                            id="ss-load"
                            type="number"
                            min={0}
                            value={estimatedLoad}
                            onChange={(e) => setEstimatedLoad(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="ss-notification-email">Correo de seguimiento (opcional)</Label>
                        <Input
                            id="ss-notification-email"
                            type="email"
                            value={notificationEmail}
                            onChange={(e) => setNotificationEmail(e.target.value)}
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isValid}>
                        {save.isPending ? 'Guardando…' : 'Registrar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
