import { createFileRoute, redirect } from '@tanstack/react-router';
import { requirePermission } from '../lib/route-guards';
import { isBrowserOffline } from '../lib/offline';
import { WasteRequestSettingsPage } from '../features/pom/orders/pages/WasteRequestSettingsPage';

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
