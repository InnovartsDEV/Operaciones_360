import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { AlertCircle, Mail, Scale } from 'lucide-react';
import { authClient } from '../../../../lib/auth-client';
import { usePermissions } from '../../../../lib/permissions';
import { QuoteSignableDocumentsCard } from '../components/QuoteSignableDocumentsCard';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AppLayout } from '../../../../components/AppLayout';
import {
  WasteRequestCloseToleranceForm,
  wasteRequestCloseToleranceQueryKey,
} from '../components/WasteRequestCloseToleranceForm';
import { WasteRequestNotificationEmailsForm } from '../components/WasteRequestNotificationEmailsForm';
import { Button } from '../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { useBusinessTerms } from '../../../../lib/business-terms';

const BIOGER_ORGANIZATION_SLUG = 'bioger';

export function WasteRequestSettingsPage() {
  const { can } = usePermissions();
  const terms = useBusinessTerms();
  const { data: activeOrganization } = authClient.useActiveOrganization();
  const [toleranceOpen, setToleranceOpen] = useState(false);
  const [emailsOpen, setEmailsOpen] = useState(false);
  const canManageTolerance = can("wasteRequest", "manageNotificationSettings");
  const canManageEmails = canManageTolerance && activeOrganization?.slug === BIOGER_ORGANIZATION_SLUG;
  const canManageDocuments =
    can("parameter", "update") || can("parameter", "create");

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {canManageEmails && (
        <Button variant="outline" onClick={() => setEmailsOpen(true)}>
          <Mail />
          Correos de aviso
        </Button>
      )}
      {canManageTolerance && (
        <Button variant="outline" onClick={() => setToleranceOpen(true)}>
          <Scale />
          Tolerancia de cierre
        </Button>
      )}
    </div>
  );
  const hasActions = canManageTolerance || canManageEmails;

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
          headerActions={hasActions ? actions : undefined}
        />
      )}
      {!canManageDocuments && hasActions && (
        <div className="flex justify-end">{actions}</div>
      )}
      {canManageEmails && (
        <NotificationEmailsDialog
          open={emailsOpen}
          onOpenChange={setEmailsOpen}
        />
      )}
      {canManageTolerance && (
        <CloseToleranceDialog
          open={toleranceOpen}
          onOpenChange={setToleranceOpen}
        />
      )}
    </AppLayout>
  );
}

function NotificationEmailsDialog({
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
    queryKey: wasteRequestCloseToleranceQueryKey,
    queryFn: () =>
      apiClient.get<UpdateWasteRequestNotificationSettings>(
        "/api/orders/notification-settings",
      ),
    enabled: open,
  });

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent size="form">
        <DialogHeader>
          <DialogTitle>Correos de aviso</DialogTitle>
          <DialogDescription>
            Correos que reciben avisos de solicitudes bloqueadas, cartera
            retenida, cotizaciones aceptadas o rechazadas y avance de
            solicitudes.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {(error as ApiError).message ?? "No se pudieron cargar los correos."}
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

        {settings && <WasteRequestNotificationEmailsForm settings={settings} />}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function CloseToleranceDialog({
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
    queryKey: wasteRequestCloseToleranceQueryKey,
    queryFn: () =>
      apiClient.get<UpdateWasteRequestNotificationSettings>(
        "/api/orders/notification-settings",
      ),
    enabled: open,
  });

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent size="form">
        <DialogHeader>
          <DialogTitle>Tolerancia para sugerir cierre</DialogTitle>
          <DialogDescription>
            Porcentaje de avance llevado frente a lo solicitado con el que se
            sugiere cerrar una solicitud.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              {(error as ApiError).message ??
                "No se pudo cargar la tolerancia de cierre."}
            </AlertDescription>
          </Alert>
        )}

        {isPending && (
          <OfflineOrSkeleton>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-20 w-full" />
            </div>
          </OfflineOrSkeleton>
        )}

        {settings && (
          <WasteRequestCloseToleranceForm settings={settings} />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
