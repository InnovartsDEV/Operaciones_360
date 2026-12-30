import { useNavigate } from '@tanstack/react-router';
import { AppLayout } from '../../../../components/AppLayout';
import { WasteRequestForm } from '../components/WasteRequestForm';
import { useBusinessTerms } from '../../../../lib/business-terms';

export function NewWasteRequestPage() {
    const navigate = useNavigate();
    const terms = useBusinessTerms();

    return (
        <AppLayout
            breadcrumbs={[
                { label: 'Inicio', to: '/organizations' },
                { label: terms.requests, to: '/orders' },
                { label: 'Nueva solicitud' },
            ]}
        >
            <header className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-foreground">{terms.newRequest}</h1>
                <p className="text-sm text-muted-foreground">
                    Completa los pasos en orden. Necesitarás el documento del solicitante y, si es
                    cliente nuevo, los soportes exigidos por el área comercial.
                </p>
            </header>

            <WasteRequestForm
                chrome="standalone"
                doneLabel="Volver al listado"
                onDone={() => navigate({ to: '/orders' })}
            />
        </AppLayout>
    );
}
