import { useCallback, useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  useQueries,
} from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  type SelectableTarifaVehiculo,
  type WasteRequest,
  type WasteTypeCatalog,
} from "@repo/shared";
import {
  AlertCircle,
  ClipboardList,
  FileText,
  Package,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiClient } from "../../lib/api-client";
import { useWasteRequestCatalogs } from "../../lib/waste-request-catalogs";
import { fadeUp, staggerContainer } from "../../lib/motion";
import { Stepper, type StepperStep } from "../waste-request-wizard/Stepper";
import { RequesterStep } from "../waste-request-wizard/steps/RequesterStep";
import { WasteDetailStep } from "../waste-request-wizard/steps/WasteDetailStep";
import { AuthorizationsStep } from "../waste-request-wizard/steps/AuthorizationsStep";
import type { WasteRequestWizardForm } from "../waste-request-wizard/types";
import { wasteRequestsQueryKey } from "./WasteRequestForm";
import { WasteRequestEditDocuments } from "./WasteRequestEditDocuments";
import { Button } from "../ui/button";
import { Alert, AlertDescription } from "../ui/alert";
import { Skeleton } from "../ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { getWasteRequestStepErrors } from "../waste-request-wizard/waste-request-validation";
import {
  applyCatalogDefaults,
  readCachedCatalogs,
  withDerivedDisposalSites,
} from "../waste-request-wizard/apply-catalog-defaults";
import { useOnlineStatus } from "../../hooks/use-online-status";
import { useHasModule } from "../../lib/permissions";

type EditStepId = "requester" | "documents" | "wasteDetail" | "authorizations";

const STEP_META: Record<
  EditStepId,
  { label: string; title: string; description: string }
> = {
  requester: {
    label: "Solicitante",
    title: "Datos del solicitante",
    description: "Edita los datos de quien solicita la recolección.",
  },
  documents: {
    label: "Documentos",
    title: "Documentos",
    description:
      "Sube, reemplaza o quita los documentos adjuntos a la solicitud.",
  },
  wasteDetail: {
    label: "Detalle del residuo",
    title: "Detalle del residuo",
    description:
      "Ajusta el tipo y la cantidad del residuo, la tarifa del servicio y el transporte.",
  },
  authorizations: {
    label: "Autorizaciones",
    title: "Autorizaciones",
    description: "Confirma las autorizaciones para actualizar la solicitud.",
  },
};

const GENERIC_STEP_META: Partial<typeof STEP_META> = {
  requester: {
    ...STEP_META.requester,
    description: "Edita los datos de quien hace la solicitud.",
  },
  wasteDetail: {
    label: "Detalle de la carga",
    title: "Detalle de la carga",
    description:
      "Ajusta el producto, la cantidad, la tarifa del servicio y el transporte.",
  },
};

function stepMetaFor(id: EditStepId, wasteEnabled: boolean) {
  return (!wasteEnabled && GENERIC_STEP_META[id]) || STEP_META[id];
}

const STEP_ICONS: Record<EditStepId, typeof ClipboardList> = {
  requester: ClipboardList,
  documents: FileText,
  wasteDetail: Package,
  authorizations: ShieldCheck,
};

const EDIT_STEP_IDS: EditStepId[] = [
  "requester",
  "documents",
  "wasteDetail",
  "authorizations",
];

function toISODate(d: string | Date): string {
  return typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
}

function mapWasteRequestToForm(wr: WasteRequest): WasteRequestWizardForm {
  return {
    requesterDocumentTypeId: wr.requesterDocumentTypeId,
    requesterDocumentNumber: wr.requesterDocumentNumber,
    requesterRut: wr.requesterRut,
    requesterName: wr.requesterName,
    requesterEmail: wr.requesterEmail,
    requesterPhone: wr.requesterPhone,
    legalRepresentative: wr.legalRepresentative ?? "",
    legalRepresentativeDocument: wr.legalRepresentativeDocument ?? "",
    legalRepresentativeDocumentPlace: wr.legalRepresentativeDocumentPlace ?? "",
    isPublicUtility: wr.isPublicUtility,
    nuapCode: wr.nuapCode,
    contractType: wr.contractType,
    generatorIds: wr.generators.map((generator) => generator.id),
    items: wr.items.map((i) => ({
      wasteTypeId: i.wasteTypeId,
      approximateQuantity: i.approximateQuantity,
      measurementUnitId: i.measurementUnitId,
      tarifaResiduoId: i.tarifaResiduoId,
      treatmentId: i.treatmentId,
      treatment: i.treatment ?? null,
      disposalSiteId: i.disposalSiteId,
    })),
    requiresTransport: wr.requiresTransport,
    delivery:
      !wr.requiresTransport && (wr.deliveryVehicleIds ?? []).length > 0
        ? {
            vehicleIds: wr.deliveryVehicleIds,
            principalVehicleId:
              wr.deliveryPrincipalVehicleId &&
              wr.deliveryVehicleIds.includes(wr.deliveryPrincipalVehicleId)
                ? wr.deliveryPrincipalVehicleId
                : wr.deliveryVehicleIds[0],
            estimatedDate: wr.deliveryDate ? toISODate(wr.deliveryDate) : null,
          }
        : null,
    vehicleTypeId: wr.vehicleTypeId,
    axleConfigurationId: wr.axleConfigurationId,
    tarifaVehiculoId: wr.tarifaVehiculoId,
    manualTrips: wr.requiresTransport ? wr.manualTrips : null,
    pickupAddress: wr.pickupAddress,
    pickupDepartment: wr.pickupDepartment,
    pickupCity: wr.pickupCity,
    pickupLat: wr.pickupLat,
    pickupLng: wr.pickupLng,
    pickupFrequencyId: wr.pickupFrequencyId,
    pickupStartDate: wr.pickupStartDate ? toISODate(wr.pickupStartDate) : null,
    pickupWeekdays: wr.pickupWeekdays,
    dropoffAddress: wr.dropoffAddress,
    dropoffDepartment: wr.dropoffDepartment,
    dropoffCity: wr.dropoffCity,
    dropoffLat: wr.dropoffLat,
    dropoffLng: wr.dropoffLng,
    observations: wr.observations,
    dataProcessingAccepted: wr.dataProcessingAccepted,
    paymentTerms: wr.paymentTerms,
    creditStudyAuthorized: wr.creditStudyAuthorized,
  };
}

export function WasteRequestEditForm({
  wasteRequestId,
  wasteRequest,
  onDone,
  chrome = "standalone",
}: {
  wasteRequestId: string;
  wasteRequest: WasteRequest;
  onDone: () => void;
  chrome?: "standalone" | "dialog";
}) {
  const isOnline = useOnlineStatus();
  const weighingEnabled = useHasModule("WEIGHING");
  const wasteEnabled = useHasModule("WASTE");
  const queryClient = useQueryClient();
  const [stepIndex, setStepIndex] = useState(0);
  const [form, setForm] = useState<WasteRequestWizardForm>(() =>
    mapWasteRequestToForm(wasteRequest),
  );
  const [showValidation, setShowValidation] = useState(false);

  const catalogsQuery = useWasteRequestCatalogs();
  const catalogs = catalogsQuery.data;

  const documentNumber = form.requesterDocumentNumber;

  const loadWasteTypeCatalog = useCallback(
    (wasteTypeId: string) =>
      apiClient.get<WasteTypeCatalog>(
        `/api/waste-requests/catalogs/by-waste-type?wasteTypeId=${encodeURIComponent(
          wasteTypeId,
        )}&clientId=${encodeURIComponent(wasteRequest.clientId)}`,
      ),
    [wasteRequest.clientId],
  );

  const requestedWasteTypeIds = useMemo(
    () =>
      EDIT_STEP_IDS[stepIndex] === "wasteDetail" && !!documentNumber
        ? [...new Set(form.items.map((i) => i.wasteTypeId).filter(Boolean))]
        : [],
    [stepIndex, documentNumber, form],
  );

  const catalogQueries = useQueries({
    queries: requestedWasteTypeIds.map((wasteTypeId) => ({
      queryKey: ["waste-type-catalog", documentNumber, wasteTypeId],
      queryFn: () => loadWasteTypeCatalog(wasteTypeId),
      staleTime: 60_000,
    })),
  });

  const vehicleTypeId = form.vehicleTypeId;
  const vehicleTariffsQuery = useQuery({
    queryKey: [
      "tarifas-vehiculo-selectable",
      wasteRequest.clientId,
      vehicleTypeId,
    ],
    queryFn: () =>
      apiClient.get<SelectableTarifaVehiculo[]>(
        `/api/tarifas-vehiculo/selectable?vehicleTypeId=${encodeURIComponent(
          vehicleTypeId ?? "",
        )}${
          wasteRequest.clientId
            ? `&clientId=${encodeURIComponent(wasteRequest.clientId)}`
            : ""
        }`,
      ),
    enabled:
      EDIT_STEP_IDS[stepIndex] === "wasteDetail" &&
      form.requiresTransport &&
      !!vehicleTypeId,
    staleTime: 60_000,
  });

  const catalogsByWasteType = useMemo(() => {
    const keptItemPrices = new Map<
      string,
      { value: number; listValue: number }
    >();
    for (const item of wasteRequest.items) {
      if (
        item.tarifaResiduoId &&
        item.tariffValue !== null &&
        item.listTariffValue !== null
      ) {
        keptItemPrices.set(item.tarifaResiduoId, {
          value: item.tariffValue,
          listValue: item.listTariffValue,
        });
      }
    }
    const map: Record<string, WasteTypeCatalog> = {};
    requestedWasteTypeIds.forEach((id, index) => {
      const data = catalogQueries[index]?.data;
      if (data) {
        map[id] = {
          ...data,
          tariffs: data.tariffs.map((tariff) => ({
            ...tariff,
            ...keptItemPrices.get(tariff.id),
          })),
        };
      }
    });
    return map;
  }, [requestedWasteTypeIds, catalogQueries, wasteRequest.items]);

  const vehicleTariffs = useMemo(
    () =>
      (vehicleTariffsQuery.data ?? []).map((tariff) =>
        tariff.id === wasteRequest.tarifaVehiculoId &&
        wasteRequest.vehicleTariffValue !== null &&
        wasteRequest.listVehicleTariffValue !== null
          ? {
              ...tariff,
              value: wasteRequest.vehicleTariffValue,
              listValue: wasteRequest.listVehicleTariffValue,
            }
          : tariff,
      ),
    [
      vehicleTariffsQuery.data,
      wasteRequest.tarifaVehiculoId,
      wasteRequest.vehicleTariffValue,
      wasteRequest.listVehicleTariffValue,
    ],
  );

  const [openedUpdatedAt] = useState(() => wasteRequest.updatedAt);
  const update = useMutation({
    mutationFn: () =>
      apiClient.patch<WasteRequest>(`/api/waste-requests/${wasteRequestId}`, {
        ...form,
        expectedUpdatedAt: openedUpdatedAt,
        items: withDerivedDisposalSites(
          form.items,
          readCachedCatalogs(queryClient, documentNumber, form.items),
        ),
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: wasteRequestsQueryKey });
      await queryClient.invalidateQueries({
        queryKey: ["waste-request", wasteRequestId],
      });
      toast.success(`Solicitud ${result.folio} actualizada.`);
      onDone();
    },
  });

  if (!catalogs) {
    if (catalogsQuery.isError) {
      return (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            {(catalogsQuery.error as ApiError).message ??
              "No se pudieron cargar los catálogos de la solicitud."}
          </AlertDescription>
        </Alert>
      );
    }
    return <Skeleton className="h-96 w-full" />;
  }

  const { items: itemsWithDefaults, changed: itemsChanged } =
    applyCatalogDefaults(form.items, catalogsByWasteType);
  if (itemsChanged) {
    setForm((prev) => ({ ...prev, items: itemsWithDefaults }));
  }

  const stepIds = EDIT_STEP_IDS;
  const stepId = stepIds[stepIndex];
  const meta = stepMetaFor(stepId, wasteEnabled);
  const StepIcon = STEP_ICONS[stepId];
  const missing =
    stepId === "documents"
      ? []
      : getWasteRequestStepErrors(stepId, form, catalogs, {
          weighingEnabled,
          wasteEnabled,
        });
  const canAdvance = missing.length === 0;
  const isLastStep = stepIndex === stepIds.length - 1;

  const invalidSteps = stepIds
    .filter((id) => id !== "documents")
    .map((id) => ({
      id,
      errors: getWasteRequestStepErrors(id, form, catalogs, {
        weighingEnabled,
        wasteEnabled,
      }),
    }))
    .filter((entry) => entry.errors.length > 0);

  const steps: StepperStep[] = stepIds.map((id, index) => ({
    label: stepMetaFor(id, wasteEnabled).label,
    state:
      index < stepIndex
        ? "completed"
        : index === stepIndex
          ? "active"
          : "pending",
    onClick: () => {
      setShowValidation(false);
      setStepIndex(index);
    },
  }));

  const progress = Math.round(
    (stepIndex / Math.max(1, stepIds.length - 1)) * 100,
  );

  function handleNext() {
    if (!canAdvance) {
      setShowValidation(true);
      return;
    }
    setShowValidation(false);
    setStepIndex((i) => Math.min(i + 1, stepIds.length - 1));
  }

  function handleBack() {
    setShowValidation(false);
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  function handleSubmit() {
    const firstInvalid = invalidSteps[0];
    if (firstInvalid) {
      setShowValidation(true);
      setStepIndex(stepIds.indexOf(firstInvalid.id));
      return;
    }
    update.mutate();
  }

  const body = (
    <>
      {showValidation && missing.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            <div className="flex flex-col gap-1">
              <span>Revisa estos datos antes de continuar:</span>
              {missing.map((field) => (
                <span key={field}>- {field}</span>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {update.error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            {(update.error as ApiError).message ??
              "No se pudo actualizar la solicitud."}
          </AlertDescription>
        </Alert>
      )}

      <motion.div
        key={stepId}
        variants={fadeUp}
        initial="hidden"
        animate="visible"
      >
        {stepId === "requester" && (
          <RequesterStep
            form={form}
            setForm={setForm}
            catalogs={catalogs}
            precheck={null}
            isChecking={false}
            precheckError={null}
            generatorsPath={`/api/clients/${wasteRequest.clientId}/generators`}
            wasteEnabled={wasteEnabled}
          />
        )}
        {stepId === "documents" && (
          <WasteRequestEditDocuments
            wasteRequestId={wasteRequestId}
            canManage
          />
        )}
        {stepId === "wasteDetail" && (
          <WasteDetailStep
            form={form}
            setForm={setForm}
            catalogs={catalogs}
            tariffs={[]}
            weighingEnabled={weighingEnabled}
            wasteEnabled={wasteEnabled}
            vehicleTariffs={vehicleTariffs}
            catalogsByWasteType={catalogsByWasteType}
            isCatalogLoading={catalogQueries.some((q) => q.isPending)}
            fleet={{
              basePath: `/api/clients/${wasteRequest.clientId}/fleet`,
              catalogsPath: "/api/waste-requests/catalogs",
            }}
            catalogSource={{
              subjectKey: documentNumber,
              load: loadWasteTypeCatalog,
            }}
          />
        )}
        {stepId === "authorizations" && (
          <AuthorizationsStep
            form={form}
            setForm={setForm}
            catalogs={catalogs}
          />
        )}
      </motion.div>
    </>
  );

  const footer = (
    <div className="flex items-center justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onDone}>
        Cancelar
      </Button>
      {stepIndex > 0 && (
        <Button type="button" variant="outline" onClick={handleBack}>
          Atrás
        </Button>
      )}
      {isLastStep ? (
        <Button onClick={handleSubmit} disabled={update.isPending || !isOnline}>
          {update.isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
      ) : (
        <Button onClick={handleNext}>Siguiente</Button>
      )}
    </div>
  );

  const stepperBlock = (
    <div className="flex flex-col gap-2">
      <Stepper steps={steps} />
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${Math.max(4, progress)}%` }}
        />
      </div>
    </div>
  );

  if (chrome === "dialog") {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        {stepperBlock}
        <div className="flex min-w-0 flex-col gap-6">{body}</div>
        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          {footer}
        </div>
      </div>
    );
  }

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="visible">
      <Card className="overflow-clip">
        <CardHeader className="border-b border-border">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <StepIcon className="size-5" />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <CardTitle>{meta.title}</CardTitle>
              <CardDescription>{meta.description}</CardDescription>
            </div>
          </div>
          <div className="pt-3">{stepperBlock}</div>
        </CardHeader>
        <CardContent className="flex flex-col gap-6 pt-6">
          {body}
          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            {footer}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
