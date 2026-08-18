import { lazy, Suspense, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const ChatPanel = lazy(() => import('./ChatPanel'));

export function ChatWidget() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <AnimatePresence>
                {open && (
                    <Suspense fallback={null}>
                        <ChatPanel onClose={() => setOpen(false)} />
                    </Suspense>
                )}
            </AnimatePresence>

            <Button
                size="icon"
                className="fixed bottom-10 right-5 z-50 size-12 rounded-full"
                onClick={() => setOpen((value) => !value)}
                aria-label={open ? 'Cerrar asistente' : 'Abrir asistente'}
            >
                {open ? <X className="size-5" aria-hidden="true" /> : <Sparkles className="size-5" aria-hidden="true" />}
            </Button>
        </>
    );
}
