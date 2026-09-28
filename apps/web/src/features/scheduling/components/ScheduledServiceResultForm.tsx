import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    isScheduledServiceCompleted,
    type RecordScheduledServiceResult,
    type ScheduledService,
    type ScheduledServiceResult,
} from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '@/lib/api-client';
import { WASTE_REQUEST_CATALOG_CODES, useParametersForType } from '@/lib/waste-request-catalogs';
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

type DischargeRow = { wasteTypeId: string; quantity: string };

const EXECUTION_RESULT_OPTIONS: { value: ScheduledServiceResult['executionResult']; label: string }[] = [
    { value: 'EJECUTADO', label: 'Ejecutado' },
    { value: 'PARCIAL', label: 'Ejecutado parcialmente' },
    { value: 'NO_EJECUTADO', label: 'No ejecutado' },
];

export function ScheduledServiceResultForm({
    service,
    weekStartIso,
    onDone,
}: {
    service: ScheduledService;
    weekStartIso: string;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const existing = service.result;
    const [executionResult, setExecutionResult] = useState<ScheduledServiceResult['executionResult']>(
        existing?.executionResult ?? 'EJECUTADO',
    );
    const [servicesAttendedCount, setServicesAttendedCount] = useState(
        String(existing?.servicesAttendedCount ?? 0),
    );
    const [discharges, setDischarges] = useState<DischargeRow[]>(
        existing?.discharges.map((d) => ({ wasteTypeId: d.wasteTypeId, quantity: String(d.quantity) })) ?? [],
    );

    const wasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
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
                `/api/scheduled-services/${service.id}/result`,
                body,
            );
        },
        onSuccess: async () => {
            let statusNotice: string | null = null;
            if (!isNoExecuted && !isScheduledServiceCompleted(service.status)) {
                try {
                    await apiClient.patch(`/api/scheduled-services/${service.id}/status`, {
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
                queryKey: schedulingKeys.routeScheduleWeek(weekStartIso),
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
                            {discharges.length === 0 && (
                                <p className="text-sm text-muted-foreground">Sin descargas registradas.</p>
                            )}
                            {discharges.map((row, index) => (
                                <div key={index} className="flex items-center gap-2 min-w-0">
                                    <Select
                                        value={row.wasteTypeId || undefined}
                                        onValueChange={(value) => updateDischargeRow(index, { wasteTypeId: value })}
                                    >
                                        <SelectTrigger className="w-full min-w-0 flex-1">
                                            <SelectValue placeholder="Tipo de residuo" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {wasteTypes.data?.map((parameter) => (
                                                <SelectItem key={parameter.id} value={parameter.id}>
                                                    {parameter.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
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
