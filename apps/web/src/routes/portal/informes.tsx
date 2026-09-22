import { createFileRoute } from '@tanstack/react-router';
import { ChartColumn } from 'lucide-react';
import { ComingSoon } from '../../components/portal/ComingSoon';

export const Route = createFileRoute('/portal/informes')({
    component: ReportsPage,
});

function ReportsPage() {
    return (
        <ComingSoon
            icon={ChartColumn}
            title="Informes"
            description="Pronto podrás consultar informes y reportes de tus servicios desde aquí."
        />
    );
}