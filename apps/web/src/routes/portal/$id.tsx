import { createFileRoute } from '@tanstack/react-router';
import { PortalDetailPage } from '../../features/pom/customer-portal/pages/PortalDetailPage';

export const Route = createFileRoute("/portal/$id")({
  component: PortalDetailPage,
});
