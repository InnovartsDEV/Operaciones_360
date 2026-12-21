import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    CLIENT_WITHOUT_WASTE_TYPES_MESSAGE,
    isScheduledServiceCompleted,
    type RecordScheduledServiceResult,
    type ScheduledService,
    type ScheduledServiceResult,
    type ScheduledServiceWeighingInfo,
} from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { WasteTypeSelect } from '@/features/tms/items/components/WasteTypeSelect';
import { formatWeighingTime, formatWeightKg } from '@/lib/weighing';
import { useTicketNumberFormatter } from '@/lib/ticket-number';
import { WasteTypeCombobox } from '@/features/tms/items/components/WasteTypeCombobox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { schedulingKeys } from '../api/query-keys';
import { useClientWasteTypes, useServiceWeighingInfo } from '../api/hooks';
import { usePermissions } from '@/lib/permissions';
import { useBusinessTerms } from '../../../../lib/business-terms';

type DischargeRow = { wasteTypeId: string; quantity: string };

const EXECUTION_RESULT_OPTIONS: { value: ScheduledServiceResult['executionResult']; label: string }[] = [
    { value: 'EJECUTADO', label: 'Ejecutado' },
    { value: 'PARCIAL', label: 'Ejecutado parcialmente' },
    { value: 'NO_EJECUTADO', label: 'No ejecutado' },
];

function initialAttendedCount(
    existing: ScheduledServiceResult | null | undefined,
    weighing: ScheduledServiceWeighingInfo | null,
): string {
    if (weighing && weighing.tripServicesCount === 1) return String(weighing.servedRequestsCount);
    if (existing) return String(existing.servicesAttendedCount);
    return weighing ? '1' : '0';
}

function initialDischarges(
    service: ScheduledService,
    weighing: ScheduledServiceWeighingInfo | null,
): DischargeRow[] {
    const existing = service.result;
    if (existing) {
        return existing.discharges.map((d) => ({ wasteTypeId: d.wasteTypeId, quantity: String(d.quantity) }));
    }
    if (weighing && weighing.wasteTypeIds.length > 0) {
        return weighing.wasteTypeIds.map((wasteTypeId) => ({ wasteTypeId, quantity: '' }));
    }
    return service.wasteTypes.map((type) => ({ wasteTypeId: type.id, quantity: '' }));
}

function WeighingSummary({ weighing }: { weighing: ScheduledServiceWeighingInfo }) {
    const formatTicket = useTicketNumberFormatter();
    const items = [
        { label: 'Tiquete', value: weighing.ticketNumber ? `#${formatTicket(weighing.ticketNumber)}` : '—' },
        { label: 'Placa', value: weighing.plate },
        { label: 'Peso neto', value: formatWeightKg(weighing.netWeight) },
        { label: 'Peso de entrada', value: formatWeightKg(weighing.entryWeight) },
        weighing.netWeightMethod === 'ENTRADA_TARA'
            ? { label: 'Tara del vehículo', value: formatWeightKg(weighing.tareWeight) }
            : { label: 'Peso de salida', value: formatWeightKg(weighing.exitWeight) },
        {
            label: weighing.netWeightMethod === 'ENTRADA_TARA' ? 'Fin del pesaje' : 'Salida de báscula',
            value: formatWeighingTime(weighing.exitAt),
        },
    ];
    return (
        <div className="grid gap-2 rounded-md border bg-muted/40 p-3">
            <p className="text-sm font-medium">Datos de la salida de báscula</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {items.map((item) => (
                    <div key={item.label} className="flex flex-col">
                        <dt className="text-muted-foreground">{item.label}</dt>
                        <dd className="font-medium">{item.value}</dd>
                    </div>
                ))}
            </dl>
            {weighing.tripServicesCount > 1 && (
                <p className="text-xs text-muted-foreground">
                    El peso corresponde a todo el viaje ({weighing.tripServicesCount} servicios).
                </p>
            )}
        </div>
    );
}

export function ScheduledServiceResultForm({
    service,
    onDone,
}: {
    service: ScheduledService;
    onDone: () => void;
}) {
    const { hasModule, isPending: permissionsPending } = usePermissions();
    const weighingEnabled = hasModule('WEIGHING');
    const weighingQuery = useServiceWeighingInfo(service.id, weighingEnabled);

    if (permissionsPending || (weighingEnabled && weighingQuery.isPending)) {
        return (
            <>
                <DialogHeader>
                    <DialogTitle>Registrar resultado del servicio</DialogTitle>
                    <DialogDescription>Consultando datos de la báscula…</DialogDescription>
                </DialogHeader>
            </>
        );
    }

    return (
        <ResultFormBody
            service={service}
            weighing={weighingEnabled ? (weighingQuery.data ?? null) : null}
            weighingEnabled={weighingEnabled}
            onDone={onDone}
        />
    );
}

function ResultFormBody({
    service,
    weighing,
    weighingEnabled,
    onDone,
}: {
    service: ScheduledService;
    weighing: ScheduledServiceWeighingInfo | null;
    weighingEnabled: boolean;
    onDone: () => void;
}) {
    const terms = useBusinessTerms();
    const queryClient = useQueryClient();
    const existing = service.result;
    const [executionResult, setExecutionResult] = useState<ScheduledServiceResult['executionResult']>(
        existing?.executionResult ?? 'EJECUTADO',
    );
    const [servicesAttendedCount, setServicesAttendedCount] = useState(
        initialAttendedCount(existing, weighing),
    );
    const [discharges, setDischarges] = useState<DischargeRow[]>(initialDischarges(service, weighing));

    const clientWasteTypes = useClientWasteTypes(service.clientId ?? '', service.serviceDate.slice(0, 10));

    const isNoExecuted = executionResult === 'NO_EJECUTADO';

    function addDischargeRow() {
        setDischarges((rows) => [...rows, { wasteTypeId: '', quantity: '' }]);
    }

    function removeDischargeRow(index: number) {
        setDischarges((rows) => rows.filter((_, i) => i !== index));
    }

    function updateDischargeRow(index: number, patch: Partial<DischargeRow>) {
        setDischarges((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    }

    const save = useMutation({
        mutationFn: () => {
            const body: RecordScheduledServiceResult = {
                executionResult,
                servicesAttendedCount: isNoExecuted ? 0 : Number(servicesAttendedCount) || 0,
                discharges: isNoExecuted
                    ? []
                    : discharges
                          .filter((row) => row.wasteTypeId && Number(row.quantity) > 0)
                          .map((row) => ({ wasteTypeId: row.wasteTypeId, quantity: Number(row.quantity) })),
            };
            return apiClient.patch<ScheduledServiceResult>(
                `/api/trip-stops/${service.id}/result`,
                body,
            );
        },
        onSuccess: async () => {
            let statusNotice: string | null = null;
            const pendingCompletion = weighingEnabled
                ? !isScheduledServiceCompleted(service.status)
                : service.status !== 'EJECUTADO';
            if (!isNoExecuted && pendingCompletion) {
                try {
                    await apiClient.patch(`/api/trip-stops/${service.id}/status`, {
                        status: 'EJECUTADO',
                    });
                } catch (error) {
                    statusNotice = (error as ApiError).message ?? 'No se pudo marcar el servicio como ejecutado.';
                }
            }
            if (statusNotice) {
                toast.warning('Resultado registrado, pero el servicio no se marcó como ejecutado.', {
                    description: statusNotice,
                });
            } else {
                toast.success('Resultado del servicio registrado.');
            }
            await queryClient.invalidateQueries({
                queryKey: schedulingKeys.routeSchedule(),
            });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Registrar resultado del servicio</DialogTitle>
                <DialogDescription>
                    Indica el cumplimiento de este servicio y, si aplica, las descargas realizadas.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo registrar el resultado.'}
                        </AlertDescription>
                    </Alert>
                )}
                {weighing && <WeighingSummary weighing={weighing} />}
                <div className="grid gap-2">
                    <Label htmlFor="ssr-result">Resultado</Label>
                    <Select
                        value={executionResult}
                        onValueChange={(value) =>
                            setExecutionResult(value as ScheduledServiceResult['executionResult'])
                        }
                    >
                        <SelectTrigger id="ssr-result" className="w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {EXECUTION_RESULT_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                {!isNoExecuted && (
                    <>
                        <div className="grid gap-2">
                            <Label htmlFor="ssr-count"># de servicios atendidos</Label>
                            <Input
                                id="ssr-count"
                                type="number"
                                min={0}
                                value={servicesAttendedCount}
                                onChange={(e) => setServicesAttendedCount(e.target.value)}
                            />
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>Descargas realizadas</Label>
                                <Button type="button" variant="outline" size="sm" onClick={addDischargeRow}>
                                    <Plus />
                                    Agregar descarga
                                </Button>
                            </div>
                            {service.clientId && clientWasteTypes.data?.length === 0 && (
                                <p className="text-sm text-destructive">{CLIENT_WITHOUT_WASTE_TYPES_MESSAGE}</p>
                            )}
                            {discharges.length === 0 && (
                                <p className="text-sm text-muted-foreground">Sin descargas registradas.</p>
                            )}
                            {discharges.map((row, index) => (
                                <div key={index} className="flex items-center gap-2 min-w-0">
                                    {service.clientId ? (
                                        <div className="min-w-0 flex-1">
                                            <WasteTypeCombobox
                                                options={clientWasteTypes.data ?? []}
                                                value={row.wasteTypeId}
                                                onChange={(value) => updateDischargeRow(index, { wasteTypeId: value })}
                                                loading={clientWasteTypes.isPending}
                                                wasteEnabled={terms.wasteEnabled}
                                            />
                                        </div>
                                    ) : (
                                        <WasteTypeSelect
                                            className="flex-1"
                                            value={row.wasteTypeId}
                                            onChange={(value) => updateDischargeRow(index, { wasteTypeId: value })}
                                            placeholder={`Tipo de ${terms.item}`}
                                            searchPlaceholder={`Buscar tipo de ${terms.item}…`}
                                            aria-label={`Tipo de ${terms.item}`}
                                        />
                                    )}
                                    <Input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        placeholder="Cantidad"
                                        className="w-32 shrink-0"
                                        value={row.quantity}
                                        onChange={(e) => updateDischargeRow(index, { quantity: e.target.value })}
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        className="shrink-0 text-destructive hover:text-destructive"
                                        onClick={() => removeDischargeRow(index)}
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </>
                )}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending}>
                        {save.isPending ? 'Guardando…' : 'Registrar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
