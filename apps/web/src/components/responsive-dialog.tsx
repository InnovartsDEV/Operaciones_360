import type { ComponentProps } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';

export function ResponsiveDialog(props: ComponentProps<typeof Dialog>) {
    const isMobile = useIsMobile();
    return isMobile ? <Sheet {...props} /> : <Dialog {...props} />;
}

export type ResponsiveDialogSize = 'form' | 'wide' | 'detail';

const SIZE_CLASS: Record<ResponsiveDialogSize, string> = {
    form: 'sm:max-w-[40rem]',
    wide: 'sm:max-w-3xl',
    detail: 'sm:max-w-5xl',
};

export function ResponsiveDialogContent({
    className,
    children,
    size = 'form',
    fixedChrome = false,
    ...props
}: ComponentProps<typeof DialogContent> & { size?: ResponsiveDialogSize; fixedChrome?: boolean }) {
    const isMobile = useIsMobile();
    if (isMobile) {
        return (
            <SheetContent
                side="bottom"
                className={cn(
                    'gap-4 p-4 pt-3',
                    fixedChrome && 'gap-0 overflow-hidden p-0 data-[side=bottom]:pb-0',
                )}
                {...props}
            >
                {children}
            </SheetContent>
        );
    }
    return (
        <DialogContent
            className={cn(SIZE_CLASS[size], fixedChrome && 'flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0', className)}
            {...props}
        >
            {children}
        </DialogContent>
    );
}
