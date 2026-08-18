import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ScheduleWasteRequest, Vehicle, WasteRequest } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { wasteRequestsQueryKey } from './WasteRequestForm';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../ui/select';

export function WasteRequestScheduleForm({
    wasteRequest,
    onDone,
}: {
    wasteRequest: WasteRequest;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [vehicleId, setVehicleId] = useState('');
    const [driverName, setDriverName] = useState('');
    const [pickupDate, setPickupDate] = useState('');

    const vehiclesQuery = useQuery({
        queryKey: ['vehicles', 'active'],
        queryFn: () => apiClient.get<Vehicle[]>('/api/vehicles'),
    });
    const activeVehicles = vehiclesQuery.data?.filter((v) => v.isActive);

    const isValid = !!vehicleId && !!driverName.trim() && !!pickupDate;

    const save = useMutation({
        mutationFn: () => {
            const body: ScheduleWasteRequest = {
                vehicleId,
                driverName: driverName.trim(),
                pickupDate,
            };
            return apiClient.patch<WasteRequest>(
                `/api/waste-requests/${wasteRequest.id}/confirm-scheduling`,
                body,
            );
        },
        onSuccess: async () => {
            toast.success('Programación confirmada.');
            await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
            await queryClient.invalidateQueries({
                queryKey: ['waste-request', wasteRequest.id],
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
                <DialogTitle>Programar recolección</DialogTitle>
                <DialogDescription>
                    Folio {wasteRequest.folio} — registra el vehículo, el conductor y la fecha de
                    recolección.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {save.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(save.error as ApiError).message ?? 'No se pudo confirmar la programación.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-vehicle">Vehículo</Label>
                    <Select value={vehicleId || undefined} onValueChange={setVehicleId}>
                        <SelectTrigger id="wr-schedule-vehicle" className="w-full">
                            <SelectValue placeholder="Selecciona un vehículo" />
                        </SelectTrigger>
                        <SelectContent>
                            {activeVehicles?.map((v) => (
                                <SelectItem key={v.id} value={v.id}>
                                    {v.plate}
                                    {v.name ? ` — ${v.name}` : ''}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-driver">Conductor</Label>
                    <Input
                        id="wr-schedule-driver"
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        required
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="wr-schedule-date">Fecha de recolección</Label>
                    <Input
                        id="wr-schedule-date"
                        type="date"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        required
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={save.isPending || !isValid}>
                        {save.isPending ? 'Guardando…' : 'Confirmar'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
