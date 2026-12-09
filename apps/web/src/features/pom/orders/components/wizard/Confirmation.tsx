import { motion } from 'motion/react';
import {
    resolveWasteRequestDisplayStatus,
    WASTE_REQUEST_DISPLAY_STATUS_LABEL,
    type WasteRequest,
} from '@repo/shared';
import { CheckCircle2, AlertTriangle, CalendarClock, FileText } from 'lucide-react';
import { fadeUp } from '../../../../../lib/motion';
import { Badge } from '../../../../../components/ui/badge';
import { Alert, AlertDescription } from '../../../../../components/ui/alert';

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
});

export function Confirmation({ wasteRequest }: { wasteRequest: WasteRequest }) {
    const blocked = wasteRequest.status === 'BLOQUEADA';
    const retained = blocked && wasteRequest.carteraHasOverdue === true;
    const pendingValidation = blocked && !wasteRequest.clientSiesaVerified;
    const readyToSchedule = wasteRequest.status === 'PROGRAMADA' && wasteRequest.pendienteDeProgramacion;

    return (
        <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex flex-col gap-6 py-4"
        >
            <div className="flex flex-col items-center gap-3 text-center">
                <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <CheckCircle2 className="size-9" />
                </div>
                <div className="flex flex-col gap-1">
                    <h2 className="text-xl font-semibold text-foreground">Solicitud registrada</h2>
                    <p className="text-sm text-muted-foreground">
                        {readyToSchedule
                            ? 'Tu solicitud está lista para programar. Te confirmaremos la fecha y hora del servicio.'
                            : 'Tu solicitud está en revisión. Nuestro equipo comercial se pondrá en contacto para continuar el proceso.'}
                    </p>
                </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4">
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <FileText className="size-4" />
                        Folio
                    </span>
                    <span className="font-mono text-sm font-semibold text-foreground">
                        {wasteRequest.folio}
                    </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        Solicitante
                    </span>
                    <span className="truncate text-sm font-medium text-foreground">
                        {wasteRequest.requesterName}
                    </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        Estado
                    </span>
                    <Badge variant="outline">
                        {WASTE_REQUEST_DISPLAY_STATUS_LABEL[resolveWasteRequestDisplayStatus(wasteRequest)]}
                    </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <CalendarClock className="size-4" />
                        Registrada
                    </span>
                    <span className="text-sm text-foreground">
                        {dateFormatter.format(new Date(wasteRequest.submittedAt))}
                    </span>
                </div>
            </div>

            {retained && (
                <Alert variant="warning">
                    <AlertTriangle />
                    <AlertDescription>
                        El área comercial revisará tu solicitud
                        antes de continuar con la programación.
                    </AlertDescription>
                </Alert>
            )}
            {pendingValidation && (
                <Alert variant="warning">
                    <AlertTriangle />
                    <AlertDescription>
                        Eres un cliente nuevo: nuestro equipo comercial verificará tus datos y documentos antes de preparar la cotización.
                    </AlertDescription>
                </Alert>
            )}
        </motion.div>
    );
}