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

export type OrganizationTarget = {
    id: string;
    name: string;
    nit?: string | null;
};

function slugify(value: string) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
}

export function OrganizationForm({
    organization,
    onDone,
}: {
    organization?: OrganizationTarget;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const router = useRouter();
    const isEditing = !!organization;
    const [name, setName] = useState(organization?.name ?? '');
    const [nit, setNit] = useState(organization?.nit ?? '');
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

    const updateOrganization = useMutation({
        mutationFn: async () => {
            if (!organization) throw new Error('No hay organización seleccionada.');
            const { data, error } = await authClient.organization.update({
                organizationId: organization.id,
                data: { name, nit: nit.trim() },
            });
            if (error) throw error;
            return data;
        },
        onSuccess: () => {
            toast.success('Organización actualizada.');
            onDone();
        },
    });

    const mutation = isEditing ? updateOrganization : createOrganization;
    const error = mutation.error as { message?: string } | null;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        mutation.mutate();
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>{isEditing ? 'Editar organización' : 'Crear organización'}</DialogTitle>
                <DialogDescription>
                    {isEditing
                        ? 'Actualizá el nombre y el NIT de la organización.'
                        : 'La nueva organización quedará activa al crearla.'}
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {error.message ??
                                (isEditing
                                    ? 'No se pudo actualizar la organización.'
                                    : 'No se pudo crear la organización.')}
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
                        disabled={mutation.isPending || !name.trim() || !isValidNit(nit) || !isOnline}
                    >
                        {mutation.isPending
                            ? isEditing
                                ? 'Guardando…'
                                : 'Creando…'
                            : isEditing
                              ? 'Guardar'
                              : 'Crear'}
                    </Button>
                </div>
            </form>
        </>
    );
}
