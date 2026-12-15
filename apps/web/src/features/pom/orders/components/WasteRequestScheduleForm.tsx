import { bogotaNow } from '@/lib/date-time';
import { useHasModule } from '../../../../lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { vehicleCapacityKg } from '@repo/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    WASTE_REQUEST_MAX_VEHICLES,
    scheduleWasteRequestSchema,
    type AddWasteRequestVehicle,
    type Driver,
    type ScheduleWasteRequest,
    type UpdateWasteRequestVehicle,
    type WasteRequest,
    type WasteRequestCarteraStatus,
    type WasteRequestService,
} from '@repo/shared';
import { AlertCircle, AlertTriangle, Plus, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { formatWeightKg } from '../../../../lib/weighing';
import {
    useActiveVehicles,
    useDrivers,
    useVehicleAssignments,
    assignmentToast,
    schedulingKeys,
} from '../../../tms/scheduling';
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Button } from '../../../../components/ui/button';
import { Label } from '../../../../components/ui/label';
import { Input } from '../../../../components/ui/input';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import {
    VehicleScheduleRow,
    emptyVehicleScheduleRow,
    isVehicleScheduleRowFilled,
    type VehicleScheduleRowValue,
} from './waste-request-schedule/VehicleScheduleRow';
import { OnlineButton } from '@/components/OnlineButton';

export type WasteRequestScheduleMode =
    | { kind: 'schedule' }
    | { kind: 'add' }
    | { kind: 'reschedule'; service: WasteRequestService };

const TITLES: Record<Exclude<WasteRequestScheduleMode['kind'], 'schedule'>, string> = {
    add: 'Agregar vehículo',
    reschedule: 'Reprogramar vehículo',
};

const SUCCESS_MESSAGES: Record<WasteRequestScheduleMode['kind'], string> = {
    schedule: 'Programación confirmada.',
    add: 'Vehículo agregado.',
    reschedule: 'Vehículo reprogramado.',
};

function todayISODate(): string {
    const now = bogotaNow();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function initialRows(wasteRequest: WasteRequest, mode: WasteRequestScheduleMode): VehicleScheduleRowValue[] {
    if (mode.kind === 'reschedule') {
        return [
            {
                key: mode.service.id,
                vehicleId: mode.service.vehicleId,
                driverId: mode.service.driverId ?? '',
                driverName: mode.service.driverName ?? '',
                pickupDate: mode.service.serviceDate.slice(0, 10),
                pickupTime: mode.service.pickupTime ?? '',
            },
        ];
    }
    const requestedDate = wasteRequest.pickupStartDate?.slice(0, 10) ?? '';
    const startDate = requestedDate && requestedDate >= todayISODate() ? requestedDate : '';
    const count = mode.kind === 'schedule' ? Math.min(Math.max(1, wasteRequest.tripsCount ?? 1), WASTE_REQUEST_MAX_VEHICLES) : 1;
    return Array.from({ length: count }, () => emptyVehicleScheduleRow(startDate));
}

function rowErrorFromApi(message: string): { index: number; message: string } | null {
    const match = message.match(/^Vehículo (\d+): (.*)$/s);
    return match ? { index: Number(match[1]) - 1, message: match[2] } : null;
}

export function WasteRequestScheduleForm({
    wasteRequest,
    mode = { kind: 'schedule' },
    onDone,
}: {
    wasteRequest: WasteRequest;
    mode?: WasteRequestScheduleMode;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const terms = useBusinessTerms();
    const queryClient = useQueryClient();
    const today = todayISODate();
    const [rows, setRows] = useState<VehicleScheduleRowValue[]>(() => initialRows(wasteRequest, mode));
    const [blockedRows, setBlockedRows] = useState<Record<string, boolean>>({});
    const [notificationEmail, setNotificationEmail] = useState('');
    const requestedDate = wasteRequest.pickupStartDate?.slice(0, 10) ?? '';
    const requestedDateIsPast = mode.kind === 'schedule' && !!requestedDate && requestedDate < today;
    const multiRow = mode.kind === 'schedule';

    const { data: activeVehicles } = useActiveVehicles();
    const { data: assignments } = useVehicleAssignments();
    const { data: drivers } = useDrivers();
    const driverById = new Map((drivers ?? []).map((driver) => [driver.id, driver]));
    const assignedDriversFor = (vehicleId: string) =>
        (assignments ?? [])
            .filter((assignment) => assignment.vehicleId === vehicleId && assignment.isActive)
            .map((assignment) => driverById.get(assignment.driverId))
            .filter((driver): driver is Driver => !!driver);

    const carteraQuery = useQuery({
        queryKey: ['waste-request-cartera-status', wasteRequest.id],
        queryFn: () =>
            apiClient.get<WasteRequestCarteraStatus>(`/api/orders/${wasteRequest.id}/cartera-status`),
        enabled: mode.kind !== 'reschedule',
    });
    const carteraHasOverdue = carteraQuery.data?.hasOverdue ?? false;

    useEffect(() => {
        if (carteraQuery.data?.hasOverdue) {
            toast.warning('Cliente con cartera pendiente en Siesa.');
        }
    }, [carteraQuery.data?.hasOverdue]);

    const vehicleInputs = rows.map((row) => ({
        vehicleId: row.vehicleId,
        driverId: row.driverId || undefined,
        driverName: row.driverName.trim(),
        pickupDate: row.pickupDate,
        pickupTime: row.pickupTime,
    }));
    const duplicateErrors = new Map<number, string>();
    const parsed = scheduleWasteRequestSchema.safeParse({ vehicles: vehicleInputs });
    if (!parsed.success) {
        for (const issue of parsed.error.issues) {
            if (issue.code === 'custom' && issue.path[0] === 'vehicles' && typeof issue.path[1] === 'number') {
                duplicateErrors.set(issue.path[1], issue.message);
            }
        }
    }
    const progress = wasteRequest.progress;
    const shortfallKg =
        mode.kind !== 'reschedule' && progress && progress.deliveredKg > 0 && progress.shortfallKg !== null
            ? progress.shortfallKg
            : null;
    const weighingEnabled = useHasModule('WEIGHING');
    const vehicleById = new Map((activeVehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));
    const chosenCapacityKg = rows.reduce(
        (sum, row) => {
            const vehicle = vehicleById.get(row.vehicleId);
            return sum + ((vehicle && vehicleCapacityKg(vehicle, weighingEnabled)) ?? 0);
        },
        0,
    );
    const capacityShort = shortfallKg !== null && shortfallKg > 0 && chosenCapacityKg < shortfallKg;
    const allFilled = rows.every(isVehicleScheduleRowFilled);
    const anyBlocked = rows.some((row) => blockedRows[row.key]);
    const canSubmit = allFilled && !anyBlocked && duplicateErrors.size === 0;

    const save = useMutation({
        mutationFn: () => {
            const email = notificationEmail.trim() || undefined;
            if (mode.kind === 'reschedule') {
                const body: UpdateWasteRequestVehicle = vehicleInputs[0];
                return apiClient.patchWithMeta<WasteRequest>(
                    `/api/orders/${wasteRequest.id}/vehicles/${mode.service.id}`,
                    body,
                );
            }
            if (mode.kind === 'add') {
                const body: AddWasteRequestVehicle = { ...vehicleInputs[0], notificationEmail: email };
                return apiClient.postWithMeta<WasteRequest>(`/api/orders/${wasteRequest.id}/vehicles`, body);
            }
            const body: ScheduleWasteRequest = { vehicles: vehicleInputs, notificationEmail: email };
            return apiClient.patchWithMeta<WasteRequest>(
                `/api/orders/${wasteRequest.id}/confirm-scheduling`,
                body,
            );
        },
        onSuccess: async ({ meta }) => {
            assignmentToast(SUCCESS_MESSAGES[mode.kind], meta?.notification);
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({ queryKey: ['waste-request', wasteRequest.id] });
            await queryClient.invalidateQueries({ queryKey: schedulingKeys.routeSchedule() });
            onDone();
        },
    });

    const apiMessage = save.error ? ((save.error as ApiError).message ?? 'No se pudo guardar la programación.') : null;
    const apiRowError = apiMessage ? rowErrorFromApi(apiMessage) : null;

    const updateRow = (key: string, patch: Partial<VehicleScheduleRowValue>) =>
        setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    const removeRow = (key: string) => {
        setRows((current) => current.filter((row) => row.key !== key));
        setBlockedRows((current) =>
            Object.fromEntries(Object.entries(current).filter(([rowKey]) => rowKey !== key)),
        );
    };
    const addRow = () =>
        setRows((current) => [...current, emptyVehicleScheduleRow(current[current.length - 1]?.pickupDate ?? '')]);
    const setBlocked = useCallback(
        (key: string, blocked: boolean) =>
            setBlockedRows((current) => (current[key] === blocked ? current : { ...current, [key]: blocked })),
        [],
    );

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!canSubmit) return;
        save.mutate();
    }

    return (
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                <DialogTitle>
                    {mode.kind === 'schedule' ? `Programar ${terms.pickup}` : TITLES[mode.kind]}
                </DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio}
                    {multiRow &&
                        shortfallKg === null &&
                        ` · Cada vehículo tiene su conductor, fecha y hora. Sugerimos ${Math.max(1, wasteRequest.tripsCount ?? 1)} según la cotización.`}
                    {mode.kind === 'reschedule' &&
                        mode.service.requestSequence !== null &&
                        ` · Vehículo ${mode.service.requestSequence}`}
                </DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
                {wasteRequest.dropoffAddress && (
                    <dl className="grid gap-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
                        <dt className="text-muted-foreground">Recoger en</dt>
                        <dd className="font-medium">
                            {[wasteRequest.pickupAddress, wasteRequest.pickupCity].filter(Boolean).join(', ') || '—'}
                        </dd>
                        <dt className="text-muted-foreground">Entregar en</dt>
                        <dd className="font-medium">
                            {[wasteRequest.dropoffAddress, wasteRequest.dropoffCity].filter(Boolean).join(', ')}
                        </dd>
                    </dl>
                )}
                {carteraHasOverdue && (
                    <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                        <AlertTriangle />
                        <AlertDescription className="text-amber-900 dark:text-amber-200">
                            Cliente con cartera pendiente en Siesa. Puedes programar el servicio, pero revisa la
                            situación antes de confirmar.
                        </AlertDescription>
                    </Alert>
                )}
                {requestedDateIsPast && (
                    <Alert>
                        <AlertTriangle />
                        <AlertDescription>
                            El cliente pidió la {terms.pickup} para el{' '}
                            {new Date(`${requestedDate}T00:00:00`).toLocaleDateString('es-CO')}, una fecha que ya pasó.
                            Acuerda una nueva antes de confirmar.
                        </AlertDescription>
                    </Alert>
                )}
                {shortfallKg !== null && (
                    <Alert
                        className={
                            capacityShort
                                ? 'border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                                : undefined
                        }
                    >
                        <Scale />
                        <AlertDescription className={capacityShort ? 'text-amber-900 dark:text-amber-200' : undefined}>
                            Faltan {formatWeightKg(shortfallKg)} por llevar. Capacidad de los vehículos elegidos:{' '}
                            {formatWeightKg(chosenCapacityKg)}.
                            {capacityShort && ' No alcanza a cubrir el faltante; puedes agregar otro vehículo.'}
                        </AlertDescription>
                    </Alert>
                )}
                {apiMessage && !apiRowError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>{apiMessage}</AlertDescription>
                    </Alert>
                )}

                <div className="flex flex-col gap-3">
                    {rows.map((row, index) => (
                        <VehicleScheduleRow
                            key={row.key}
                            wasteRequestId={wasteRequest.id}
                            index={multiRow ? index : (mode.kind === 'reschedule' ? (mode.service.requestSequence ?? 1) - 1 : wasteRequest.services.length)}
                            row={row}
                            vehicles={activeVehicles ?? []}
                            assignedDriversFor={assignedDriversFor}
                            minDate={today}
                            excludeServiceId={mode.kind === 'reschedule' ? mode.service.id : undefined}
                            sharedLoad={multiRow && rows.length > 1}
                            error={
                                duplicateErrors.get(index) ??
                                (apiRowError && apiRowError.index === index ? apiRowError.message : null)
                            }
                            onChange={(patch) => updateRow(row.key, patch)}
                            onRemove={multiRow && rows.length > 1 ? () => removeRow(row.key) : undefined}
                            onBlockedChange={(blocked) => setBlocked(row.key, blocked)}
                        />
                    ))}
                </div>

                {multiRow && (
                    <Button
                        type="button"
                        variant="outline"
                        className="self-start"
                        onClick={addRow}
                        disabled={rows.length >= WASTE_REQUEST_MAX_VEHICLES}
                    >
                        <Plus className="size-4" />
                        Agregar vehículo
                    </Button>
                )}

                {mode.kind !== 'reschedule' && (
                    <div className="grid gap-2">
                        <Label htmlFor="wr-schedule-notification-email">Correo de seguimiento (opcional)</Label>
                        <Input
                            id="wr-schedule-notification-email"
                            type="email"
                            value={notificationEmail}
                            onChange={(event) => setNotificationEmail(event.target.value)}
                            placeholder="Recibe un aviso un día antes del servicio"
                        />
                    </div>
                )}
            </div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-xl">
                <Button type="button" variant="ghost" onClick={onDone}>
                    Cancelar
                </Button>
                <OnlineButton type="submit" disabled={save.isPending || !canSubmit || !isOnline}>
                    {save.isPending
                        ? 'Guardando…'
                        : multiRow
                          ? `Confirmar ${rows.length} ${rows.length === 1 ? 'vehículo' : 'vehículos'}`
                          : 'Guardar'}
                </OnlineButton>
            </DialogFooter>
        </form>
    );
}
