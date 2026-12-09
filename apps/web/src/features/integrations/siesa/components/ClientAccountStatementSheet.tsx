import type { Client } from '@repo/shared';
import type { RowActionDialogProps } from '../../../../lib/extensions';
import { Sheet, SheetContent } from '../../../../components/ui/sheet';
import { ClientAccountStatement } from './ClientAccountStatement';

export function ClientAccountStatementSheet({ target, onClose }: RowActionDialogProps<Client>) {
    return (
        <Sheet open={!!target} onOpenChange={(open) => !open && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                {target && <ClientAccountStatement client={target} />}
            </SheetContent>
        </Sheet>
    );
}
