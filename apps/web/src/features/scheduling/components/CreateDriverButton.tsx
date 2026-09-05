import { useState } from 'react';
import type { Driver } from '@repo/shared';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { useTransportationCompanies } from '../api/hooks';
import { DriverForm } from './DriverForm';

export function CreateDriverButton({ onCreated }: { onCreated: (driver: Driver) => void }) {
    const [open, setOpen] = useState(false);
    const { data: companies } = useTransportationCompanies();

    return (
        <>
            <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                title="Crear conductor"
                onClick={() => setOpen(true)}
            >
                <Plus />
                <span className="sr-only">Crear conductor</span>
            </Button>
            <ResponsiveDialog open={open} onOpenChange={setOpen}>
                <ResponsiveDialogContent className="sm:max-w-lg">
                    <DriverForm
                        companies={companies}
                        onDone={(driver) => {
                            setOpen(false);
                            if (driver) onCreated(driver);
                        }}
                    />
                </ResponsiveDialogContent>
            </ResponsiveDialog>
        </>
    );
}
