import { z } from "zod";
import { WEEKDAY_CODES } from "./fixed-route";
import {
  clientDeliveryVehiclesSchema,
  clientDeliveryWindowVehiclesSchema,
  refineDistinctDeliverySlots,
} from "./client-fleet";
import {
  deliveryWindowRangeFieldsSchema,
  refineDeliveryWindowRange,
} from "./delivery-window";

export const DELIVERY_PROPOSAL_KINDS = [
  "ENTREGA_SOLICITUD",
  "ENTREGA_ADICIONAL",
  "ENTREGA_RECURRENTE",
] as const;
export type DeliveryProposalKind = (typeof DELIVERY_PROPOSAL_KINDS)[number];

export const DELIVERY_PROPOSAL_STATUSES = [
  "PENDIENTE",
  "APROBADA",
  "RECHAZADA",
  "CANCELADA",
] as const;
export type DeliveryProposalStatus =
  (typeof DELIVERY_PROPOSAL_STATUSES)[number];

export const DELIVERY_PROPOSAL_KIND_LABELS: Record<
  DeliveryProposalKind,
  string
> = {
  ENTREGA_SOLICITUD: "Entrega de solicitud",
  ENTREGA_ADICIONAL: "Entrega única",
  ENTREGA_RECURRENTE: "Entregas recurrentes",
};

export const DELIVERY_PROPOSAL_STATUS_LABELS: Record<
  DeliveryProposalStatus,
  string
> = {
  PENDIENTE: "Pendiente",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
};

export const DELIVERY_PROPOSAL_MAX_TRIPS = 20;
export const DELIVERY_PROPOSAL_FOLIO_PREFIX = "PRG-";
export const DELIVERY_PROPOSAL_ALREADY_REVIEWED_MESSAGE =
  "Esta programación ya fue revisada.";
export const DELIVERY_PROPOSAL_PENDING_EXISTS_MESSAGE =
  "Ya tienes una programación en revisión para esta entrega.";
export const DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE =
  "El servicio ya no se puede cambiar.";
export const deliveryProposalSentMessage = (organizationName: string) =>
  `Enviamos tu entrega a ${organizationName} para aprobación.`;
export const DELIVERY_PROPOSAL_AWAITING_SIESA_MESSAGE =
  "El cliente aún no está creado en Siesa. Aprueba la entrega cuando la sincronización pase la solicitud a pendiente de programación.";
export const DELIVERY_PROPOSAL_HISTORY_DAYS = 90;

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (AAAA-MM-DD).");
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:mm).");
const observationsSchema = z.string().trim().max(1000).nullish();

export const deliveryProposalTripWasteSchema = z.object({
  wasteTypeId: z.string().min(1),
  quantity: z.number().positive("La cantidad debe ser mayor que 0.").nullish(),
  measurementUnitId: z.string().min(1).nullish(),
});
export type DeliveryProposalTripWasteInput = z.infer<
  typeof deliveryProposalTripWasteSchema
>;

export const deliveryProposalTripSchema = z.object({
  vehicleId: z.string().min(1, "Selecciona el vehículo."),
  driverId: z.string().min(1, "Selecciona el conductor."),
  date: dateOnlySchema.nullish(),
  time: timeSchema,
  wastes: z
    .array(deliveryProposalTripWasteSchema)
    .min(1, "Agrega al menos un residuo.")
    .max(50)
    .refine(
      (wastes) =>
        new Set(wastes.map((w) => w.wasteTypeId)).size === wastes.length,
      {
        message: "Hay residuos repetidos.",
      },
    ),
});
export type DeliveryProposalTripInput = z.infer<
  typeof deliveryProposalTripSchema
>;

export const createDeliveryProposalSchema = z
  .object({
    kind: z.enum(DELIVERY_PROPOSAL_KINDS),
    wasteRequestId: z.string().min(1),
    trips: z
      .array(deliveryProposalTripSchema)
      .min(1, "Agrega un vehículo.")
      .max(
        DELIVERY_PROPOSAL_MAX_TRIPS,
        `Máximo ${DELIVERY_PROPOSAL_MAX_TRIPS} vehículos por programación.`,
      ),
    recurringWeekdays: z.array(z.enum(WEEKDAY_CODES)).optional(),
    recurringFrom: dateOnlySchema.nullish(),
    recurringTo: dateOnlySchema.nullish(),
    replacesScheduledServiceId: z.string().min(1).nullish(),
    replacesFixedRouteId: z.string().min(1).nullish(),
    observations: observationsSchema,
  })
  .superRefine((data, ctx) => {
    refineDistinctDeliverySlots(data.trips, ctx, "trips");
    const singleVehicle =
      data.kind === "ENTREGA_RECURRENTE" ||
      !!data.replacesScheduledServiceId ||
      !!data.replacesFixedRouteId;
    if (singleVehicle && data.trips.length !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Las entregas recurrentes y los cambios llevan un solo vehículo.",
        path: ["trips"],
      });
    }
    if (data.replacesScheduledServiceId && data.replacesFixedRouteId) {
      ctx.addIssue({
        code: "custom",
        message: "Indica solo un servicio o una ruta a reemplazar.",
        path: ["replacesFixedRouteId"],
      });
    }
    if (data.kind === "ENTREGA_RECURRENTE") {
      if (!data.recurringWeekdays || data.recurringWeekdays.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Selecciona al menos un día.",
          path: ["recurringWeekdays"],
        });
      }
      if (!data.recurringFrom || !data.recurringTo) {
        ctx.addIssue({
          code: "custom",
          message: "Indica la vigencia.",
          path: ["recurringFrom"],
        });
      } else if (data.recurringTo < data.recurringFrom) {
        ctx.addIssue({
          code: "custom",
          message: "La fecha de fin no puede ser anterior a la de inicio.",
          path: ["recurringTo"],
        });
      }
      if (data.replacesScheduledServiceId) {
        ctx.addIssue({
          code: "custom",
          message: "Una entrega recurrente solo reemplaza rutas.",
          path: ["replacesScheduledServiceId"],
        });
      }
    } else {
      if (data.replacesFixedRouteId) {
        ctx.addIssue({
          code: "custom",
          message: "Solo una entrega recurrente reemplaza rutas.",
          path: ["replacesFixedRouteId"],
        });
      }
      data.trips.forEach((trip, index) => {
        if (!trip.date) {
          ctx.addIssue({
            code: "custom",
            message: "Selecciona la fecha.",
            path: ["trips", index, "date"],
          });
        }
      });
    }
    if (data.kind !== "ENTREGA_SOLICITUD") {
      data.trips.forEach((trip, tripIndex) => {
        trip.wastes.forEach((waste, wasteIndex) => {
          if (waste.quantity == null || !waste.measurementUnitId) {
            ctx.addIssue({
              code: "custom",
              message: "Indica cantidad y unidad de medida.",
              path: ["trips", tripIndex, "wastes", wasteIndex, "quantity"],
            });
          }
        });
      });
    }
  });
export type CreateDeliveryProposal = z.infer<
  typeof createDeliveryProposalSchema
>;

export const proposeRequestDeliverySchema = z
  .object({
    vehicles: clientDeliveryVehiclesSchema,
    observations: observationsSchema,
  })
  .superRefine((data, ctx) =>
    refineDistinctDeliverySlots(data.vehicles, ctx, "vehicles"),
  );
export type ProposeRequestDelivery = z.infer<
  typeof proposeRequestDeliverySchema
>;

export const proposeRequestDeliveryWindowSchema = z.object({
  vehicles: clientDeliveryWindowVehiclesSchema,
  observations: observationsSchema,
});
export type ProposeRequestDeliveryWindow = z.infer<
  typeof proposeRequestDeliveryWindowSchema
>;

export const requestDeliveryWindowChangeSchema = deliveryWindowRangeFieldsSchema
  .extend({
    replacesDeliveryWindowId: z.string().min(1),
    observations: observationsSchema,
  })
  .superRefine((data, ctx) => refineDeliveryWindowRange(data, ctx));
export type RequestDeliveryWindowChange = z.infer<
  typeof requestDeliveryWindowChangeSchema
>;

export const createDeliveryReplacementSchema = z
  .object({
    replacesScheduledServiceId: z.string().min(1).nullish(),
    replacesFixedRouteId: z.string().min(1).nullish(),
    vehicleId: z.string().min(1, "Selecciona el vehículo."),
    driverId: z.string().min(1, "Selecciona el conductor."),
    date: dateOnlySchema.nullish(),
    time: timeSchema,
    weekdays: z.array(z.enum(WEEKDAY_CODES)).optional(),
    startDate: dateOnlySchema.nullish(),
    endDate: dateOnlySchema.nullish(),
    observations: observationsSchema,
  })
  .superRefine((data, ctx) => {
    const targets = [
      data.replacesScheduledServiceId,
      data.replacesFixedRouteId,
    ].filter(Boolean).length;
    if (targets !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Indica el servicio o la ruta a cambiar.",
        path: ["replacesScheduledServiceId"],
      });
      return;
    }
    if (data.replacesScheduledServiceId && !data.date) {
      ctx.addIssue({
        code: "custom",
        message: "Selecciona la fecha.",
        path: ["date"],
      });
    }
    if (data.replacesFixedRouteId) {
      if (!data.weekdays || data.weekdays.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Selecciona al menos un día.",
          path: ["weekdays"],
        });
      }
      if (!data.startDate || !data.endDate) {
        ctx.addIssue({
          code: "custom",
          message: "Indica la vigencia.",
          path: ["startDate"],
        });
      } else if (data.endDate < data.startDate) {
        ctx.addIssue({
          code: "custom",
          message: "La fecha de fin no puede ser anterior a la de inicio.",
          path: ["endDate"],
        });
      }
    }
  });
export type CreateDeliveryReplacement = z.infer<
  typeof createDeliveryReplacementSchema
>;

export const approveDeliveryProposalTripSchema = z.object({
  position: z.number().int().min(1),
  vehicleId: z.string().min(1).optional(),
  driverId: z.string().min(1).optional(),
  date: dateOnlySchema.optional(),
  time: timeSchema.optional(),
  windowEndDate: dateOnlySchema.optional(),
  windowEndTime: timeSchema.optional(),
});
export type ApproveDeliveryProposalTrip = z.infer<
  typeof approveDeliveryProposalTripSchema
>;

export const approveDeliveryProposalSchema = z
  .object({
    trips: z
      .array(approveDeliveryProposalTripSchema)
      .max(DELIVERY_PROPOSAL_MAX_TRIPS)
      .refine(
        (trips) => new Set(trips.map((t) => t.position)).size === trips.length,
        { message: "Hay vehículos repetidos." },
      )
      .optional(),
    weekdays: z
      .array(z.enum(WEEKDAY_CODES))
      .min(1, "Selecciona al menos un día.")
      .optional(),
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: "La fecha de fin no puede ser anterior a la de inicio.",
      path: ["endDate"],
    },
  );
export type ApproveDeliveryProposal = z.infer<
  typeof approveDeliveryProposalSchema
>;

export const rejectDeliveryProposalSchema = z.object({
  reason: z.string().trim().min(1, "Escribe el motivo del rechazo.").max(1000),
});
export type RejectDeliveryProposal = z.infer<
  typeof rejectDeliveryProposalSchema
>;

export const cancelDeliveryProposalSchema = z.object({
  reason: z.string().trim().max(500).nullish(),
});
export type CancelDeliveryProposal = z.infer<
  typeof cancelDeliveryProposalSchema
>;

export const DELIVERY_PROPOSAL_LIST_TABS = ["pending", "history"] as const;
export type DeliveryProposalListTab =
  (typeof DELIVERY_PROPOSAL_LIST_TABS)[number];

export const DELIVERY_PROPOSAL_SORTS = ["newest", "oldest"] as const;
export type DeliveryProposalSort = (typeof DELIVERY_PROPOSAL_SORTS)[number];

export const listDeliveryProposalsQuerySchema = z.object({
  tab: z.enum(DELIVERY_PROPOSAL_LIST_TABS).default("pending"),
  status: z.enum(DELIVERY_PROPOSAL_STATUSES).optional(),
  kind: z.enum(DELIVERY_PROPOSAL_KINDS).optional(),
  clientId: z.string().min(1).optional(),
  wasteRequestId: z.string().min(1).optional(),
  search: z.string().trim().max(100).optional(),
  onlyReplacements: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sort: z.enum(DELIVERY_PROPOSAL_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListDeliveryProposalsQuery = z.infer<
  typeof listDeliveryProposalsQuerySchema
>;
