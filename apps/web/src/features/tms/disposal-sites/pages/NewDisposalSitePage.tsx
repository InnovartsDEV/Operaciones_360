import { useNavigate } from '@tanstack/react-router';
import { useBusinessTerms } from '../../../../lib/business-terms';
import { AppLayout } from '../../../../components/AppLayout';
import { DisposalSiteForm } from '../components/DisposalSiteForm';

export function NewDisposalSitePage() {
    const navigate = useNavigate();
    const terms = useBusinessTerms();

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: terms.sitesTitle, to: '/disposal-sites' },
                { label: terms.wasteEnabled ? 'Crear sitio' : 'Crear lugar' },
            ]}
        >
            <header className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">Crear {terms.site}</h1>
                <p className="text-sm text-muted-foreground">
                    Completa los datos para crear un {terms.site}{terms.wasteEnabled && ' final'}.
                </p>
            </header>

            <DisposalSiteForm onDone={() => navigate({ to: '/disposal-sites' })} />
        </AppLayout>
    );
}
