import { FileBadge2 } from 'lucide-react';
import { ComingSoon } from '../components/ComingSoon';

export function CertificatesPage() {
    return (
        <ComingSoon
            icon={FileBadge2}
            title="Certificados"
            description="Pronto podrás descargar los certificados de tus servicios desde aquí."
        />
    );
}
