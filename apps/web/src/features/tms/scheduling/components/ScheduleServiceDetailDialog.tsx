import { lazy, Suspense, type ReactNode } from "react";
import type { ScheduleServiceRow } from "@repo/shared";
import { format, parse } from "date-fns";
import { es } from "date-fns/locale";
import { AlertCircle, Factory, MapPin, WifiOff, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useParametersByIds } from "@/lib/parameters-search";
import { useWasteTypesByIds } from "@/features/tms/items/lib/waste-types";
import { formatDateOnly } from "@/lib/date-only";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useServiceDetail } from "../api/hooks";
import {
  EXECUTION_RESULT_LABEL,
  PRIORITY_BADGE_CLASS,
  PRIORITY_LABEL,
  STATUS_BADGE_CLASS,
  STATUS_LABEL,
  scheduleServiceTitle,
} from "../lib/schedule-labels";
import { loadRatio } from "../lib/schedule-local";
import { ScheduleOverdueBadge } from "./OverdueBadge";
import { RescheduledBadge } from "./RescheduledBadge";
import { ServiceTypeBadge } from "./ServiceTypeBadge";
import { WasteTypeChips } from "./WasteTypeChips";
import type { MapPoint } from "./ServiceLocationMap";
import { useBusinessTerms } from '../../../../lib/business-terms';
import { scheduleEvidencePhotoUrl } from "@/lib/collection-evidence";

const ServiceLocationMap = lazy(() =>
  import("./ServiceLocationMap").then((module) => ({
    default: module.ServiceLocationMap,
  })),
);

const numberFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 2,
});

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm text-foreground">{children}</dd>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

function QuantityList({
  items,
}: {
  items: { key: string; name: ReactNode; amount: string }[];
}) {
  return (
    <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex items-baseline justify-between gap-2 border-b border-dashed border-border py-1"
        >
          <span className="min-w-0 truncate">{item.name}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {item.amount}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ScheduleServiceDetailDialog({
  service,
  isOnline,
  capacity,
  capacityUnit,
  vehicleTypeName,
}: {
  service: ScheduleServiceRow;
  isOnline: boolean;
  capacity: number | null;
  capacityUnit: string | null;
  vehicleTypeName: string | null;
}) {
  const terms = useBusinessTerms();
  const { data, isPending, error } = useServiceDetail(service.id, isOnline);
  const discharges = service.result?.discharges ?? [];
  const wasteTypes = useWasteTypesByIds(discharges.map((discharge) => discharge.wasteTypeId));
  const parameters = useParametersByIds(
    discharges.map((discharge) => discharge.measurementUnitId),
  );
  const title = scheduleServiceTitle(service);
  const day = format(
    parse(service.serviceDate.slice(0, 10), "yyyy-MM-dd", new Date()),
    "EEEE d 'de' MMMM",
    {
      locale: es,
    },
  );
  const ratio = loadRatio(service.estimatedLoad, capacity);
  const isFixedRoute = service.sourceType === "FIXED_ROUTE";

  const loadText =
    service.estimatedLoad === null
      ? "—"
      : `${numberFormatter.format(service.estimatedLoad)}${capacity ? ` de ${numberFormatter.format(capacity)}` : ""}${capacityUnit ? ` ${capacityUnit}` : ""}${ratio !== null ? ` (${Math.round(ratio * 100)}%)` : ""}`;
  const loadHint =
    service.estimatedLoad === null
      ? isFixedRoute
        ? "No aplica: las rutas fijas no guardan carga estimada."
        : "No se indicó al programar el servicio."
      : "Referencia opcional: solo avisa si el vehículo supera su capacidad al programar; no bloquea ni se compara con lo recolectado.";

  const servicePoint: MapPoint | null =
    data?.lat != null && data?.lng != null
      ? { lat: data.lat, lng: data.lng, label: title }
      : null;
  const usesDelivery =
    !!data &&
    !data.disposalSiteName &&
    (data.deliveryAddress !== null ||
      (data.deliveryLat !== null && data.deliveryLng !== null));
  const destinationName = usesDelivery
    ? "Lugar de entrega"
    : (data?.disposalSiteName ?? null);
  const destinationAddress = usesDelivery
    ? (data?.deliveryAddress ?? null)
    : (data?.disposalSiteAddress ?? null);
  const destinationLat = usesDelivery
    ? (data?.deliveryLat ?? null)
    : (data?.disposalSiteLat ?? null);
  const destinationLng = usesDelivery
    ? (data?.deliveryLng ?? null)
    : (data?.disposalSiteLng ?? null);
  const sitePoint: MapPoint | null =
    destinationLat != null && destinationLng != null
      ? {
          lat: destinationLat,
          lng: destinationLng,
          label: destinationName ?? "Sitio de disposición",
        }
      : null;
  const rescheduledFrom =
    service.rescheduledFrom ?? data?.rescheduledFrom ?? null;
  const crew =
    service.crew.length > 0
      ? service.crew
          .map((member) =>
            member.role ? `${member.name} (${member.role})` : member.name,
          )
          .join(", ")
      : "—";

  return (
    <>
      <div className="sticky top-0 z-20 -mx-4 -mt-3 border-b border-border bg-popover px-4 pt-3 pb-3 md:-mt-4 md:pt-4">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-10">
            {title}
            <ServiceTypeBadge sourceType={service.sourceType} />
            <Badge
              variant="outline"
              className={cn(
                "border-transparent font-normal",
                STATUS_BADGE_CLASS[service.status],
              )}
            >
              {STATUS_LABEL[service.status]}
            </Badge>
            <ScheduleOverdueBadge service={service} />
            <RescheduledBadge from={rescheduledFrom} />
            <Badge
              variant="outline"
              className={cn(
                "border-transparent font-normal",
                PRIORITY_BADGE_CLASS[service.priority],
              )}
            >
              Prioridad {PRIORITY_LABEL[service.priority].toLowerCase()}
            </Badge>
          </DialogTitle>
          <DialogDescription className="capitalize">
            {day} · {service.pickupTime ?? "sin hora"}
            {service.serviceNumber ? ` · ${service.serviceNumber}` : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-3 right-3 md:top-4"
          >
            <XIcon />
            <span className="sr-only">Cerrar</span>
          </Button>
        </DialogClose>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] pt-4">
        <div className="flex min-w-0 flex-col gap-3">
          <Block title="Programación">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
              <Field label="Vehículo">
                <span className="font-mono">{service.vehiclePlate ?? "—"}</span>
                {vehicleTypeName && (
                  <span className="block text-xs text-muted-foreground">
                    {vehicleTypeName}
                  </span>
                )}
              </Field>
              <Field label="Conductor">
                {service.driverDisplayName ?? "—"}
              </Field>
              <Field label="Ruta fija">{service.fixedRouteName ?? "—"}</Field>
              {rescheduledFrom && (
                <Field label="Fecha original">
                  <span className="capitalize">
                    {formatDateOnly(rescheduledFrom)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Excluida de la ruta
                  </span>
                </Field>
              )}
              <Field label={`Tipo de ${terms.item}`} className="col-span-2 sm:col-span-3">
                <WasteTypeChips wasteTypes={service.wasteTypes} />
              </Field>
              <Field label="Tripulación" className="col-span-2 sm:col-span-3">
                {crew}
              </Field>
            </dl>
          </Block>

          <Separator />

          <Block title="Carga estimada (opcional)">
            <p className="text-sm text-foreground">{loadText}</p>
            <p className="text-xs text-muted-foreground">{loadHint}</p>
          </Block>

          {data && (
            <>
              <Separator />
              <Block title="Ubicación">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                  <Field label="Dirección" className="col-span-2">
                    {data.address ?? "—"}
                  </Field>
                  <Field label="Zona">{data.zoneName ?? "—"}</Field>
                  {data.weekdays.length > 0 && (
                    <Field
                      label="Días de la ruta"
                      className="col-span-2 sm:col-span-3"
                    >
                      {data.weekdays.join(", ")}
                    </Field>
                  )}
                </dl>
              </Block>
            </>
          )}

          {service.result && (
            <>
              <Separator />
              <Block title="Lo recolectado">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                  <Field label="Resultado">
                    {EXECUTION_RESULT_LABEL[service.result.executionResult]}
                  </Field>
                  <Field label="Atendidos">
                    {service.result.servicesAttendedCount}
                  </Field>
                  <Field label="Manifiesto">
                    {service.result.manifestNumber ?? "—"}
                  </Field>
                  <Field label="Registrado">
                    {format(
                      new Date(service.result.recordedAt),
                      "d MMM, HH:mm",
                      { locale: es },
                    )}
                  </Field>
                </dl>
                {discharges.length > 0 ? (
                  <QuantityList
                    items={discharges.map((discharge) => ({
                      key: discharge.id,
                      name:
                        wasteTypes.nameOf(discharge.wasteTypeId) ??
                        (wasteTypes.isPending ? "…" : terms.itemTitle),
                      amount: `${numberFormatter.format(discharge.quantity)}${
                        discharge.measurementUnitId
                          ? ` ${parameters.nameOf(discharge.measurementUnitId) ?? ""}`
                          : ""
                      }`,
                    }))}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No se registraron {terms.items} descargados.
                  </p>
                )}
                {(service.result.receivedByName ||
                  service.result.receivedByDocument ||
                  service.result.signature) && (
                  <div className="mt-3 flex flex-col gap-3 rounded-lg border border-border p-3">
                    <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Recibido por
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {service.result.receivedByName && (
                        <Field label="Nombre">
                          {service.result.receivedByName}
                        </Field>
                      )}
                      {service.result.receivedByDocument && (
                        <Field label="Documento">
                          {service.result.receivedByDocument}
                        </Field>
                      )}
                    </dl>
                    {service.result.signature && (
                      <div className="grid gap-1">
                        <span className="text-xs text-muted-foreground">
                          Firma
                        </span>
                        <img
                          src={scheduleEvidencePhotoUrl(
                            service.id,
                            service.result.signature.id,
                          )}
                          alt="Firma de quien recibe"
                          loading="lazy"
                          className="max-h-44 w-full max-w-xs rounded-md border border-border bg-white object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}
              </Block>
            </>
          )}

          {!service.result && data && data.expectedWaste.length > 0 && (
            <>
              <Separator />
              <Block title={`${terms.itemsTitle} esperados`}>
                <QuantityList
                  items={data.expectedWaste.map((item, index) => ({
                    key: String(index),
                    name: item.treatmentName
                      ? `${item.wasteTypeName ?? terms.itemTitle} · ${item.treatmentName}`
                      : (item.wasteTypeName ?? `${terms.itemTitle} sin nombre`),
                    amount: `${numberFormatter.format(item.quantity)}${item.unitName ? ` ${item.unitName}` : ""}`,
                  }))}
                />
              </Block>
            </>
          )}
        </div>

        <Separator orientation="vertical" className="hidden lg:block" />
        <Separator className="lg:hidden" />

        <div className="flex min-w-0 flex-col gap-3">
          {!isOnline && (
            <Alert>
              <WifiOff />
              <AlertDescription>
                Sin conexión: el mapa y el sitio de disposición se cargan cuando
                vuelva internet.
              </AlertDescription>
            </Alert>
          )}
          {isOnline && error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>
                No se pudo cargar la ubicación del servicio.
              </AlertDescription>
            </Alert>
          )}
          {isOnline && isPending && (
            <Skeleton className="h-72 w-full lg:min-h-80 lg:flex-1" />
          )}

          {data && (servicePoint || sitePoint) && (
            <Suspense
              fallback={
                <Skeleton className="h-72 w-full lg:min-h-80 lg:flex-1" />
              }
            >
              <div className="flex min-h-72 flex-1 lg:min-h-80">
                <ServiceLocationMap service={servicePoint} site={sitePoint} />
              </div>
            </Suspense>
          )}
          {data && !servicePoint && !sitePoint && (
            <div className="flex h-32 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
              Sin ubicación registrada.
            </div>
          )}

          {data && (
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p className="flex items-start gap-2">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Punto de recolección
                  {!servicePoint && (
                    <span className="block text-xs text-muted-foreground">
                      Sin coordenadas.
                    </span>
                  )}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <Factory
                  className="mt-0.5 size-4 shrink-0 text-foreground"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  {destinationName ?? "Sin sitio de disposición"}
                  {destinationAddress && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {destinationAddress}
                    </span>
                  )}
                  {destinationName && !sitePoint && (
                    <span className="block text-xs text-muted-foreground">
                      Sin coordenadas.
                    </span>
                  )}
                </span>
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
