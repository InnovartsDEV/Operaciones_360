import { createFileRoute, Link } from '@tanstack/react-router';
import { AlertCircle } from 'lucide-react';
import { authClient } from '../lib/auth-client';
import { usePermissions } from '../lib/permissions';
import { AppLayout } from '../components/AppLayout';
import { OrganizationBrandingForm } from '../components/forms/OrganizationBrandingForm';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Button } from '../components/ui/button';

export const Route = createFileRoute('/branding')({
    component: BrandingPage,
});

function BrandingPage() {
    const { data: activeOrganization, isPending: orgPending } = authClient.useActiveOrganization();
    const { isSuperAdmin } = usePermissions();

    return (
        <AppLayout breadcrumbs={[{ label: 'Inicio', to: '/organizations' }, { label: 'Apariencia' }]}>
            <div className="mx-auto w-full max-w-2xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-semibold text-foreground py-2">Apariencia</h1>
                </div>

                {!orgPending && !activeOrganization && (
                    <div className="flex flex-col items-center gap-4 py-12 text-center">
                        <Alert>
                            <AlertCircle />
                            <AlertDescription>
                                No tienes una organización activa. Elige una para personalizar su apariencia.
                            </AlertDescription>
                        </Alert>
                        <Button asChild>
                            <Link to="/organizations">Ir a organizaciones</Link>
                        </Button>
                    </div>
                )}

                {activeOrganization && <OrganizationBrandingForm />}

                <p className="mt-4 text-xs text-muted-foreground">
                    Solo los administradores de la organización pueden modificar la apariencia.
                    {isSuperAdmin && ' Como superadmin, ya cuentas con rol admin en la organización activa.'}
                </p>
            </div>
        </AppLayout>
    );
}