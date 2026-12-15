import { lazy, memo, Suspense, useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  COLOMBIA_DEPARTMENTS,
  convertQuantity,
  getCitiesByDepartment,
  type SelectableTarifaResiduo,
  type SelectableTarifaVehiculo,
  type WasteType,
  type WasteTypeCatalog,
} from "@repo/shared";
import { Info, LandPlot, Loader2, Pencil, Plus, Trash2, Truck } from "lucide-react";
import { Input } from "../../../../../../components/ui/input";
import { DatePicker } from "../../../../../../components/ui/date-picker";
import { Label } from "../../../../../../components/ui/label";
import { Textarea } from "../../../../../../components/ui/textarea";
import { Checkbox } from "../../../../../../components/ui/checkbox";
import { Button } from "../../../../../../components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../../../../components/ui/select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../../../../../../components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../../../../components/ui/dialog";
import { cn } from "../../../../../../lib/utils";
import { businessTerms } from "../../../../../../lib/business-terms";
import { formatAxleConfigurationLabel } from "../../../../../../lib/axle-configurations";
import type { StepProps, WasteRequestFormItem } from "../types";
import type { PickupLocationGuess } from "../pickup-geocoding";
import { PickupAddressField } from "../PickupAddressField";
import { WizardSection } from "../WizardSection";
import {
  DeliveryVehiclesSection,
  type ClientFleetSource,
} from "../DeliveryVehiclesSection";
import { resolveItemDisposalSiteId } from "../apply-catalog-defaults";
import { RowActions, type RowAction } from "../../../../../../components/row-actions";
import { WasteTypeSelect } from "../../../../../tms/items/components/WasteTypeSelect";
import { useWasteTypesByIds } from "../../../../../tms/items/lib/waste-types";
import { useOrganizationName } from "../../../../../../lib/organization-name";

const PickupLocationMap = lazy(() =>
  import("../PickupLocationMap").then((mod) => ({
    default: mod.PickupLocationMap,
  })),
);

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function matchDepartment(guess: string | undefined): string | null {
  if (!guess) return null;
  const norm = normalize(guess);
  return COLOMBIA_DEPARTMENTS.find((d) => normalize(d) === norm) ?? null;
}

function matchCity(
  department: string | null,
  guess: string | undefined,
): string | null {
  if (!department || !guess) return null;
  const norm = normalize(guess);
  return (
    getCitiesByDepartment(department).find((c) => normalize(c) === norm) ?? null
  );
}

const currencyFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const WEEKDAYS: { code: string; label: string }[] = [
  { code: "Lun", label: "Lun" },
  { code: "Mar", label: "Mar" },
  { code: "Mié", label: "Mié" },
  { code: "Jue", label: "Jue" },
  { code: "Vie", label: "Vie" },
  { code: "Sáb", label: "Sáb" },
  { code: "Dom", label: "Dom" },
];

export const WasteDetailStep = memo(function WasteDetailStep({
  form,
  setForm,
  catalogs,
  tariffs,
  vehicleTariffs,
  catalogsByWasteType,
  isCatalogLoading,
  showPricing = true,
  weighingEnabled = true,
  wasteTypePortalOrgId,
  catalogSource,
  fleet,
  wasteEnabled = true,
}: StepProps & {
  fleet?: ClientFleetSource;
  wasteEnabled?: boolean;
  tariffs: SelectableTarifaResiduo[];
  vehicleTariffs: SelectableTarifaVehiculo[];
  catalogsByWasteType: Record<string, WasteTypeCatalog>;
  isCatalogLoading: boolean;
  showPricing?: boolean;
  weighingEnabled?: boolean;
  wasteTypePortalOrgId?: string;
  catalogSource?: {
    subjectKey: string;
    load: (wasteTypeId: string) => Promise<WasteTypeCatalog>;
  };
}) {
  const organizationName = useOrganizationName();
  const terms = businessTerms(wasteEnabled);
  const pickupCities = useMemo(
    () => getCitiesByDepartment(form.pickupDepartment),
    [form.pickupDepartment],
  );
  const dropoffCities = useMemo(
    () => getCitiesByDepartment(form.dropoffDepartment),
    [form.dropoffDepartment],
  );

  const [pickedWasteTypes, setPickedWasteTypes] = useState<
    Record<string, WasteType>
  >({});
  const resolvedWasteTypes = useWasteTypesByIds(
    form.items.map((item) => item.wasteTypeId),
    wasteTypePortalOrgId,
  );
  const wasteTypeOf = (id: string): WasteType | undefined =>
    pickedWasteTypes[id] ?? resolvedWasteTypes.byId.get(id);

  const [editor, setEditor] = useState<{
    index: number | null;
    item: WasteRequestFormItem;
  } | null>(null);

  const editorWasteTypeId = editor?.item.wasteTypeId ?? "";
  const cachedEditorCatalog = editorWasteTypeId
    ? (catalogsByWasteType[editorWasteTypeId] ?? null)
    : null;
  const editorCatalogQuery = useQuery({
    queryKey: [
      "waste-type-catalog",
      catalogSource?.subjectKey ?? "",
      editorWasteTypeId,
    ],
    queryFn: () => catalogSource!.load(editorWasteTypeId),
    enabled: !!catalogSource && !!editorWasteTypeId && !cachedEditorCatalog,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const editorCatalog = cachedEditorCatalog ?? editorCatalogQuery.data ?? null;
  const isEditorCatalogLoading =
    !!editorWasteTypeId && !editorCatalog && editorCatalogQuery.isFetching;

  const [defaultedWasteTypeId, setDefaultedWasteTypeId] = useState<
    string | null
  >(null);
  if (
    editor &&
    editorCatalog &&
    editorWasteTypeId &&
    defaultedWasteTypeId !== editorWasteTypeId
  ) {
    setDefaultedWasteTypeId(editorWasteTypeId);
    if (!wasteEnabled && !editor.item.tarifaResiduoId) {
      const firstTariff = editorCatalog.tariffs.find(
        (t) => t.wasteTypeId === editorWasteTypeId,
      );
      if (firstTariff) {
        setEditor({
          ...editor,
          item: { ...editor.item, tarifaResiduoId: firstTariff.id },
        });
      }
    } else if (
      wasteEnabled &&
      !editor.item.treatmentId &&
      editorCatalog.treatments.length === 1
    ) {
      const treatmentId = editorCatalog.treatments[0].id;
      const firstTariff = editorCatalog.tariffs.find(
        (t) =>
          t.wasteTypeId === editorWasteTypeId &&
          t.tratamientoId === treatmentId,
      );
      setEditor({
        ...editor,
        item: {
          ...editor.item,
          treatmentId,
          tarifaResiduoId: editor.item.tarifaResiduoId ?? firstTariff?.id ?? null,
          disposalSiteId: resolveItemDisposalSiteId(editorCatalog, treatmentId),
        },
      });
    }
  }

  const handlePickupLocationChange = useCallback(
    ({ lat, lng }: { lat: number; lng: number }) =>
      setForm((prev) => ({ ...prev, pickupLat: lat, pickupLng: lng })),
    [setForm],
  );

  const handlePickupAddressGuess = useCallback(
    (guess: PickupLocationGuess) => {
      const department = matchDepartment(guess.department);
      const city = department ? matchCity(department, guess.city) : null;
      setForm((prev) => ({
        ...prev,
        pickupDepartment: department ?? prev.pickupDepartment,
        pickupCity: city ?? prev.pickupCity,
        pickupAddress: guess.address ?? prev.pickupAddress,
      }));
    },
    [setForm],
  );

  const axleOptions = form.vehicleTypeId
    ? (catalogs.axleConfiguration ?? []).filter(
        (c) => c.vehicleTypeId === form.vehicleTypeId,
      )
    : [];
  const selectedAxle =
    axleOptions.find((c) => c.id === form.axleConfigurationId) ?? null;

  const isMeasurementUnitLocked = (wasteTypeId: string) =>
    wasteTypeOf(wasteTypeId)?.lockMeasurementUnit === true;

  const openEditor = (index: number | null) => {
    setDefaultedWasteTypeId(null);
    setEditor({
      index,
      item:
        index == null
          ? {
              wasteTypeId: "",
              approximateQuantity: 0,
              measurementUnitId: "",
              tarifaResiduoId: null,
              treatmentId: null,
              disposalSiteId: null,
            }
          : form.items[index],
    });
  };

  const updateEditor = (patch: Partial<WasteRequestFormItem>) =>
    setEditor((prev) =>
      prev ? { ...prev, item: { ...prev.item, ...patch } } : prev,
    );

  const editorComplete =
    !!editor &&
    !!editor.item.wasteTypeId &&
    !!editor.item.measurementUnitId &&
    Number(editor.item.approximateQuantity) > 0;

  const saveEditor = () => {
    if (!editor || !editorComplete) return;
    const { index, item } = editor;
    setForm((prev) => ({
      ...prev,
      items:
        index == null
          ? [...prev.items, item]
          : prev.items.map((current, i) => (i === index ? item : current)),
    }));
    setEditor(null);
  };

  const removeItem = (index: number) =>
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));

  const toggleWeekday = (code: string) =>
    setForm((prev) => ({
      ...prev,
      pickupWeekdays: prev.pickupWeekdays.includes(code)
        ? prev.pickupWeekdays.filter((w) => w !== code)
        : [...prev.pickupWeekdays, code],
    }));

  const offeredTariffs = (
    catalog: WasteTypeCatalog | null,
    wasteTypeId: string,
    treatmentId: string | null | undefined,
  ) =>
    !wasteTypeId || (wasteEnabled && !treatmentId)
      ? []
      : (catalog?.tariffs ?? tariffs).filter(
          (t) =>
            t.wasteTypeId === wasteTypeId &&
            (!wasteEnabled || t.tratamientoId === treatmentId),
        );

  const resolveItemTariff = (item: (typeof form.items)[number]) => {
    if (!item.tarifaResiduoId) return null;
    const catalog = item.wasteTypeId
      ? (catalogsByWasteType[item.wasteTypeId] ?? null)
      : null;
    return (
      offeredTariffs(catalog, item.wasteTypeId, item.treatmentId).find(
        (t) => t.id === item.tarifaResiduoId,
      ) ?? null
    );
  };

  const capacityUnit = catalogs.measurementUnit.find((u) => u.code === "KG");
  const totalQuantity =
    Math.round(
      form.items.reduce((sum, item) => {
        const quantity = item.approximateQuantity || 0;
        const from = catalogs.measurementUnit.find(
          (u) => u.id === item.measurementUnitId,
        );
        if (!capacityUnit || !from) return sum + quantity;
        try {
          return sum + convertQuantity(quantity, from, capacityUnit);
        } catch {
          return sum + quantity;
        }
      }, 0) * 1e6,
    ) / 1e6;
  const capacity = selectedAxle?.pesoMaximoKg ?? null;
  const autoTrips =
    form.requiresTransport && capacity
      ? Math.ceil(totalQuantity / capacity)
      : null;
  const trips = form.manualTrips ?? autoTrips;
  const itemSubtotal = (item: (typeof form.items)[number]) => {
    const tariff = resolveItemTariff(item);
    if (!tariff) return null;
    const quantity = item.approximateQuantity || 0;
    if (item.measurementUnitId === tariff.measurementUnitId) {
      return { amount: quantity * tariff.value, estimated: false };
    }
    const from = catalogs.measurementUnit.find(
      (u) => u.id === item.measurementUnitId,
    );
    const to = catalogs.measurementUnit.find(
      (u) => u.id === tariff.measurementUnitId,
    );
    try {
      return {
        amount: convertQuantity(quantity, from, to) * tariff.value,
        estimated: true,
      };
    } catch {
      return { amount: null, estimated: true };
    }
  };
  const itemSubtotals = form.items.map(itemSubtotal);
  const disposalTotal = itemSubtotals.reduce(
    (sum, sub) => sum + (sub?.amount ?? 0),
    0,
  );
  const hasEstimate = itemSubtotals.some((sub) => sub?.estimated);
  const offeredVehicleTariffs = form.vehicleTypeId
    ? vehicleTariffs.filter((t) => t.vehicleTypeId === form.vehicleTypeId)
    : [];
  const vehicleTariff =
    offeredVehicleTariffs.find((t) => t.id === form.tarifaVehiculoId) ?? null;
  const selectedVehicleTypeName =
    catalogs.vehicleType.find((p) => p.id === form.vehicleTypeId)?.name ?? null;
  const transportTotal =
    form.requiresTransport && vehicleTariff && trips != null
      ? trips * vehicleTariff.value
      : 0;
  const grandTotal = disposalTotal + transportTotal;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <WizardSection
        title={wasteEnabled ? "Residuos a recolectar" : "Productos a transportar"}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openEditor(null)}
          >
            <Plus className="size-4" />
            Agregar {terms.item}
          </Button>
        }
      >
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="static w-12">Acciones</TableHead>
                <TableHead className="static">Tipo de {terms.item}</TableHead>
                <TableHead className="static">Cantidad</TableHead>
                {wasteEnabled && (
                  <TableHead className="static">Tratamiento</TableHead>
                )}
                {showPricing && (
                  <TableHead className="static">Tarifa</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {form.items.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={(showPricing ? 5 : 4) - (wasteEnabled ? 0 : 1)}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    {wasteEnabled
                      ? "Aún no has agregado residuos a recolectar."
                      : "Aún no has agregado productos a transportar."}
                  </TableCell>
                </TableRow>
              )}
              {form.items.map((item, index) => {
                const catalog = item.wasteTypeId
                  ? (catalogsByWasteType[item.wasteTypeId] ?? null)
                  : null;
                const wasteType = wasteTypeOf(item.wasteTypeId);
                const unit = catalogs.measurementUnit.find(
                  (u) => u.id === item.measurementUnitId,
                );
                const treatment = catalog?.treatments.find(
                  (t) => t.id === item.treatmentId,
                );
                const itemTariff = resolveItemTariff(item);
                const actions: RowAction[] = [
                  {
                    label: "Editar",
                    icon: Pencil,
                    onSelect: () => openEditor(index),
                  },
                ];
                if (form.items.length > 1) {
                  actions.push({
                    label: "Quitar",
                    icon: Trash2,
                    destructive: true,
                    separatorBefore: true,
                    onSelect: () => removeItem(index),
                  });
                }
                return (
                  <TableRow key={index}>
                    <TableCell className="align-top">
                      <RowActions
                        label={`Acciones del ${terms.item}`}
                        items={actions}
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-foreground">
                          {wasteType?.name ??
                            (item.wasteTypeId
                              ? "Cargando…"
                              : "Sin especificar")}
                        </span>
                        {wasteType?.code && (
                          <span className="font-mono text-xs text-muted-foreground">
                            {wasteType.code}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col">
                        <span className="text-sm text-foreground">
                          {item.approximateQuantity
                            ? Number(item.approximateQuantity)
                            : "—"}
                        </span>
                        {unit && (
                          <span className="text-xs text-muted-foreground">
                            {unit.name}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    {wasteEnabled && (
                    <TableCell className="align-top">
                      <div className="flex flex-col">
                        <span className="text-sm text-foreground">
                          {item.treatmentId
                            ? (treatment?.name ??
                              item.treatment?.name ??
                              "Tratamiento seleccionado")
                            : catalog || !isCatalogLoading
                              ? "Sin especificar"
                              : "Cargando…"}
                        </span>
                        {item.treatmentId && catalog && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <LandPlot className="size-3 shrink-0" />
                            <span className="truncate">
                              {treatment?.disposalSite?.name ??
                                "Sin celda configurada"}
                            </span>
                          </span>
                        )}
                      </div>
                    </TableCell>
                    )}
                    {showPricing && (
                      <TableCell className="align-top">
                        {itemTariff ? (
                          <div className="flex flex-col">
                            <span className="text-sm text-foreground">
                              {itemTariff.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {currencyFormatter.format(itemTariff.value)}
                              {itemTariff.isNegotiated ? " · Negociada" : ""}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Sin tarifa
                          </span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        {wasteEnabled && (
        <p className="flex justify-center items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Importante:</span> La información suministrada se utilizará únicamente como referencia y estará sujeta a revisión por parte de {organizationName}.
            <br />
            Su registro no implica aceptación inmediata.
          </span>
        </p>
        )}

        {showPricing && (
          <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">Cantidad total</span>
              <span className="font-medium text-foreground">
                {Number(totalQuantity.toFixed(2))} kg
              </span>
            </div>
            {form.items.map((item, index) => {
              const sub = itemSubtotals[index];
              if (!sub) return null;
              const name =
                wasteTypeOf(item.wasteTypeId)?.name ?? terms.itemTitle;
              return (
                <div
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="text-muted-foreground">
                    {wasteEnabled ? "Disposición" : "Valor"} · {name}
                  </span>
                  <span className="font-medium text-foreground">
                    {sub.amount == null
                      ? "Sin conversión de unidad"
                      : currencyFormatter.format(sub.amount)}
                  </span>
                </div>
              );
            })}
            {form.requiresTransport && (
              <div className="flex items-end gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="wrw-trips">Viajes</Label>
                  <Input
                    id="wrw-trips"
                    type="number"
                    min={1}
                    step={1}
                    className="w-24"
                    value={trips ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setForm({
                        ...form,
                        manualTrips:
                          raw === ""
                            ? null
                            : Math.max(1, Math.round(Number(raw))),
                      });
                    }}
                  />
                </div>
                {form.manualTrips != null && (
                  <button
                    type="button"
                    className="text-xs text-primary underline-offset-2 hover:underline"
                    onClick={() => setForm({ ...form, manualTrips: null })}
                  >
                    Usar automático
                    {autoTrips ? ` (${autoTrips})` : ""}
                  </button>
                )}
              </div>
            )}
            {form.requiresTransport &&
              (trips != null && vehicleTariff ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">
                    Transporte · {trips} viaje{trips === 1 ? "" : "s"} ×{" "}
                    {currencyFormatter.format(vehicleTariff.value)}
                  </span>
                  <span className="font-medium text-foreground">
                    {currencyFormatter.format(transportTotal)}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Selecciona un tipo de vehículo con tarifa y capacidad
                  configurada, o ingresa los viajes manualmente.
                </p>
              ))}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-sm">
              <span className="font-medium text-foreground">
                Total{hasEstimate ? " estimado" : ""}
              </span>
              <span className="font-semibold text-foreground">
                {currencyFormatter.format(grandTotal)}
              </span>
            </div>
            {hasEstimate && (
              <p className="text-xs text-muted-foreground">
                La cantidad se convierte a la unidad de la tarifa al guardar;
                el valor final puede variar levemente.
              </p>
            )}
          </div>
        )}
      </WizardSection>

      <WizardSection title={`Transporte y ${terms.pickup}`}>
        <label
          htmlFor="wrw-requires-transport"
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
        >
          <Checkbox
            id="wrw-requires-transport"
            checked={form.requiresTransport}
            onCheckedChange={(checked) =>
              setForm({
                ...form,
                requiresTransport: checked === true,
                delivery: checked === true ? null : form.delivery,
                tarifaVehiculoId: checked === true ? form.tarifaVehiculoId : null,
                manualTrips: checked === true ? form.manualTrips : null,
                pickupAddress: checked === true ? form.pickupAddress : null,
                pickupDepartment:
                  checked === true ? form.pickupDepartment : null,
                pickupCity: checked === true ? form.pickupCity : null,
                pickupLat: checked === true ? form.pickupLat : null,
                pickupLng: checked === true ? form.pickupLng : null,
                pickupFrequencyId:
                  checked === true ? form.pickupFrequencyId : null,
                pickupStartDate: checked === true ? form.pickupStartDate : null,
                pickupWeekdays: checked === true ? form.pickupWeekdays : [],
                dropoffAddress: checked === true ? form.dropoffAddress : null,
                dropoffDepartment:
                  checked === true ? form.dropoffDepartment : null,
                dropoffCity: checked === true ? form.dropoffCity : null,
              })
            }
          />
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Truck className="size-4 text-muted-foreground" />
              {wasteEnabled
                ? `Requiere que ${organizationName} transporte el residuo`
                : "Requiere transporte"}
            </span>
            <span className="text-xs text-muted-foreground">
              {wasteEnabled
                ? "Marca si necesitas servicio de recolección a domicilio."
                : "Marca si hay que recoger la carga y llevarla a su destino."}
            </span>
          </div>
        </label>
        {form.requiresTransport && (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="wrw-vehicle-type">Tipo de vehículo</Label>
              <Select
                value={form.vehicleTypeId ?? undefined}
                onValueChange={(value) => {
                  const matching = vehicleTariffs.filter(
                    (t) => t.vehicleTypeId === value,
                  );
                  const axles = (catalogs.axleConfiguration ?? []).filter(
                    (c) => c.vehicleTypeId === value,
                  );
                  setForm({
                    ...form,
                    vehicleTypeId: value,
                    axleConfigurationId: axles.length === 1 ? axles[0].id : null,
                    tarifaVehiculoId:
                      matching.length === 1 ? matching[0].id : null,
                  });
                }}
              >
                <SelectTrigger id="wrw-vehicle-type" className="w-full">
                  <SelectValue placeholder="Selecciona" />
                </SelectTrigger>
                <SelectContent>
                  {catalogs.vehicleType.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {showPricing && !weighingEnabled && (
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="wrw-trips">Cantidad de viajes</Label>
                <Input
                  id="wrw-trips"
                  type="number"
                  min={1}
                  step={1}
                  value={form.manualTrips ?? ""}
                  onChange={(event) => {
                    const trips = Number(event.target.value);
                    setForm({
                      ...form,
                      manualTrips:
                        Number.isInteger(trips) && trips > 0 ? trips : null,
                    });
                  }}
                />
              </div>
            )}
            {showPricing && weighingEnabled && form.vehicleTypeId && (
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="wrw-axle-configuration">
                  Configuración de ejes
                </Label>
                <Select
                  value={form.axleConfigurationId ?? undefined}
                  onValueChange={(value) =>
                    setForm({ ...form, axleConfigurationId: value })
                  }
                >
                  <SelectTrigger id="wrw-axle-configuration" className="w-full">
                    <SelectValue placeholder="Selecciona" />
                  </SelectTrigger>
                  <SelectContent>
                    {axleOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {formatAxleConfigurationLabel(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {axleOptions.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Este tipo de vehículo no tiene configuraciones de ejes
                    activas.
                  </p>
                )}
                {selectedAxle && capacity != null && (
                  <p className="text-xs text-muted-foreground">
                    Capacidad: {capacity.toLocaleString("es-CO")} kg
                  </p>
                )}
                {selectedAxle && capacity == null && (
                  <p className="text-xs text-muted-foreground">
                    Esta configuración no tiene peso máximo definido.
                  </p>
                )}
              </div>
            )}
            {showPricing && form.vehicleTypeId && (
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="wrw-vehicle-tariff">
                  Tarifa de transporte
                  {selectedVehicleTypeName
                    ? ` para ${selectedVehicleTypeName}`
                    : ""}
                </Label>
                {offeredVehicleTariffs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No hay tarifas de transporte activas para{" "}
                    {selectedVehicleTypeName ?? "este tipo de vehículo"}. Créala
                    en Tarifas › Vehículo o desde la cotización.
                  </p>
                ) : (
                  <Select
                    value={form.tarifaVehiculoId ?? undefined}
                    onValueChange={(value) =>
                      setForm({ ...form, tarifaVehiculoId: value })
                    }
                  >
                    <SelectTrigger id="wrw-vehicle-tariff" className="w-full">
                      <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent>
                      {offeredVehicleTariffs.map((tariff) => (
                        <SelectItem key={tariff.id} value={tariff.id}>
                          {tariff.name} —{" "}
                          {currencyFormatter.format(tariff.value)} por viaje
                          {tariff.isNegotiated ? " · Negociada" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="wrw-pickup-department">Departamento</Label>
              <Select
                value={form.pickupDepartment ?? undefined}
                onValueChange={(value) =>
                  setForm({
                    ...form,
                    pickupDepartment: value,
                    pickupCity: null,
                  })
                }
              >
                <SelectTrigger id="wrw-pickup-department" className="w-full">
                  <SelectValue placeholder="Selecciona" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4}>
                  {COLOMBIA_DEPARTMENTS.map((department) => (
                    <SelectItem key={department} value={department}>
                      {department}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wrw-pickup-city">Ciudad / Municipio</Label>
              <Select
                value={form.pickupCity ?? undefined}
                onValueChange={(value) =>
                  setForm({ ...form, pickupCity: value })
                }
                disabled={!form.pickupDepartment}
              >
                <SelectTrigger id="wrw-pickup-city" className="w-full">
                  <SelectValue placeholder="Selecciona un departamento primero" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4}>
                  {pickupCities.map((city) => (
                    <SelectItem key={city} value={city}>
                      {city}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="wrw-pickup-address">
                Dirección de {terms.pickup}
              </Label>
              <PickupAddressField
                id="wrw-pickup-address"
                value={form.pickupAddress ?? ""}
                context={[form.pickupCity, form.pickupDepartment]
                  .filter(Boolean)
                  .join(", ")}
                onValueChange={(value) =>
                  setForm((prev) => ({
                    ...prev,
                    pickupAddress: value || null,
                  }))
                }
                onLocationChange={handlePickupLocationChange}
                onAddressGuess={handlePickupAddressGuess}
              />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label>Ubicación en el mapa</Label>
              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center rounded-lg border border-border text-sm text-muted-foreground">
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Cargando mapa…
                  </div>
                }
              >
                <PickupLocationMap
                  lat={form.pickupLat ?? null}
                  lng={form.pickupLng ?? null}
                  onChange={handlePickupLocationChange}
                  onAddressGuess={handlePickupAddressGuess}
                />
              </Suspense>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="wrw-pickup-start-date">
                Fecha de inicio de {terms.pickup}
              </Label>
              <DatePicker
                id="wrw-pickup-start-date"
                value={form.pickupStartDate}
                onChange={(value) =>
                  setForm({ ...form, pickupStartDate: value })
                }
              />
              <p className="text-xs text-muted-foreground">
                La disponibilidad de fecha de {terms.pickup} seleccionada será
                validada por el área Logística y estará sujeta a revisión
                {terms.wasteEnabled ? ' por parte del Parque Ambiental Bioger' : ''}. Su registro no implica
                aceptación inmediata.
              </p>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label>Días de la semana</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day) => {
                  const active = form.pickupWeekdays.includes(day.code);
                  return (
                    <label
                      key={day.code}
                      htmlFor={`wrw-weekday-${day.code}`}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-sm transition-colors",
                        active
                          ? "border-primary bg-primary/5 text-foreground"
                          : "border-border text-muted-foreground hover:bg-muted/40",
                      )}
                    >
                      <Checkbox
                        id={`wrw-weekday-${day.code}`}
                        checked={active}
                        onCheckedChange={() => toggleWeekday(day.code)}
                      />
                      {day.label}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="wrw-pickup-frequency">
                Frecuencia de {terms.pickup}
              </Label>
              <Select
                value={form.pickupFrequencyId ?? undefined}
                onValueChange={(value) =>
                  setForm({ ...form, pickupFrequencyId: value })
                }
              >
                <SelectTrigger id="wrw-pickup-frequency" className="w-full">
                  <SelectValue placeholder="Selecciona" />
                </SelectTrigger>
                <SelectContent>
                  {catalogs.pickupFrequency.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!wasteEnabled && (
              <>
                <h4 className="text-sm font-medium text-foreground sm:col-span-2">
                  Lugar de entrega
                </h4>
                <div className="grid gap-2">
                  <Label htmlFor="wrw-dropoff-department">Departamento</Label>
                  <Select
                    value={form.dropoffDepartment ?? undefined}
                    onValueChange={(value) =>
                      setForm({
                        ...form,
                        dropoffDepartment: value,
                        dropoffCity: null,
                      })
                    }
                  >
                    <SelectTrigger id="wrw-dropoff-department" className="w-full">
                      <SelectValue placeholder="Selecciona" />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4}>
                      {COLOMBIA_DEPARTMENTS.map((department) => (
                        <SelectItem key={department} value={department}>
                          {department}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="wrw-dropoff-city">Ciudad / Municipio</Label>
                  <Select
                    value={form.dropoffCity ?? undefined}
                    onValueChange={(value) =>
                      setForm({ ...form, dropoffCity: value })
                    }
                    disabled={!form.dropoffDepartment}
                  >
                    <SelectTrigger id="wrw-dropoff-city" className="w-full">
                      <SelectValue placeholder="Selecciona un departamento primero" />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4}>
                      {dropoffCities.map((city) => (
                        <SelectItem key={city} value={city}>
                          {city}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="wrw-dropoff-address">
                    Dirección de entrega (calle, carrera, número)
                  </Label>
                  <Input
                    id="wrw-dropoff-address"
                    required
                    placeholder="Ej. Carrera 45 #10-20"
                    value={form.dropoffAddress ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, dropoffAddress: e.target.value || null })
                    }
                  />
                </div>
              </>
            )}
          </div>
        )}

        <div className="grid gap-2">
          <Label htmlFor="wrw-observations">Observaciones</Label>
          <Textarea
            id="wrw-observations"
            maxLength={1000}
            value={form.observations ?? ""}
            onChange={(e) =>
              setForm({ ...form, observations: e.target.value || null })
            }
            placeholder="Información adicional para la cotización (opcional)"
            className="min-h-20"
          />
        </div>
      </WizardSection>

      {!form.requiresTransport && fleet && (
        <DeliveryVehiclesSection
          form={form}
          setForm={setForm}
          fleet={fleet}
          wasteEnabled={wasteEnabled}
        />
      )}

      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {editor && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {editor.index == null
                    ? `Agregar ${terms.item}`
                    : `Editar ${terms.item}`}
                </DialogTitle>
                <DialogDescription>
                  {wasteEnabled
                    ? "Define el residuo, la cantidad y el tratamiento."
                    : "Define el producto y la cantidad."}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="wrw-editor-waste-type">
                    Tipo de {terms.item}
                  </Label>
                  <WasteTypeSelect
                    id="wrw-editor-waste-type"
                    portalOrganizationId={wasteTypePortalOrgId}
                    value={editor.item.wasteTypeId}
                    placeholder="Selecciona"
                    searchPlaceholder={`Buscar tipo de ${terms.item}…`}
                    aria-label={`Tipo de ${terms.item}`}
                    showClassification={wasteEnabled}
                    onChange={(value, picked) => {
                      if (value === editor.item.wasteTypeId) return;
                      if (picked) {
                        setPickedWasteTypes((prev) => ({
                          ...prev,
                          [picked.id]: picked,
                        }));
                      }
                      const defaultUnit = picked?.defaultMeasurementUnitId;
                      updateEditor({
                        wasteTypeId: value,
                        treatmentId: null,
                        tarifaResiduoId: null,
                        disposalSiteId: null,
                        ...(typeof defaultUnit === "string" && defaultUnit
                          ? { measurementUnitId: defaultUnit }
                          : {}),
                      });
                    }}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                  <div className="grid gap-2">
                    <Label htmlFor="wrw-editor-quantity">Cantidad</Label>
                    <Input
                      id="wrw-editor-quantity"
                      type="number"
                      step="0.01"
                      min={0}
                      value={editor.item.approximateQuantity || ""}
                      placeholder="0"
                      onChange={(e) =>
                        updateEditor({
                          approximateQuantity: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="wrw-editor-unit">Unidad</Label>
                    <Select
                      value={editor.item.measurementUnitId || undefined}
                      onValueChange={(value) =>
                        updateEditor({ measurementUnitId: value })
                      }
                      disabled={isMeasurementUnitLocked(
                        editor.item.wasteTypeId,
                      )}
                    >
                      <SelectTrigger id="wrw-editor-unit" className="w-full">
                        <SelectValue placeholder="Unidad" />
                      </SelectTrigger>
                      <SelectContent>
                        {catalogs.measurementUnit.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {wasteEnabled && (
                <div className="grid gap-2">
                  <Label htmlFor="wrw-editor-treatment">Tratamiento</Label>
                  {isEditorCatalogLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" />
                      Cargando tratamientos…
                    </div>
                  ) : editorCatalog &&
                    editorCatalog.treatments.length === 0 &&
                    !editor.item.treatmentId ? (
                    <p className="text-xs text-muted-foreground">
                      Sin tratamientos — un asesor te contactará.
                    </p>
                  ) : (
                    <Select
                      value={editor.item.treatmentId ?? "__none__"}
                      onValueChange={(value) => {
                        const treatmentId =
                          value === "__none__" ? null : value;
                        const firstTariff = offeredTariffs(
                          editorCatalog,
                          editor.item.wasteTypeId,
                          treatmentId,
                        )[0];
                        updateEditor({
                          treatmentId,
                          tarifaResiduoId: firstTariff?.id ?? null,
                          disposalSiteId: resolveItemDisposalSiteId(
                            editorCatalog,
                            treatmentId,
                          ),
                        });
                      }}
                      disabled={
                        !editor.item.wasteTypeId || isEditorCatalogLoading
                      }
                    >
                      <SelectTrigger
                        id="wrw-editor-treatment"
                        className="w-full"
                      >
                        <SelectValue placeholder="Selecciona" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">
                          Sin especificar
                        </SelectItem>
                        {editor.item.treatmentId &&
                          editorCatalog &&
                          !editorCatalog.treatments.some(
                            (t) => t.id === editor.item.treatmentId,
                          ) && (
                            <SelectItem value={editor.item.treatmentId}>
                              {editor.item.treatment?.name
                                ? `${editor.item.treatment.name} (inactivo)`
                                : "Tratamiento anterior (inactivo)"}
                            </SelectItem>
                          )}
                        {editorCatalog?.treatments.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {editor.item.treatmentId && editorCatalog && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <LandPlot className="size-3 shrink-0" />
                      <span className="truncate">
                        {editorCatalog.treatments.find(
                          (t) => t.id === editor.item.treatmentId,
                        )?.disposalSite?.name ?? "Sin celda configurada"}
                      </span>
                    </div>
                  )}
                </div>
                )}

                {showPricing && (
                  <div className="grid gap-2">
                    <Label htmlFor="wrw-editor-tariff">Tarifa</Label>
                    {!editor.item.wasteTypeId ? (
                      <p className="text-xs text-muted-foreground">
                        Selecciona un {terms.item}
                      </p>
                    ) : wasteEnabled && !editor.item.treatmentId ? (
                      <p className="text-xs text-muted-foreground">
                        Selecciona un tratamiento
                      </p>
                    ) : offeredTariffs(
                        editorCatalog,
                        editor.item.wasteTypeId,
                        editor.item.treatmentId,
                      ).length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Sin tarifas — un asesor te contactará.
                      </p>
                    ) : (
                      <Select
                        value={editor.item.tarifaResiduoId ?? undefined}
                        onValueChange={(value) =>
                          updateEditor({ tarifaResiduoId: value })
                        }
                      >
                        <SelectTrigger id="wrw-editor-tariff" className="w-full">
                          <SelectValue placeholder="Selecciona" />
                        </SelectTrigger>
                        <SelectContent>
                          {offeredTariffs(
                            editorCatalog,
                            editor.item.wasteTypeId,
                            editor.item.treatmentId,
                          ).map((tariff) => (
                            <SelectItem key={tariff.id} value={tariff.id}>
                              {tariff.name} —{" "}
                              {currencyFormatter.format(tariff.value)}
                              {tariff.isNegotiated ? " · Negociada" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
              </div>

              {!editorComplete && (
                <p className="text-xs text-muted-foreground">
                  Completa el tipo de {terms.item}, la cantidad y la unidad de medida
                  para guardar.
                </p>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditor(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={saveEditor}
                  disabled={!editorComplete}
                >
                  {editor.index == null ? `Agregar ${terms.item}` : "Guardar cambios"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
});
