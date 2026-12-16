import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE,
  DELIVERY_WINDOW_END_DATE_MESSAGE,
  DELIVERY_WINDOW_END_TIME_MESSAGE,
  WEEKDAY_CODES,
  type ApproveDeliveryProposal,
  type ApproveDeliveryProposalTrip,
  type ClientFleet,
  type DeliveryProposalDetail,
  type DeliveryProposalTrip,
  type WeekdayCode,
} from "@repo/shared";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient, ApiError } from "../../lib/api-client";
import { formatDateOnly, todayInBogota } from "../../lib/date-only";
import {
  deliveryProposalDetailQueryKey,
  deliveryProposalsQueryKey,
  formatProposedAt,
} from "../../lib/delivery-proposal-review";
import { usePermissions } from "../../lib/permissions";
import { useBusinessTerms } from "../../lib/business-terms";
import { useOnlineStatus } from "../../hooks/use-online-status";
import { wasteRequestsQueryKey } from '../../lib/order-query-keys';
import {
  DeliveryProposalKindLabel,
  DeliveryProposalStatusBadge,
} from "../delivery-proposal-badges";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Skeleton } from "../ui/skeleton";
import { Textarea } from "../ui/textarea";
import { TimePicker } from "../ui/time-picker";

type CompareRow = { label: string; values: string[]; span?: boolean };

type TripAdjustment = {
  date: string | null;
  time: string | null;
  windowEndDate: string | null;
  windowEndTime: string | null;
  vehicleId: string;
  driverId: string;
};

function usesDeliveryWindow(proposal: DeliveryProposalDetail) {
  return (
    proposal.kind === "ENTREGA_SOLICITUD" &&
    !proposal.replacesScheduledServiceId
  );
}

function scheduleLabel(
  from: string | null | undefined,
  to: string | null | undefined,
) {
  return from && to ? `${from} – ${to}` : (from ?? "—");
}

function windowRangeError(value: TripAdjustment): string | null {
  if (value.date && value.windowEndDate && value.windowEndDate < value.date) {
    return DELIVERY_WINDOW_END_DATE_MESSAGE;
  }
  if (value.time && value.windowEndTime && value.windowEndTime <= value.time) {
    return DELIVERY_WINDOW_END_TIME_MESSAGE;
  }
  return null;
}

function sameDays(a: readonly WeekdayCode[], b: readonly WeekdayCode[]) {
  return a.length === b.length && a.every((day) => b.includes(day));
}

function dateLabel(value: string | null | undefined) {
  return value ? formatDateOnly(value) : "—";
}

function periodLabel(
  from: string | null | undefined,
  to: string | null | undefined,
) {
  return from && to ? `${formatDateOnly(from)} – ${formatDateOnly(to)}` : "—";
}

function buildCompareColumns(
  proposal: DeliveryProposalDetail,
  trip: DeliveryProposalTrip,
) {
  const recurring = proposal.kind === "ENTREGA_RECURRENTE";
  const window = usesDeliveryWindow(proposal);
  const showApproved =
    proposal.status === "APROBADA" && proposal.reviewAdjusted;
  const titles: string[] = [];
  const columns: Record<string, string>[] = [];

  if (proposal.isReplacement && proposal.current) {
    titles.push("Actual");
    columns.push({
      fecha: dateLabel(proposal.current.date),
      hasta: dateLabel(proposal.current.endDate),
      horario: scheduleLabel(proposal.current.time, proposal.current.endTime),
      hora: proposal.current.time ?? "—",
      vehiculo: proposal.current.vehiclePlate ?? "—",
      conductor: proposal.current.driverName ?? "—",
      dias:
        proposal.current.weekdays.length > 0
          ? proposal.current.weekdays.join(", ")
          : "—",
      vigencia: periodLabel(
        proposal.current.startDate,
        proposal.current.endDate,
      ),
    });
  }

  titles.push("Propuesto");
  columns.push({
    fecha: dateLabel(trip?.proposedDate),
    hasta: dateLabel(trip?.proposedWindowEndDate),
    horario: scheduleLabel(trip?.proposedTime, trip?.proposedWindowEndTime),
    hora: trip?.proposedTime ?? "—",
    vehiculo: trip?.proposedVehiclePlate || "—",
    conductor: trip?.proposedDriverName ?? "—",
    dias:
      proposal.recurringWeekdays.length > 0
        ? proposal.recurringWeekdays.join(", ")
        : "—",
    vigencia: periodLabel(proposal.recurringFrom, proposal.recurringTo),
  });

  if (showApproved) {
    titles.push("Aprobado");
    columns.push({
      fecha: dateLabel(trip?.date),
      hasta: dateLabel(trip?.windowEndDate),
      horario: scheduleLabel(trip?.time, trip?.windowEndTime),
      hora: trip?.time ?? "—",
      vehiculo: trip?.vehiclePlate || "—",
      conductor: trip?.driverName ?? "—",
      dias:
        proposal.recurringWeekdays.length > 0
          ? proposal.recurringWeekdays.join(", ")
          : "—",
      vigencia: periodLabel(proposal.recurringFrom, proposal.recurringTo),
    });
  }

  const rows: CompareRow[] = [];
  if (window) {
    rows.push({ label: "Desde", values: columns.map((c) => c.fecha) });
    rows.push({ label: "Hasta", values: columns.map((c) => c.hasta) });
    rows.push({ label: "Horario", values: columns.map((c) => c.horario) });
  } else {
    if (!recurring) {
      rows.push({ label: "Fecha", values: columns.map((c) => c.fecha) });
    }
    rows.push({ label: "Hora", values: columns.map((c) => c.hora) });
  }
  rows.push({ label: "Vehículo", values: columns.map((c) => c.vehiculo) });
  rows.push({ label: "Conductor", values: columns.map((c) => c.conductor) });
  if (recurring) {
    const sharedColumn = proposal.isReplacement
      ? null
      : columns[columns.length - 1];
    if (sharedColumn) {
      rows.push({ label: "Días", values: [sharedColumn.dias], span: true });
      rows.push({
        label: "Vigencia",
        values: [sharedColumn.vigencia],
        span: true,
      });
    } else {
      rows.push({ label: "Días", values: columns.map((c) => c.dias) });
      rows.push({ label: "Vigencia", values: columns.map((c) => c.vigencia) });
    }
  }
  return { titles, rows };
}

function CompareTable({
  proposal,
  trip,
}: {
  proposal: DeliveryProposalDetail;
  trip: DeliveryProposalTrip;
}) {
  const { titles, rows } = buildCompareColumns(proposal, trip);
  const gridStyle = {
    gridTemplateColumns: `8rem repeat(${titles.length}, minmax(0, 1fr))`,
  };
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3 text-sm">
      <div className="grid gap-3" style={gridStyle}>
        <span />
        {titles.map((title) => (
          <span key={title} className="font-semibold text-foreground">
            {title}
          </span>
        ))}
      </div>
      {rows.map((row) => (
        <div key={row.label} className="grid gap-3" style={gridStyle}>
          <span className="text-muted-foreground">{row.label}</span>
          {row.span ? (
            <span
              className="font-medium text-foreground"
              style={{ gridColumn: `span ${titles.length}` }}
            >
              {row.values[0]}
            </span>
          ) : (
            row.values.map((value, index) => (
              <span key={titles[index]} className="font-medium text-foreground">
                {value}
              </span>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  );
}

export function DeliveryProposalReviewForm({
  proposalId,
  onDone,
}: {
  proposalId: string;
  onDone: () => void;
}) {
  const { data, isPending, error } = useQuery({
    queryKey: deliveryProposalDetailQueryKey(proposalId),
    queryFn: () =>
      apiClient.get<DeliveryProposalDetail>(
        `/api/delivery-proposals/${proposalId}`,
      ),
  });

  if (isPending || !data) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Revisar programación</DialogTitle>
          <DialogDescription>
            Cargando la programación del cliente.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {(error as ApiError).message ??
                "No se pudo cargar la programación."}
            </AlertDescription>
          </Alert>
        ) : (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cerrar
          </Button>
        </DialogFooter>
      </>
    );
  }

  return <ReviewBody proposal={data} onDone={onDone} />;
}

function ReviewBody({
  proposal,
  onDone,
}: {
  proposal: DeliveryProposalDetail;
  onDone: () => void;
}) {
  const isOnline = useOnlineStatus();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const terms = useBusinessTerms();
  const recurring = proposal.kind === "ENTREGA_RECURRENTE";
  const window = usesDeliveryWindow(proposal);
  const editable =
    proposal.status === "PENDIENTE" && can("deliveryProposal", "approve");

  const fleet = useQuery({
    queryKey: ["client-fleet-active", proposal.clientId],
    queryFn: () =>
      apiClient.get<ClientFleet>(`/api/clients/${proposal.clientId}/fleet`),
    enabled: editable,
  });

  const initialTrips: Record<string, TripAdjustment> = Object.fromEntries(
    proposal.trips.map((trip) => [
      trip.id,
      {
        date: trip.date ? trip.date.slice(0, 10) : null,
        time: trip.time ?? null,
        windowEndDate: trip.windowEndDate
          ? trip.windowEndDate.slice(0, 10)
          : null,
        windowEndTime: trip.windowEndTime ?? null,
        vehicleId: trip.vehicleId ?? "",
        driverId: trip.driverId ?? "",
      },
    ]),
  );
  const initial = {
    weekdays: proposal.recurringWeekdays,
    startDate: proposal.recurringFrom
      ? proposal.recurringFrom.slice(0, 10)
      : "",
    endDate: proposal.recurringTo ? proposal.recurringTo.slice(0, 10) : "",
  };

  const [tripValues, setTripValues] =
    useState<Record<string, TripAdjustment>>(initialTrips);
  const [weekdays, setWeekdays] = useState<WeekdayCode[]>(initial.weekdays);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);

  const activeVehicles = (fleet.data?.vehicles ?? [])
    .filter((vehicle) => vehicle.isActive)
    .map((vehicle) => ({ id: vehicle.id, label: vehicle.plate }));
  const activeDrivers = (fleet.data?.drivers ?? [])
    .filter((driver) => driver.isActive)
    .map((driver) => ({ id: driver.id, label: driver.name }));
  const vehicleOptionsFor = (trip: DeliveryProposalTrip) =>
    trip.vehicleId &&
    !activeVehicles.some((option) => option.id === trip.vehicleId)
      ? [...activeVehicles, { id: trip.vehicleId, label: trip.vehiclePlate }]
      : activeVehicles;
  const driverOptionsFor = (trip: DeliveryProposalTrip) =>
    trip.driverId &&
    !activeDrivers.some((option) => option.id === trip.driverId)
      ? [
          ...activeDrivers,
          { id: trip.driverId, label: trip.driverName ?? "—" },
        ]
      : activeDrivers;

  const updateTrip = (tripId: string, patch: Partial<TripAdjustment>) =>
    setTripValues((current) => ({
      ...current,
      [tripId]: { ...current[tripId], ...patch },
    }));

  function toggleWeekday(day: WeekdayCode) {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((item) => item !== day)
        : [...current, day],
    );
  }

  const complete =
    proposal.trips.every((trip) => {
      const value = tripValues[trip.id];
      return (
        !!value?.time &&
        !!value.vehicleId &&
        !!value.driverId &&
        (recurring || !!value.date) &&
        (!window ||
          (!!value.windowEndDate &&
            !!value.windowEndTime &&
            !windowRangeError(value)))
      );
    }) &&
    (!recurring ||
      (weekdays.length > 0 && !!startDate && !!endDate && endDate >= startDate));

  const trimmedReason = reason.trim();
  const reasonError =
    rejecting && reasonTouched && !trimmedReason
      ? "Escribe el motivo del rechazo."
      : null;

  function buildApproveBody(): ApproveDeliveryProposal {
    const body: ApproveDeliveryProposal = {};
    const trips: ApproveDeliveryProposalTrip[] = [];
    for (const trip of proposal.trips) {
      const value = tripValues[trip.id];
      const before = initialTrips[trip.id];
      const adjustment: ApproveDeliveryProposalTrip = {
        position: trip.position,
      };
      if (value.vehicleId !== before.vehicleId)
        adjustment.vehicleId = value.vehicleId;
      if (value.driverId !== before.driverId)
        adjustment.driverId = value.driverId;
      if (value.time && value.time !== before.time)
        adjustment.time = value.time;
      if (!recurring && value.date && value.date !== before.date)
        adjustment.date = value.date;
      if (
        window &&
        value.windowEndDate &&
        value.windowEndDate !== before.windowEndDate
      )
        adjustment.windowEndDate = value.windowEndDate;
      if (
        window &&
        value.windowEndTime &&
        value.windowEndTime !== before.windowEndTime
      )
        adjustment.windowEndTime = value.windowEndTime;
      if (Object.keys(adjustment).length > 1) trips.push(adjustment);
    }
    if (trips.length > 0) body.trips = trips;
    if (recurring) {
      if (!sameDays(weekdays, initial.weekdays)) body.weekdays = weekdays;
      if (startDate !== initial.startDate) body.startDate = startDate;
      if (endDate !== initial.endDate) body.endDate = endDate;
    }
    return body;
  }

  async function afterDecision(message: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: deliveryProposalsQueryKey }),
      queryClient.invalidateQueries({
        queryKey: deliveryProposalDetailQueryKey(proposal.id),
      }),
      queryClient.invalidateQueries({
        queryKey: ["waste-request", proposal.wasteRequestId],
      }),
      queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey }),
    ]);
    toast.success(message);
    onDone();
  }

  const approve = useMutation({
    mutationFn: () =>
      apiClient.post<DeliveryProposalDetail>(
        `/api/delivery-proposals/${proposal.id}/approve`,
        buildApproveBody(),
      ),
    onSuccess: (result) =>
      afterDecision(
        result.reviewAdjusted
          ? `Programación ${result.folio} aprobada con cambios.`
          : `Programación ${result.folio} aprobada.`,
      ),
  });

  const reject = useMutation({
    mutationFn: () =>
      apiClient.post<DeliveryProposalDetail>(
        `/api/delivery-proposals/${proposal.id}/reject`,
        {
          reason: trimmedReason,
        },
      ),
    onSuccess: (result) =>
      afterDecision(`Programación ${result.folio} rechazada.`),
  });

  const busy = approve.isPending || reject.isPending;
  const mutationError = (approve.error ?? reject.error) as ApiError | null;
  const awaitingSiesa =
    proposal.status === "PENDIENTE" && proposal.awaitingSiesa;

  function handleReject() {
    if (!rejecting) {
      setRejecting(true);
      return;
    }
    setReasonTouched(true);
    if (!trimmedReason) return;
    approve.reset();
    reject.mutate();
  }

  function handleApprove() {
    if (!complete || awaitingSiesa) return;
    reject.reset();
    approve.mutate();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {proposal.status === "PENDIENTE"
            ? "Revisar programación"
            : "Programación"}{" "}
          {proposal.folio}
        </DialogTitle>
        <DialogDescription>
          Solicitud {proposal.wasteRequestFolio} de {proposal.clientName}.
        </DialogDescription>
      </DialogHeader>

      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
        {mutationError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {mutationError.message ?? "No se pudo procesar la programación."}
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-muted-foreground">Tipo</span>
            <DeliveryProposalKindLabel proposal={proposal} />
          </div>
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-muted-foreground">Estado</span>
            <DeliveryProposalStatusBadge proposal={proposal} />
          </div>
          <InfoRow
            label="Enviada el"
            value={formatProposedAt(proposal.proposedAt)}
          />
          {proposal.reviewedAt && (
            <InfoRow
              label="Revisada"
              value={`${formatProposedAt(proposal.reviewedAt)}${proposal.reviewedByName ? ` por ${proposal.reviewedByName}` : ""}`}
            />
          )}
          {proposal.cancelledAt && (
            <InfoRow
              label="Cancelada el"
              value={formatProposedAt(proposal.cancelledAt)}
            />
          )}
        </div>

        {awaitingSiesa && (
          <Alert className="border-border bg-muted/50">
            <AlertCircle />
            <AlertDescription>
              {DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE}
            </AlertDescription>
          </Alert>
        )}
        {proposal.rejectionReason && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              Motivo del rechazo: {proposal.rejectionReason}
            </AlertDescription>
          </Alert>
        )}
        {proposal.cancelReason && (
          <Alert className="border-border bg-muted/50">
            <AlertCircle />
            <AlertDescription>
              Motivo de la cancelación: {proposal.cancelReason}
            </AlertDescription>
          </Alert>
        )}

        {proposal.trips.map((trip, index) => {
          const value = tripValues[trip.id];
          const multiple = proposal.trips.length > 1;
          return (
            <section
              key={trip.id}
              className="flex flex-col gap-3 rounded-lg border border-border p-3"
            >
              {multiple && (
                <h3 className="text-sm font-semibold text-foreground">
                  Vehículo {index + 1}
                </h3>
              )}
              <CompareTable proposal={proposal} trip={trip} />
              <div className="flex flex-col gap-2">
                <h4 className="text-sm font-medium text-foreground">{terms.itemsTitle}</h4>
                {trip.wastes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Sin {terms.items} indicados.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {trip.wastes.map((waste) => (
                      <li
                        key={waste.wasteTypeId}
                        className="flex items-baseline justify-between gap-4"
                      >
                        <span className="text-foreground">
                          {waste.wasteTypeName}
                        </span>
                        <span className="text-muted-foreground">
                          {waste.quantity != null
                            ? `${waste.quantity} ${waste.measurementUnitName ?? ""}`.trim()
                            : "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {editable && value && (
                <div className="grid gap-4 border-t border-border pt-3 sm:grid-cols-2">
                  {!recurring && (
                    <div className="grid gap-2">
                      <Label htmlFor={`proposal-date-${trip.id}`}>
                        {window ? "Desde" : "Fecha"}
                      </Label>
                      <DatePicker
                        id={`proposal-date-${trip.id}`}
                        value={value.date}
                        onChange={(date) => updateTrip(trip.id, { date })}
                        minDate={window ? undefined : todayInBogota()}
                      />
                    </div>
                  )}
                  {window && (
                    <div className="grid gap-2">
                      <Label htmlFor={`proposal-end-date-${trip.id}`}>
                        Hasta
                      </Label>
                      <DatePicker
                        id={`proposal-end-date-${trip.id}`}
                        value={value.windowEndDate}
                        onChange={(windowEndDate) =>
                          updateTrip(trip.id, { windowEndDate })
                        }
                        minDate={
                          value.date && value.date > todayInBogota()
                            ? value.date
                            : todayInBogota()
                        }
                      />
                    </div>
                  )}
                  <div className="grid gap-2">
                    <Label htmlFor={`proposal-time-${trip.id}`}>
                      {window ? "Hora inicio" : "Hora"}
                    </Label>
                    <TimePicker
                      id={`proposal-time-${trip.id}`}
                      value={value.time}
                      onChange={(time) => updateTrip(trip.id, { time })}
                    />
                  </div>
                  {window && (
                    <div className="grid gap-2">
                      <Label htmlFor={`proposal-end-time-${trip.id}`}>
                        Hora fin
                      </Label>
                      <TimePicker
                        id={`proposal-end-time-${trip.id}`}
                        value={value.windowEndTime}
                        onChange={(windowEndTime) =>
                          updateTrip(trip.id, { windowEndTime })
                        }
                      />
                    </div>
                  )}
                  {window && windowRangeError(value) && (
                    <p className="text-xs text-destructive sm:col-span-2">
                      {windowRangeError(value)}
                    </p>
                  )}
                  <div className="grid gap-2">
                    <Label htmlFor={`proposal-vehicle-${trip.id}`}>Vehículo</Label>
                    <Select
                      value={value.vehicleId || undefined}
                      onValueChange={(vehicleId) =>
                        updateTrip(trip.id, { vehicleId })
                      }
                    >
                      <SelectTrigger
                        id={`proposal-vehicle-${trip.id}`}
                        className="w-full"
                      >
                        <SelectValue placeholder="Selecciona" />
                      </SelectTrigger>
                      <SelectContent>
                        {vehicleOptionsFor(trip).map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`proposal-driver-${trip.id}`}>Conductor</Label>
                    <Select
                      value={value.driverId || undefined}
                      onValueChange={(driverId) =>
                        updateTrip(trip.id, { driverId })
                      }
                    >
                      <SelectTrigger
                        id={`proposal-driver-${trip.id}`}
                        className="w-full"
                      >
                        <SelectValue placeholder="Selecciona" />
                      </SelectTrigger>
                      <SelectContent>
                        {driverOptionsFor(trip).map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </section>
          );
        })}

        {proposal.observations && (
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground">
              Observaciones del cliente
            </h3>
            <p className="text-sm text-muted-foreground">
              {proposal.observations}
            </p>
          </div>
        )}

        {editable && recurring && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-foreground">
              Días y vigencia
            </h3>
            <div className="grid gap-2">
              <Label>Días</Label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_CODES.map((day) => (
                  <Button
                    key={day}
                    type="button"
                    size="sm"
                    variant={weekdays.includes(day) ? "default" : "outline"}
                    aria-pressed={weekdays.includes(day)}
                    className="min-w-12"
                    onClick={() => toggleWeekday(day)}
                  >
                    {day}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="proposal-start">Desde</Label>
                <DatePicker
                  id="proposal-start"
                  value={startDate}
                  minDate={todayInBogota()}
                  onChange={(value) => setStartDate(value ?? "")}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="proposal-end">Hasta</Label>
                <DatePicker
                  id="proposal-end"
                  value={endDate}
                  minDate={startDate || todayInBogota()}
                  onChange={(value) => setEndDate(value ?? "")}
                />
              </div>
            </div>
          </div>
        )}

        {editable && rejecting && (
          <div className="grid gap-2">
            <Label htmlFor="proposal-reason">
              Motivo del rechazo<span className="text-destructive"> *</span>
            </Label>
            <Textarea
              id="proposal-reason"
              autoFocus
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
              onBlur={() => setReasonTouched(true)}
              aria-invalid={!!reasonError}
              placeholder="Explica al cliente por qué no se aprueba."
            />
            {reasonError && (
              <p className="text-xs text-destructive">{reasonError}</p>
            )}
          </div>
        )}
      </div>

      <DialogFooter>
        {editable ? (
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={rejecting ? () => setRejecting(false) : onDone}
              disabled={busy}
            >
              {rejecting ? "Volver" : "Cancelar"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleReject}
              disabled={busy || !isOnline}
            >
              {reject.isPending
                ? "Rechazando…"
                : rejecting
                  ? "Confirmar rechazo"
                  : "Rechazar"}
            </Button>
            {!rejecting && (
              <Button
                type="button"
                onClick={handleApprove}
                disabled={!complete || awaitingSiesa || busy || !isOnline}
              >
                {approve.isPending ? "Aprobando…" : "Aprobar"}
              </Button>
            )}
          </>
        ) : (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cerrar
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
