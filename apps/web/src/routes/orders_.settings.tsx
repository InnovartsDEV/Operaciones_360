import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { UpdateWasteRequestNotificationSettings } from "@repo/shared";
import { AlertCircle, Bell } from "lucide-react";
import { requirePermission } from "../lib/route-guards";
import { usePermissions } from "../lib/permissions";
import { QuoteSignableDocumentsCard } from "../components/QuoteSignableDocumentsCard";
import { apiClient, ApiError } from "../lib/api-client";
import { AppLayout } from "../components/AppLayout";
import {
  WasteRequestNotificationSettingsForm,
  wasteRequestNotificationSettingsQueryKey,
} from "../components/forms/WasteRequestNotificationSettingsForm";
import { Button } from "../components/ui/button";
import { Alert, AlertDescription } from "../components/ui/alert";
import { Skeleton } from "../components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { OfflineOrSkeleton } from "../components/pwa/OfflineOrSkeleton";
import { isBrowserOffline } from "../lib/offline";
import { useBusinessTerms } from "../lib/business-terms";

export const Route = createFileRoute("/orders_/settings")({
  beforeLoad: async ({ context }) => {
    if (isBrowserOffline()) throw redirect({ to: "/orders" });
    try {
      await requirePermission(
        context.queryClient,
        "wasteRequest",
        "manageNotificationSettings",
      );
    } catch {
      await requirePermission(context.queryClient, "parameter", "update");
    }
  },
  component: WasteRequestSettingsPage,
});

function WasteRequestSettingsPage() {
  const { can } = usePermissions();
  const terms = useBusinessTerms();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const canManageNotifications = can(
    "wasteRequest",
    "manageNotificationSettings",
  );
  const canManageDocuments =
    can("parameter", "update") || can("parameter", "create");

  const notifyButton = (
    <Button variant="outline" onClick={() => setNotificationsOpen(true)}>
      <Bell />
      Notificar al Cliente
    </Button>
  );

  return (
    <AppLayout
      breadcrumbs={[
        { label: "Inicio", to: "/organizations" },
        { label: terms.requests, to: "/orders" },
        { label: "Configuración" },
      ]}
    >
      {canManageDocuments && (
        <QuoteSignableDocumentsCard
          headerActions={canManageNotifications ? notifyButton : undefined}
        />
      )}
      {!canManageDocuments && canManageNotifications && (
        <div className="flex justify-end">{notifyButton}</div>
      )}
      {canManageNotifications && (
        <NotificationSettingsDialog
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
        />
      )}
    </AppLayout>
  );
}

function NotificationSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const {
    data: settings,
    isPending,
    error,
  } = useQuery({
    queryKey: wasteRequestNotificationSettingsQueryKey,
    queryFn: () =>
      apiClient.get<UpdateWasteRequestNotificationSettings>(
        "/api/waste-requests/notification-settings",
      ),
    enabled: open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Notificaciones de solicitudes</DialogTitle>
          <DialogDescription>
            Correos que reciben aviso cuando una solicitud queda bloqueada por
            un cliente nuevo, y avisos de avance (lista para cerrar, excedente,
            faltante) que llegan a comercial.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {(error as ApiError).message ??
                "No se pudieron cargar los correos."}
            </AlertDescription>
          </Alert>
        )}

        {isPending && (
          <OfflineOrSkeleton>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </OfflineOrSkeleton>
        )}

        {settings && (
          <WasteRequestNotificationSettingsForm settings={settings} />
        )}
      </DialogContent>
    </Dialog>
  );
}
