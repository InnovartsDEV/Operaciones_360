import { motion } from 'motion/react';
import { Download, Share, X } from 'lucide-react';
import { fadeUp } from '../../lib/motion';
import { Button } from '../ui/button';
import { useInstallPrompt } from './useInstallPrompt';

export function InstallBanner() {
    const { canInstall, showIosHint, promptInstall, dismiss } = useInstallPrompt();
    if (!canInstall && !showIosHint) return null;

    return (
        <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2"
        >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                {canInstall ? <Download className="size-4" /> : <Share className="size-4" />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium text-foreground">Instala Operations 360</span>
                <span className="text-xs text-muted-foreground">
                    {canInstall
                        ? 'Acceso directo y programación disponible sin conexión.'
                        : 'En Safari toca Compartir y luego "Añadir a pantalla de inicio".'}
                </span>
            </div>
            {canInstall && (
                <Button size="sm" onClick={() => void promptInstall()}>
                    Instalar
                </Button>
            )}
            <Button variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={dismiss}>
                <X className="size-4" />
            </Button>
        </motion.div>
    );
}
