import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  ClientFleet,
  WasteRequest,
  WasteRequestService,
} from "@repo/shared";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "../../../../lib/api-client";
import { useBusinessTerms } from "../../../../lib/business-terms";
import { todayInBogota } from "../../../../lib/date-only";
import { useQuery } from "@tanstack/react-query";
import { wasteRequestsQueryKey } from '../../../../lib/order-query-keys';
import { Alert, AlertDescription } from "../../../../components/ui/alert";
import { Button } from "../../../../components/ui/button";
import { DatePicker } from "../../../../components/ui/date-picker";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../../components/ui/dialog";
import { Label } from "../../../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../../components/ui/select";
import { TimePicker } from "../../../../components/ui/time-picker";
import { useOnlineStatus } from "../../../../hooks/use-online-status";
import { OnlineButton } from '@/components/OnlineButton';

export function WasteRequestDeliveryRescheduleForm({
  wasteRequest,
  service,
  onDone,
}: {
  wasteRequest: WasteRequest;
  service: WasteRequestService;
  onDone: () => void;
}) {
  const isOnline = useOnlineStatus();
  const terms = useBusinessTerms();
  const queryClient = useQueryClient();
  const fleet = useQuery({
    queryKey: ["client-fleet-active", wasteRequest.clientId],
    queryFn: () =>
      apiClient.get<ClientFleet>(`/api/clients/${wasteRequest.clientId}/fleet`),
  });
  const vehicles = (fleet.data?.vehicles ?? []).filter(
    (vehicle) => vehicle.isActive,
  );
  const drivers = (fleet.data?.drivers ?? []).filter(
    (driver) => driver.isActive,
  );

  const [date, setDate] = useState<string | null>(
    service.serviceDate.slice(0, 10),
  );
  const [time, setTime] = useState<string | null>(service.pickupTime);
  const [vehicleId, setVehicleId] = useState(service.vehicleId);
  const [driverId, setDriverId] = useState(service.driverId ?? "");

  const complete = !!date && !!time && !!vehicleId && !!driverId;

  const save = useMutation({
    mutationFn: () =>
      apiClient.patch<WasteRequest>(
        `/api/orders/${wasteRequest.id}/delivery`,
        {
          scheduledServiceId: service.id,
          date,
          time,
          vehicleId,
          driverId,
        },
      ),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
      await queryClient.invalidateQueries({
        queryKey: ["waste-request", wasteRequest.id],
      });
      toast.success(
        `Vehículo ${service.requestSequence ?? ""} de la solicitud ${result.folio} reprogramado.`,
      );
      onDone();
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!complete) return;
    save.mutate();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Reprogramar vehículo {service.requestSequence ?? ""} de la entrega
        </DialogTitle>
        <DialogDescription>
          Cambia la fecha, hora, vehículo o conductor de este vehículo de la{' '}
          {terms.wasteEnabled ? 'entrega en planta' : 'entrega'} de la solicitud {wasteRequest.folio}. Solo se
          pueden usar vehículos y conductores de la flota del cliente.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {save.error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {(save.error as ApiError).message ??
                "No se pudo reprogramar la entrega."}
            </AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="delivery-date">Fecha</Label>
            <DatePicker
              id="delivery-date"
              value={date}
              onChange={setDate}
              minDate={todayInBogota()}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="delivery-time">Hora</Label>
            <TimePicker id="delivery-time" value={time} onChange={setTime} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="delivery-vehicle">Vehículo</Label>
            <Select value={vehicleId || undefined} onValueChange={setVehicleId}>
              <SelectTrigger id="delivery-vehicle" className="w-full">
                <SelectValue placeholder="Selecciona" />
              </SelectTrigger>
              <SelectContent>
                {vehicles.map((vehicle) => (
                  <SelectItem key={vehicle.id} value={vehicle.id}>
                    {vehicle.plate}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="delivery-driver">Conductor</Label>
            <Select value={driverId || undefined} onValueChange={setDriverId}>
              <SelectTrigger id="delivery-driver" className="w-full">
                <SelectValue placeholder="Selecciona" />
              </SelectTrigger>
              <SelectContent>
                {drivers.map((driver) => (
                  <SelectItem key={driver.id} value={driver.id}>
                    {driver.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={onDone}
            disabled={save.isPending}
          >
            Cancelar
          </Button>
          <OnlineButton
            type="submit"
            disabled={!complete || save.isPending || !isOnline}
          >
            {save.isPending ? "Guardando…" : "Reprogramar"}
          </OnlineButton>
        </DialogFooter>
      </form>
    </>
  );
}
