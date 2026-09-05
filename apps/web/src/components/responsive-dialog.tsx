import type { ComponentProps } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';

export function ResponsiveDialog(props: ComponentProps<typeof Dialog>) {
    const isMobile = useIsMobile();
    return isMobile ? <Sheet {...props} /> : <Dialog {...props} />;
}

export function ResponsiveDialogContent({
    className,
    children,
    ...props
}: ComponentProps<typeof DialogContent>) {
    const isMobile = useIsMobile();
    if (isMobile) {
        return (
            <SheetContent side="bottom" className="gap-4 p-4 pt-3" {...props}>
                {children}
            </SheetContent>
        );
    }
    return (
        <DialogContent className={className} {...props}>
            {children}
        </DialogContent>
    );
}
