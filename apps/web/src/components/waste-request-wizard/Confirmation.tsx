import { motion } from 'motion/react';
import type { WasteRequest } from '@repo/shared';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fadeUp } from '../../lib/motion';
import { Alert, AlertDescription } from '../ui/alert';

export function Confirmation({ wasteRequest }: { wasteRequest: WasteRequest }) {
    const retained = wasteRequest.status === 'RETENIDA_CARTERA';
    const pendingValidation = wasteRequest.status === 'PENDIENTE_VALIDACION_CARTERA';

    return (
        <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-center gap-4 py-6 text-center"
        >
            <CheckCircle2 className="size-12 text-primary" />
            <div className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold text-foreground">Solicitud registrada</h2>
                <p className="text-sm text-muted-foreground">
                    Tu folio es{' '}
                    <span className="font-mono font-medium text-foreground">{wasteRequest.folio}</span>.
                    Nuestro equipo comercial se pondrá en contacto para continuar el proceso.
                </p>
            </div>
            {retained && (
                <Alert variant="warning" className="text-left">
                    <AlertTriangle />
                    <AlertDescription>
                        Tu cuenta presenta cartera pendiente. El área comercial revisará tu solicitud
                        antes de continuar con la programación.
                    </AlertDescription>
                </Alert>
            )}
            {pendingValidation && (
                <Alert variant="warning" className="text-left">
                    <AlertTriangle />
                    <AlertDescription>
                        No fue posible validar la cartera en este momento. Tu solicitud quedó
                        pendiente de validación y será revisada por nuestro equipo.
                    </AlertDescription>
                </Alert>
            )}
        </motion.div>
    );
}
