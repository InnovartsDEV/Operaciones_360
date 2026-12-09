import type { FormEvent, ReactNode } from 'react';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';

export function WeighingDialogFrame({
    title,
    description,
    onSubmit,
    footer,
    children,
}: {
    title: string;
    description: ReactNode;
    onSubmit: (e: FormEvent) => void;
    footer: ReactNode;
    children: ReactNode;
}) {
    return (
        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <DialogHeader className="shrink-0 gap-1 border-b px-4 pt-4 pr-12 pb-3">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">{children}</div>
            <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-xl">
                {footer}
            </DialogFooter>
        </form>
    );
}
