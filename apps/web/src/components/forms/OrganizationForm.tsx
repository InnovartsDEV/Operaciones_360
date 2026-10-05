import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { NIT_INVALID_MESSAGE, isValidNit } from '@repo/shared';
import { authClient } from '../../lib/auth-client';
import { switchOrganization } from '../../lib/organization';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { useOnlineStatus } from '../../hooks/use-online-status';

function slugify(value: string) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
}

export function OrganizationForm({ onDone }: { onDone: () => void }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const router = useRouter();
    const [name, setName] = useState('');
    const [nit, setNit] = useState('');
    const nitInvalid = nit.trim() !== '' && !isValidNit(nit);

    const createOrganization = useMutation({
        mutationFn: async () => {
            const { data, error } = await authClient.organization.create({
                name,
                slug: slugify(name),
                nit: nit.trim(),
            });
            if (error) throw error;
            return data;
        },
        onSuccess: async (data) => {
            setName('');
            setNit('');
            if (data) {
                await switchOrganization(queryClient, router, { organizationId: data.id });
            }
            toast.success('Organización creada.');
            onDone();
        },
    });

    function handleCreate(e: FormEvent) {
        e.preventDefault();
        createOrganization.mutate();
    }

    const createError = createOrganization.error as { message?: string } | null;

    return (
        <>
            <DialogHeader>
                <DialogTitle>Crear organización</DialogTitle>
                <DialogDescription>La nueva organización quedará activa al crearla.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
                {createError && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {createError.message ?? 'No se pudo crear la organización.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-2">
                    <Label htmlFor="org-name">Nombre</Label>
                    <Input id="org-name" required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="org-nit">NIT</Label>
                    <Input
                        id="org-nit"
                        required
                        inputMode="numeric"
                        placeholder="900.123.456-8"
                        value={nit}
                        aria-invalid={nitInvalid}
                        onChange={(e) => setNit(e.target.value)}
                    />
                    {nitInvalid && <p className="text-sm text-destructive">{NIT_INVALID_MESSAGE}</p>}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        disabled={createOrganization.isPending || !name.trim() || !isValidNit(nit) || !isOnline}
                    >
                        {createOrganization.isPending ? 'Creando…' : 'Crear'}
                    </Button>
                </div>
            </form>
        </>
    );
}
