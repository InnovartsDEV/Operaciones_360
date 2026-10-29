import { createFileRoute } from '@tanstack/react-router';
import { FileBadge2 } from 'lucide-react';
import { ComingSoon } from '../../components/portal/ComingSoon';

export const Route = createFileRoute('/portal/certificados')({
    component: CertificatesPage,
});

function CertificatesPage() {
    return (
        <ComingSoon
            icon={FileBadge2}
            title="Certificados"
            description="Pronto podrás descargar los certificados de tus servicios desde aquí."
        />
    );
}