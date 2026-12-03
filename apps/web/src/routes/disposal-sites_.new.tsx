import { createFileRoute, useNavigate, redirect } from '@tanstack/react-router';
import { Factory } from 'lucide-react';
import { requirePermission } from '../lib/route-guards';
import { useBusinessTerms } from '../lib/business-terms';
import { AppLayout } from '../components/AppLayout';
import { DisposalSiteForm } from '../components/forms/DisposalSiteForm';
import { isBrowserOffline } from '../lib/offline';

export const Route = createFileRoute('/disposal-sites_/new')({
    beforeLoad: async ({ context }) => {
        if (isBrowserOffline()) throw redirect({ to: '/disposal-sites' });
        await requirePermission(context.queryClient, 'disposalSite', 'create');
    },
    component: NewDisposalSitePage,
});

function NewDisposalSitePage() {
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
            <div className="mx-auto w-full max-w-3xl">
                <header className="flex flex-col gap-2">
                    <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Factory className="size-6" />
                    </div>
                    <h1 className="text-2xl font-semibold text-foreground">Crear {terms.site}</h1>
                    <p className="text-sm text-muted-foreground">
                        Completa los datos para crear un {terms.site}{terms.wasteEnabled && ' final'}.
                    </p>
                </header>

                <div className="mt-6">
                    <DisposalSiteForm onDone={() => navigate({ to: '/disposal-sites' })} />
                </div>
            </div>
        </AppLayout>
    );
}
