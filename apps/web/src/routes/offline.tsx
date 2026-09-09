import { createFileRoute, useRouter } from '@tanstack/react-router';
import { WifiOff } from 'lucide-react';
import { Button } from '../components/ui/button';

export const Route = createFileRoute('/offline')({
    component: OfflinePage,
});

function OfflinePage() {
    const router = useRouter();
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 text-center">
            <img src="/logo-icon-128.webp" width={128} height={128} alt="Operations 360" className="size-16 rounded-2xl" />
            <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <WifiOff className="size-7" />
            </div>
            <div className="flex flex-col gap-2">
                <h1 className="text-xl font-semibold text-foreground">Sin conexión</h1>
                <p className="max-w-sm text-sm text-muted-foreground">
                    No hay datos guardados para mostrar. Conéctate a internet al menos una vez para cargar la
                    programación y las rutas fijas.
                </p>
            </div>
            <Button onClick={() => router.navigate({ to: '/route-schedule' })}>Reintentar</Button>
        </main>
    );
}
