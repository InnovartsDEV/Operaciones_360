import { createFileRoute } from '@tanstack/react-router';
import { CertificatesPage } from '../../features/pom/customer-portal/pages/CertificatesPage';

export const Route = createFileRoute('/portal/certificados')({
    component: CertificatesPage,
});
