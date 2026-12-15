import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UpdateWasteRequestNotificationSettings } from '@repo/shared';
import { AlertCircle, Scale } from 'lucide-react';
import { usePermissions } from '../../../../lib/permissions';
import { QuoteSignableDocumentsCard } from '../components/QuoteSignableDocumentsCard';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { AppLayout } from '../../../../components/AppLayout';
import {
  WasteRequestCloseToleranceForm,
  wasteRequestCloseToleranceQueryKey,
} from '../components/WasteRequestCloseToleranceForm';
import { Button } from '../../../../components/ui/button';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { OfflineOrSkeleton } from '../../../../components/pwa/OfflineOrSkeleton';
import { useBusinessTerms } from '../../../../lib/business-terms';

export function WasteRequestSettingsPage() {
  const { can } = usePermissions();
  const terms = useBusinessTerms();
  const [toleranceOpen, setToleranceOpen] = useState(false);
  const canManageTolerance = can("wasteRequest", "manageNotificationSettings");
  const canManageDocuments =
    can("parameter", "update") || can("parameter", "create");

  const toleranceButton = (
    <Button variant="outline" onClick={() => setToleranceOpen(true)}>
      <Scale />
      Tolerancia de cierre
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
          headerActions={canManageTolerance ? toleranceButton : undefined}
        />
      )}
      {!canManageDocuments && canManageTolerance && (
        <div className="flex justify-end">{toleranceButton}</div>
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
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
      </DialogContent>
    </Dialog>
  );
}
