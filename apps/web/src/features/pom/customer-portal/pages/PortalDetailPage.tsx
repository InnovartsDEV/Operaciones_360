import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deliveryProposalSentMessage, type ClientDeliveryWindowPlan, type ClientPortalWasteRequest, type ClientRespondWasteRequest, type AxleConfiguration, type Parameter, type QuoteAuthorizationDocuments, type WasteRequest, type WasteRequestDocument, quoteTotalWithVat, formatVatRate } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { portalCurrency } from '../../../../lib/portal';
import { formatDateOnly } from '../../../../lib/date-only';
import { useIsPortalDesktop } from '../../../../hooks/use-media-query';
import { PortalDetailDesktop } from '../components/PortalDetailDesktop';
import { PortalDetailMobile } from '../components/PortalDetailMobile';
import type { LabeledRow } from '../lib/portal-status';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../../../../components/ui/alert-dialog';
import { Skeleton } from '../../../../components/ui/skeleton';
import { PortalAcceptDeliveryDialog } from '../components/PortalAcceptDeliveryDialog';
import { PortalDeliveryWindowsCard } from '../components/PortalDeliveryWindowsCard';
import { Button } from '../../../../components/ui/button';
import { deliveryProposalStatusLabel } from '../../orders/lib/delivery-proposal';
import { useOrganizationName } from '../../../../lib/organization-name';
import { getRouteApi } from '@tanstack/react-router';
import { usePortalTerms } from '../lib/portal-terms';

const routeApi = getRouteApi('/portal/$id');

type Catalogs = {
  measurementUnit: Parameter[];
  pickupFrequency: Parameter[];
  vehicleType: Parameter[];
  axleConfiguration?: AxleConfiguration[];
  approvalDocument: Parameter[];
};

const PAYMENT_TERMS_LABEL: Record<WasteRequest["paymentTerms"], string> = {
  CONTADO: "Anticipado",
  CREDITO: "Crédito",
};



export function PortalDetailPage() {
    const terms = usePortalTerms();
  const organizationName = useOrganizationName();
  const { id } = routeApi.useParams();
  const queryClient = useQueryClient();
  const isDesktop = useIsPortalDesktop();

  const requestQueryKey = ["client-portal-waste-request", id];

  const { data: wasteRequest, error } = useQuery({
    queryKey: requestQueryKey,
    queryFn: () =>
      apiClient.get<ClientPortalWasteRequest>(
        `/api/customer-portal/waste-requests/${id}`,
      ),
  });

  const { data: documents } = useQuery({
    queryKey: ["client-portal-waste-request-documents", id],
    queryFn: () =>
      apiClient.get<WasteRequestDocument[]>(
        `/api/customer-portal/waste-requests/${id}/documents`,
      ),
    enabled: !!wasteRequest,
  });

  const { data: catalogs } = useQuery({
    queryKey: ["client-portal-waste-request-catalogs", id],
    queryFn: () =>
      apiClient.get<Catalogs>(
        `/api/customer-portal/waste-requests/${id}/catalogs`,
      ),
    enabled: !!wasteRequest,
  });

  const awaitingQuoteResponse =
    wasteRequest?.status === "COTIZADA" && !wasteRequest.quoteRespondedAt;

  const { data: quoteDocuments, isError: quoteDocumentsFailed } = useQuery({
    queryKey: ["client-portal-quote-documents", id],
    queryFn: () =>
      apiClient.get<QuoteAuthorizationDocuments>(
        `/api/customer-portal/waste-requests/${id}/quote-documents`,
      ),
    enabled: awaitingQuoteResponse,
  });

  const [uploadingKind, setUploadingKind] = useState<string | null>(null);
  const [confirmingAccept, setConfirmingAccept] = useState(false);

  const uploadQuoteDocument = useMutation({
    mutationFn: ({
      documentKind,
      file,
    }: {
      documentKind: string;
      file: File;
    }) => {
      const formData = new FormData();
      formData.append("documentKind", documentKind);
      formData.append("file", file);
      return apiClient.postForm<WasteRequestDocument>(
        `/api/customer-portal/waste-requests/${id}/documents`,
        formData,
      );
    },
    onMutate: ({ documentKind }) => setUploadingKind(documentKind),
    onError: (err) =>
      toast.error(
        (err as ApiError).message ?? "No se pudo cargar el documento.",
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["client-portal-quote-documents", id],
      });
      await queryClient.invalidateQueries({
        queryKey: ["client-portal-waste-request-documents", id],
      });
    },
    onSettled: () => setUploadingKind(null),
  });

  const respond = useMutation({
    mutationFn: (body: ClientRespondWasteRequest) =>
      apiClient.post<WasteRequest>(
        `/api/customer-portal/waste-requests/${id}/respond`,
        body,
      ),
    onSuccess: async () => {
      toast.success("Respuesta registrada.");
      await queryClient.invalidateQueries({ queryKey: requestQueryKey });
      await queryClient.invalidateQueries({
        queryKey: ["client-portal-waste-requests"],
      });
    },
    onError: (err) =>
      toast.error(
        (err as ApiError).message ?? "No se pudo registrar la respuesta.",
      ),
  });

  const [proposingDelivery, setProposingDelivery] = useState(false);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const proposeDelivery = useMutation({
    mutationFn: (body: ClientDeliveryWindowPlan) =>
      apiClient.post(
        `/api/customer-portal/waste-requests/${id}/delivery-proposal`,
        body,
      ),
    onSuccess: async () => {
      toast.success(deliveryProposalSentMessage(organizationName));
      setProposingDelivery(false);
      setAddingVehicle(false);
      await queryClient.invalidateQueries({ queryKey: requestQueryKey });
    },
    onError: (err) =>
      toast.error((err as ApiError).message ?? "No se pudo enviar la entrega."),
  });

  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            {(error as ApiError).message ?? "No se pudo cargar la solicitud."}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!wasteRequest) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    );
  }

  const catalogName = (
    list: { id: string; name: string }[] | undefined,
    parameterId: string | null,
  ) =>
    parameterId
      ? (list?.find((p) => p.id === parameterId)?.name ?? null)
      : null;

  const keepFilled = (
    rows: { label: string; value: string | null }[],
  ): LabeledRow[] => rows.filter((row): row is LabeledRow => !!row.value);

  const itemRows: LabeledRow[] = wasteRequest.items.map((item) => ({
    label: item.wasteType?.name ?? terms.itemTitle,
    value: `${item.approximateQuantity} ${
      catalogName(catalogs?.measurementUnit, item.measurementUnitId) ?? ""
    }`.trim(),
  }));

  const deliveryProposal = wasteRequest.deliveryProposal ?? null;
  const proposalTrips = [...(deliveryProposal?.trips ?? [])].sort((a, b) =>
    `${a.proposedDate ?? ""} ${a.proposedTime ?? ""}`.localeCompare(
      `${b.proposedDate ?? ""} ${b.proposedTime ?? ""}`,
    ),
  );
  const firstProposalTrip = proposalTrips[0];
  const deliveryWindows = wasteRequest.deliveryWindows ?? [];
  const windowServiceIds = new Set(
    deliveryWindows.flatMap((window) =>
      window.entries.map((entry) => entry.scheduledServiceId),
    ),
  );
  const activeServices = wasteRequest.services.filter(
    (service) =>
      service.status !== "CANCELADO" && !windowServiceIds.has(service.id),
  );
  const vehicleRows: LabeledRow[] =
    activeServices.length > 0
      ? activeServices.map((service) => ({
          label: `Vehículo ${service.requestSequence ?? ""}`.trim(),
          value: [
            formatDateOnly(service.serviceDate),
            service.pickupTime,
            service.vehiclePlate,
            service.driverName,
          ]
            .filter(Boolean)
            .join(" · "),
        }))
      : proposalTrips.map((trip, index) => ({
          label: `Vehículo ${index + 1}`,
          value:
            [
              trip.date ? formatDateOnly(trip.date) : null,
              trip.time,
              trip.vehiclePlate,
              trip.driverName,
            ]
              .filter(Boolean)
              .join(" · ") || "—",
        }));
  const awaitingDelivery =
    !wasteRequest.requiresTransport &&
    (((wasteRequest.status === "PROGRAMADA" ||
      wasteRequest.status === "EN_EJECUCION") &&
      wasteRequest.pendienteDeProgramacion) ||
      wasteRequest.status === "PENDIENTE_CREACION_SIESA");
  const canProposeAgain =
    awaitingDelivery && deliveryProposal?.status === "RECHAZADA";
  const canProposeFirst =
    awaitingDelivery &&
    (!deliveryProposal ||
      deliveryProposal.status === "CANCELADA" ||
      deliveryProposal.status === "APROBADA");
  const proposalInReview =
    !wasteRequest.requiresTransport && deliveryProposal?.status === "PENDIENTE";
  const proposalInReviewWhen = [
    firstProposalTrip?.proposedDate
      ? formatDateOnly(firstProposalTrip.proposedDate)
      : null,
    firstProposalTrip?.proposedTime
      ? `a las ${firstProposalTrip.proposedTime}`
      : null,
    proposalTrips.length > 1 ? `(${proposalTrips.length} vehículos)` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const deliveryRows: LabeledRow[] = keepFilled([
    {
      label: "Programación",
      value: deliveryProposal
        ? `${deliveryProposal.folio} · ${deliveryProposalStatusLabel(deliveryProposal)}`
        : null,
    },
    {
      label: "Motivo",
      value:
        deliveryProposal?.status === "RECHAZADA"
          ? deliveryProposal.rejectionReason
          : null,
    },
    {
      label: "Fecha estimada",
      value:
        vehicleRows.length === 0 &&
        deliveryWindows.length === 0 &&
        wasteRequest.deliveryDate
          ? formatDateOnly(wasteRequest.deliveryDate)
          : null,
    },
    ...vehicleRows,
    {
      label: "Vehículos elegidos",
      value:
        (wasteRequest.deliveryVehicles ?? [])
          .map((vehicle) => vehicle.plate)
          .join(", ") || null,
    },
  ]);

  const pickupRows: LabeledRow[] = !wasteRequest.requiresTransport
    ? deliveryRows.length > 0
      ? deliveryRows
      : [{ label: "Entrega", value: "Se programará al aceptar la cotización." }]
    : [
        {
          label: "Frecuencia",
          value:
            catalogName(
              catalogs?.pickupFrequency,
              wasteRequest.pickupFrequencyId,
            ) ?? "—",
        },
        {
          label: "Ciudad",
          value:
            [wasteRequest.pickupCity, wasteRequest.pickupDepartment]
              .filter(Boolean)
              .join(", ") || "—",
        },
        { label: "Dirección", value: wasteRequest.pickupAddress ?? "—" },
        ...vehicleRows,
      ];

  const quoteRows = keepFilled([
    {
      label: "Forma de pago",
      value: PAYMENT_TERMS_LABEL[wasteRequest.paymentTerms],
    },
    {
      label: "Vehículo",
      value: catalogName(catalogs?.vehicleType, wasteRequest.vehicleTypeId),
    },
    {
      label: "Viajes",
      value:
        wasteRequest.tripsCount !== null
          ? String(wasteRequest.tripsCount)
          : null,
    },
    ...wasteRequest.items.map((item) => ({
      label: `${terms.wasteEnabled ? 'Disposición' : 'Valor'} · ${item.wasteType?.name ?? terms.itemTitle}${
        item.listTariffValue != null &&
        item.tariffValue != null &&
        item.listTariffValue !== item.tariffValue
          ? " (precio negociado)"
          : ""
      }`,
      value:
        item.lineValue != null ? portalCurrency.format(item.lineValue) : null,
    })),
    {
      label: "Transporte",
      value:
        wasteRequest.transportValue != null
          ? portalCurrency.format(wasteRequest.transportValue)
          : null,
    },
    {
      label: "Total tarifa",
      value:
        wasteRequest.tariffValue !== null &&
        wasteRequest.tariffValue !== wasteRequest.quotedValue
          ? portalCurrency.format(wasteRequest.tariffValue)
          : null,
    },
    {
      label: "Ajuste comercial",
      value:
        wasteRequest.tariffValue !== null &&
        wasteRequest.quotedValue !== null &&
        wasteRequest.tariffValue !== wasteRequest.quotedValue
          ? portalCurrency.format(
              Math.round(
                (wasteRequest.quotedValue - wasteRequest.tariffValue) * 100,
              ) / 100,
            )
          : null,
    },
    {
      label: "Subtotal (antes de IVA)",
      value:
        wasteRequest.quoteVatValue != null && wasteRequest.quotedValue !== null
          ? portalCurrency.format(wasteRequest.quotedValue)
          : null,
    },
    {
      label:
        wasteRequest.quoteVatRate != null
          ? `IVA (${formatVatRate(wasteRequest.quoteVatRate)}%)`
          : "IVA",
      value:
        wasteRequest.quoteVatValue != null
          ? portalCurrency.format(wasteRequest.quoteVatValue)
          : null,
    },
  ]);

  const approvalDocuments = (catalogs?.approvalDocument ?? [])
    .map((p) => ({
      label: p.name,
      url:
        typeof p.attributes?.url === "string"
          ? (p.attributes.url as string)
          : null,
    }))
    .filter((d): d is { label: string; url: string } => !!d.url);

  const missingDocumentNames = (
    quoteDocuments?.missingQuoteDocumentCodes ?? []
  ).map(
    (code) =>
      quoteDocuments?.quoteDocumentCatalog.find((doc) => doc.code === code)
        ?.name ?? code,
  );
  const acceptBlockedNotice = !awaitingQuoteResponse
    ? null
    : quoteDocumentsFailed
      ? "No se pudieron cargar los documentos requeridos. Recarga la página."
      : !quoteDocuments
        ? "Cargando documentos requeridos…"
        : missingDocumentNames.length > 0
          ? `Carga los documentos requeridos para autorizar: ${missingDocumentNames.join(", ")}.`
          : null;

  const viewProps = {
    wasteRequest,
    serviceDetails: wasteRequest.serviceDetails,
    documents,
    approvalDocuments,
    itemRows,
    pickupRows,
    deliveryWindowsSlot: (
      <PortalDeliveryWindowsCard
        wasteRequest={wasteRequest}
        requestedKg={wasteRequest.progress?.requestedKg ?? null}
        onAddVehicle={() => setAddingVehicle(true)}
      />
    ),
    quoteRows,
    quoteDocuments: awaitingQuoteResponse ? quoteDocuments : undefined,
    uploadingQuoteDocumentKind: uploadingKind,
    onUploadQuoteDocument: (documentKind: string, file: File) =>
      uploadQuoteDocument.mutate({ documentKind, file }),
    acceptBlockedNotice,
    responding: respond.isPending,
    onAccept: () => setConfirmingAccept(true),
    onReject: (reason: string, onDone: () => void) =>
      respond.mutate(
        { decision: "RECHAZADA_CLIENTE", reason },
        { onSuccess: onDone },
      ),
  };

  return (
    <>
      {canProposeAgain && (
        <Alert variant="destructive" className="mx-auto mb-4 w-full items-center *:[svg]:row-span-1 *:[svg]:translate-y-0">
          <AlertCircle />
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {organizationName} no aprobó la entrega:{" "}
              {deliveryProposal?.rejectionReason ?? "sin motivo indicado"}.
            </span>
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => setProposingDelivery(true)}
            >
              Solicitar entrega
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {canProposeFirst && (
        <Alert className="mx-auto mb-4 w-full items-center *:[svg]:row-span-1 *:[svg]:translate-y-0">
          <AlertCircle />

          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {deliveryWindows.length > 0
                ? `Tu franja de ingreso terminó y aún faltan ${terms.items} por entregar. Programa una nueva franja.`
                : `Indícanos los vehículos, fechas y conductores de tu ${terms.wasteEnabled ? 'entrega en planta' : 'entrega'}.`}
            </span>
            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => setProposingDelivery(true)}
            >
              Solicitar entrega
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {proposalInReview && (
        <Alert className="mx-auto mb-4 w-full">
          <AlertCircle />
          <AlertDescription>
            Enviaste tu solicitud de entrega {deliveryProposal?.folio}
            {proposalInReviewWhen ? ` para el ${proposalInReviewWhen}` : ""}.
            {organizationName} la está revisando.
            {wasteRequest.status === "PENDIENTE_CREACION_SIESA" &&
              " La aprobaremos cuando terminemos de crear tu cuenta."}
          </AlertDescription>
        </Alert>
      )}
      {isDesktop ? (
        <PortalDetailDesktop {...viewProps} />
      ) : (
        <PortalDetailMobile {...viewProps} />
      )}
      {(canProposeAgain || canProposeFirst) && (
        <PortalAcceptDeliveryDialog
          key={proposingDelivery ? "propose-open" : "propose-closed"}
          mode="propose"
          open={proposingDelivery}
          onOpenChange={setProposingDelivery}
          wasteRequest={wasteRequest}
          submitting={proposeDelivery.isPending}
          onConfirm={(delivery) => proposeDelivery.mutate(delivery)}
        />
      )}
      {wasteRequest.canAddDeliveryVehicle && (
        <PortalAcceptDeliveryDialog
          key={addingVehicle ? "add-open" : "add-closed"}
          mode="add"
          open={addingVehicle}
          onOpenChange={setAddingVehicle}
          wasteRequest={wasteRequest}
          submitting={proposeDelivery.isPending}
          onConfirm={(delivery) => proposeDelivery.mutate(delivery)}
        />
      )}
      {!wasteRequest.requiresTransport && (
        <PortalAcceptDeliveryDialog
          key={confirmingAccept ? "open" : "closed"}
          open={confirmingAccept}
          onOpenChange={setConfirmingAccept}
          wasteRequest={wasteRequest}
          submitting={respond.isPending}
          onConfirm={(delivery) =>
            respond.mutate(
              { decision: "ACEPTADA_CLIENTE", delivery },
              { onSuccess: () => setConfirmingAccept(false) },
            )
          }
        />
      )}
      <AlertDialog
        open={confirmingAccept && wasteRequest.requiresTransport}
        onOpenChange={setConfirmingAccept}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Aceptar la cotización?</AlertDialogTitle>
            <AlertDialogDescription>
              Vas a aceptar la cotización de la solicitud {wasteRequest.folio}
              {wasteRequest.quotedValue !== null
                ? ` por ${portalCurrency.format(quoteTotalWithVat(wasteRequest) ?? wasteRequest.quotedValue)}${wasteRequest.quoteVatValue != null ? " (IVA incluido)" : ""}`
                : ""}
              . Una vez aceptada no podrás cambiar tu respuesta.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={respond.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={respond.isPending || acceptBlockedNotice !== null}
              onClick={() => respond.mutate({ decision: "ACEPTADA_CLIENTE" })}
            >
              Sí, aceptar cotización
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
