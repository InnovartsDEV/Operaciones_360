import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Client, CrewMemberDraft, ScheduleServiceRow, UpdateScheduledService } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { TimePicker } from '@/components/ui/time-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useActiveVehicles, useClientWasteTypes, useDrivers, useVehicleAssignments } from '../api/hooks';
import { useUpdateScheduledService } from '../api/use-update-scheduled-service';
import { isFixedRouteService, isRequestLinkedService } from '../lib/service-origin';
import { CrewEditor } from './CrewEditor';
import { VehicleDocsBadge } from './VehicleDocsBadge';
import { CreateDriverButton } from './CreateDriverButton';
import { ClientCarteraNotice } from './ClientCarteraNotice';
import { WasteTypeMultiSelect } from './WasteTypeMultiSelect';

type ClientsResponse = { items: Client[]; total: number };

const NO_WASTE_TYPES_MESSAGE = 'El cliente no tiene tarifas con tipo de residuo vigentes';

function toCrewDrafts(service: ScheduleServiceRow): CrewMemberDraft[] {
    return service.crew.map((member) => ({
        name: member.name,
        documentNumber: member.documentNumber,
        role: member.role,
        email: member.email,
    }));
}

function sameCrew(a: CrewMemberDraft[], b: CrewMemberDraft[]) {
    return JSON.stringify(a) === JSON.stringify(b);
}

export function ScheduledServiceEditForm({ service, onDone }: { service: ScheduleServiceRow; onDone: () => void }) {
    const fixedRoute = isFixedRouteService(service);
    const requestLinked = isRequestLinkedService(service);
    const dateLocked = fixedRoute;
    const clientLocked = fixedRoute || requestLinked;
    const detailLocked = requestLinked;
    const nativeAdHoc = !fixedRoute && !requestLinked;
    const storedWasteTypes = service.wasteTypes;

    const initialDate = service.serviceDate.slice(0, 10);
    const initialCrew = toCrewDrafts(service);

    const [vehicleId, setVehicleId] = useState(service.vehicleId);
    const [clientId, setClientId] = useState(service.clientId ?? '');
    const [clientName, setClientName] = useState(service.clientName ?? '');
    const [clientSearch, setClientSearch] = useState('');
    const [serviceDate, setServiceDate] = useState(initialDate);
    const [pickupTime, setPickupTime] = useState(service.pickupTime ?? '');
    const [durationMinutes, setDurationMinutes] = useState(
        service.durationMinutes !== null ? String(service.durationMinutes) : '',
    );
    const [driverId, setDriverId] = useState(service.driverId ?? '');
    const [driverName, setDriverName] = useState(service.driverName ?? '');
    const [crew, setCrew] = useState<CrewMemberDraft[]>(initialCrew);
    const [label, setLabel] = useState(service.label ?? '');
    const [estimatedLoad, setEstimatedLoad] = useState(
        service.estimatedLoad !== null ? String(service.estimatedLoad) : '',
    );
    const [notificationEmail, setNotificationEmail] = useState(service.notificationEmail ?? '');
    const [wasteTypeSelection, setWasteTypeSelection] = useState<string[]>(storedWasteTypes.map((type) => type.id));
    const [wasteTypesTouched, setWasteTypesTouched] = useState(false);

    const { data: activeVehicles } = useActiveVehicles();
    const { data: drivers } = useDrivers();
    const { data: assignments } = useVehicleAssignments();
    const activeDrivers = drivers?.filter((driver) => driver.isActive) ?? [];

    function handleVehicleChange(newVehicleId: string) {
        setVehicleId(newVehicleId);
        const assigned = (assignments ?? [])
            .filter((assignment) => assignment.vehicleId === newVehicleId && assignment.isActive)
            .map((assignment) => activeDrivers.find((driver) => driver.id === assignment.driverId))
            .filter((driver): driver is (typeof activeDrivers)[number] => !!driver);
        if (assigned.length === 1) {
            setDriverId(assigned[0].id);
            setDriverName(assigned[0].name);
        } else {
            setDriverId('');
            setDriverName('');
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
        enabled: !clientLocked && clientSearch.length > 0,
    });
    const clients = clientsData?.items ?? [];

    const wasteTypesQuery = useClientWasteTypes(nativeAdHoc ? clientId : '', nativeAdHoc ? serviceDate : '');
    const wasteTypeOptions = wasteTypesQuery.data;
    const clientOrDateChanged = clientId !== (service.clientId ?? '') || serviceDate !== initialDate;
    const revalidateWasteTypes = nativeAdHoc && (wasteTypesTouched || (clientOrDateChanged && storedWasteTypes.length > 0));
    const wasteTypesReady = !!clientId && !!serviceDate;
    const wasteTypeIds = !revalidateWasteTypes
        ? wasteTypeSelection
        : wasteTypeOptions
          ? wasteTypeSelection.filter((id) => wasteTypeOptions.some((option) => option.id === id))
          : [];
    const wasteTypeSelectorOptions = revalidateWasteTypes
        ? (wasteTypeOptions ?? [])
        : [
              ...(wasteTypeOptions ?? []),
              ...storedWasteTypes.filter((type) => !wasteTypeOptions?.some((option) => option.id === type.id)),
          ];
    const noWasteTypesAvailable = nativeAdHoc && wasteTypesReady && !!wasteTypeOptions && wasteTypeOptions.length === 0;
    const wasteTypesMissing = revalidateWasteTypes && wasteTypeIds.length === 0;
    const wasteTypesDiffer =
        wasteTypeIds.length !== storedWasteTypes.length ||
        wasteTypeIds.some((id) => !storedWasteTypes.some((type) => type.id === id));

    function handleWasteTypesChange(ids: string[]) {
        setWasteTypesTouched(true);
        setWasteTypeSelection(ids);
    }

    const timeMismatch = (!!pickupTime && !durationMinutes) || (!pickupTime && !!durationMinutes);
    const durationNumber = Number(durationMinutes);
    const durationInvalid = !!durationMinutes && (!Number.isInteger(durationNumber) || durationNumber < 15 || durationNumber > 480);

    const body: UpdateScheduledService = {};
    if (!dateLocked && serviceDate && serviceDate !== initialDate) body.serviceDate = serviceDate;
    if (pickupTime && pickupTime !== (service.pickupTime ?? '')) body.pickupTime = pickupTime;
    if (durationMinutes && !durationInvalid && durationNumber !== service.durationMinutes) {
        body.durationMinutes = durationNumber;
    }
    const vehicleChanged = vehicleId !== service.vehicleId;
    if (vehicleChanged) body.vehicleId = vehicleId;
    if (vehicleChanged || driverId !== (service.driverId ?? '') || driverName !== (service.driverName ?? '')) {
        body.driverId = driverId || null;
        body.driverName = driverName.trim() || null;
    }
    if (!clientLocked && clientId !== (service.clientId ?? '')) body.clientId = clientId || null;
    if (!detailLocked && label.trim() !== (service.label ?? '')) body.label = label.trim() || null;
    if (!detailLocked && Number(estimatedLoad || 0) !== (service.estimatedLoad ?? 0)) {
        body.estimatedLoad = Number(estimatedLoad || 0);
    }
    if (notificationEmail.trim() !== (service.notificationEmail ?? '')) {
        body.notificationEmail = notificationEmail.trim() || null;
    }
    if (!sameCrew(crew, initialCrew)) body.crew = crew;
    if (revalidateWasteTypes && wasteTypeIds.length > 0 && (clientOrDateChanged || wasteTypesDiffer)) {
        body.wasteTypeIds = wasteTypeIds;
    }

    const hasChanges = Object.keys(body).length > 0;
    const isValid = !!serviceDate && !!vehicleId && !timeMismatch && !durationInvalid && !wasteTypesMissing;

    const save = useUpdateScheduledService(onDone);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (!isValid || !hasChanges) return;
        save.mutate({ serviceId: service.id, body, linkedToWasteRequest: requestLinked });
    }

    const timeErrorId = 'es-time-error';
    const durationErrorId = 'es-duration-error';

    return (
        <>
            <DialogHeader>
                <DialogTitle>Editar servicio</DialogTitle>
                <DialogDescription>
                    {service.serviceNumber ?? 'Servicio'} — los cambios aplican solo a este servicio.
                    {fixedRoute && ' La ruta fija no se modifica.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {save.error.message ?? 'No se pudo actualizar el servicio.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="es-vehicle">Vehículo</Label>
                    <Select value={vehicleId || undefined} onValueChange={handleVehicleChange}>
                        <SelectTrigger id="es-vehicle" className="w-full">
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
                    <Label htmlFor="es-client">Cliente</Label>
                    {clientLocked ? (
                        <>
                            <Input id="es-client" value={clientName || '—'} disabled aria-describedby="es-client-note" />
                            <p id="es-client-note" className="text-xs text-muted-foreground">
                                {fixedRoute
                                    ? 'El cliente viene de la parada de la ruta fija.'
                                    : 'El cliente viene de la solicitud de residuos.'}
                            </p>
                        </>
                    ) : clientId ? (
                        <div className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
                            <span>{clientName || 'Cliente seleccionado'}</span>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setClientId('');
                                    setClientName('');
                                }}
                            >
                                Cambiar
                            </Button>
                        </div>
                    ) : (
                        <>
                            <Input
                                id="es-client"
                                placeholder="Buscar cliente por nombre o documento…"
                                value={clientSearch}
                                onChange={(e) => setClientSearch(e.target.value)}
                            />
                            {clientSearch.length > 0 && (
                                <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                                    {clientsPending && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                                    {!clientsPending && clients.length === 0 && (
                                        <p className="p-3 text-sm text-muted-foreground">Sin resultados.</p>
                                    )}
                                    {clients.map((client) => (
                                        <button
                                            key={client.id}
                                            type="button"
                                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent"
                                            onClick={() => {
                                                setClientId(client.id);
                                                setClientName(client.name);
                                                setClientSearch('');
                                            }}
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
                {!fixedRoute && (
                    <div className="grid gap-2">
                        <Label htmlFor="es-waste-types">Tipo de residuo</Label>
                        <WasteTypeMultiSelect
                            id="es-waste-types"
                            options={requestLinked ? storedWasteTypes : wasteTypeSelectorOptions}
                            value={requestLinked ? storedWasteTypes.map((type) => type.id) : wasteTypeIds}
                            onChange={handleWasteTypesChange}
                            disabled={requestLinked || !wasteTypesReady || noWasteTypesAvailable}
                            loading={nativeAdHoc && wasteTypesReady && wasteTypesQuery.isPending && revalidateWasteTypes}
                            placeholder={requestLinked ? 'Sin tipos de residuo' : 'Selecciona uno o varios tipos'}
                            describedBy="es-waste-types-note"
                        />
                        <p
                            id="es-waste-types-note"
                            className={
                                noWasteTypesAvailable || wasteTypesMissing
                                    ? 'text-xs text-destructive'
                                    : 'text-xs text-muted-foreground'
                            }
                        >
                            {requestLinked
                                ? 'Los tipos de residuo vienen de la solicitud de residuos.'
                                : noWasteTypesAvailable
                                  ? NO_WASTE_TYPES_MESSAGE
                                  : wasteTypesQuery.isError
                                    ? 'No se pudieron cargar los tipos de residuo del cliente.'
                                    : wasteTypesMissing
                                      ? 'Selecciona al menos un tipo de residuo.'
                                      : !wasteTypesReady
                                        ? 'Elige primero el cliente y la fecha.'
                                        : 'Solo se listan los tipos de las tarifas vigentes del cliente.'}
                        </p>
                    </div>
                )}
                <div className="grid gap-2 sm:grid-cols-3">
                    <div className="grid gap-2">
                        <Label htmlFor="es-date">Fecha</Label>
                        <DatePicker
                            id="es-date"
                            value={serviceDate}
                            disabled={dateLocked}
                            onChange={(value) => setServiceDate(value ?? '')}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="es-time">Hora</Label>
                        <TimePicker
                            id="es-time"
                            value={pickupTime}
                            onChange={setPickupTime}
                            placeholder="Sin hora"
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="es-duration">Duración (min)</Label>
                        <Input
                            id="es-duration"
                            type="number"
                            min={15}
                            max={480}
                            step={15}
                            value={durationMinutes}
                            onChange={(e) => setDurationMinutes(e.target.value)}
                            aria-invalid={timeMismatch || durationInvalid}
                            aria-describedby={durationInvalid ? durationErrorId : timeMismatch ? timeErrorId : undefined}
                        />
                    </div>
                </div>
                {dateLocked && (
                    <p className="-mt-2 text-xs text-muted-foreground">
                        La fecha de un servicio de ruta fija no se puede cambiar. Para moverlo de día, exclúyelo y
                        registra un servicio puntual.
                    </p>
                )}
                {timeMismatch && (
                    <p id={timeErrorId} className="-mt-2 text-xs text-destructive">
                        La hora y la duración deben definirse juntas.
                    </p>
                )}
                {durationInvalid && (
                    <p id={durationErrorId} className="-mt-2 text-xs text-destructive">
                        La duración debe ser un número entero entre 15 y 480 minutos.
                    </p>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="es-driver">Conductor</Label>
                    {activeDrivers.length > 0 ? (
                        <div className="flex gap-2">
                            <Select value={driverId || undefined} onValueChange={handleSelectDriver}>
                                <SelectTrigger id="es-driver" className="w-full">
                                    <SelectValue placeholder={driverName || 'Selecciona un conductor'} />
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
                            <Input id="es-driver" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
                            <CreateDriverButton onCreated={(driver) => handleSelectDriver(driver.id)} />
                        </div>
                    )}
                </div>

                <CrewEditor crew={crew} onChange={setCrew} />

                <div className="grid gap-2">
                    <Label htmlFor="es-label">Detalle</Label>
                    <Input
                        id="es-label"
                        value={label}
                        disabled={detailLocked}
                        onChange={(e) => setLabel(e.target.value)}
                    />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                    <div className="grid gap-2">
                        <Label htmlFor="es-load">Carga estimada</Label>
                        <Input
                            id="es-load"
                            type="number"
                            min={0}
                            value={estimatedLoad}
                            disabled={detailLocked}
                            onChange={(e) => setEstimatedLoad(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="es-notification-email">Correo de seguimiento</Label>
                        <Input
                            id="es-notification-email"
                            type="email"
                            value={notificationEmail}
                            onChange={(e) => setNotificationEmail(e.target.value)}
                        />
                    </div>
                </div>
                {detailLocked && (
                    <p className="-mt-2 text-xs text-muted-foreground">
                        El detalle y la carga estimada vienen de la solicitud de residuos.
                    </p>
                )}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isValid || !hasChanges}>
                        {save.isPending ? 'Guardando…' : 'Guardar cambios'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
