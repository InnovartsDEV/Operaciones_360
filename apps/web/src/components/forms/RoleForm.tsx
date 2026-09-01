import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { customStatement } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../../lib/auth-client';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Alert, AlertDescription } from '../ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';

export const RESOURCE_LABELS: Record<string, string> = {
    member: 'Miembros',
    parameter: 'Parámetros',
    parameterType: 'Tipos de parámetro',
    area: 'Áreas',
    auditLog: 'Auditoría',
    role: 'Roles',
    zone: 'Zonas',
    disposalSite: 'Sitios de disposición',
    scale: 'Básculas',
    client: 'Clientes',
    siesa: 'Siesa',
    wasteRequest: 'Solicitudes de recolección',
    tariff: 'Tarifas',
    treatment: 'Tratamientos',
};

export const ACTION_LABELS: Record<string, string> = {
    create: 'Crear',
    update: 'Actualizar',
    delete: 'Eliminar',
    toggleActive: 'Activar/desactivar',
    invitePortal: 'Dar acceso al portal',
    read: 'Ver',
    assignMember: 'Asignar miembros',
    assignWasteType: 'Asignar tipo de residuo',
    export: 'Exportar',
    validateClient: 'Validar cliente',
    manageNotificationSettings: 'Gestionar notificaciones',
    decideCartera: 'Decidir cartera pendiente',
    assign: 'Asignar',
    sync: 'Sincronizar',
    updateUser: 'Editar datos de la cuenta',
    setPassword: 'Restablecer contraseña',
};

function emptyPermissions(): Record<string, string[]> {
    return Object.fromEntries(Object.keys(customStatement).map((resource) => [resource, [] as string[]]));
}

export function RoleForm({ onDone }: { onDone: () => void }) {
    const queryClient = useQueryClient();
    const [roleName, setRoleName] = useState('');
    const [permissions, setPermissions] = useState<Record<string, string[]>>(emptyPermissions);

    function togglePermission(resource: string, action: string, checked: boolean) {
        setPermissions((prev) => {
            const current = new Set(prev[resource] ?? []);
            if (checked) current.add(action);
            else current.delete(action);
            return { ...prev, [resource]: [...current] };
        });
    }

    const createRole = useMutation({
        mutationFn: async () => {
            const permission = Object.fromEntries(
                Object.entries(permissions).filter(([, actions]) => actions.length > 0),
            );
            const { error: createError } = await authClient.organization.createRole({
                role: roleName,
                permission,
            });
            if (createError) throw createError;
        },
        onSuccess: async () => {
            toast.success('Rol creado.');
            await queryClient.invalidateQueries({ queryKey: ['roles'] });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        createRole.mutate();
    }

    const createError = createRole.error as { message?: string } | null;

    return (
        <>
            <DialogHeader>
                <DialogTitle>Crear rol</DialogTitle>
                <DialogDescription>Define el nombre del rol y sus permisos por recurso.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {createError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{createError.message ?? 'No se pudo crear el rol.'}</AlertDescription>
                        </Alert>
                    )}
                    <div className="grid max-w-sm gap-2">
                        <Label htmlFor="role-name">Nombre</Label>
                        <Input id="role-name" required value={roleName} onChange={(e) => setRoleName(e.target.value)} />
                    </div>
                    <div className="grid gap-3">
                        <Label>Permisos</Label>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {Object.entries(customStatement).map(([resource, actions]) => (
                                <div key={resource} className="rounded-lg border border-border p-3">
                                    <p className="mb-2 text-sm font-medium text-foreground">
                                        {RESOURCE_LABELS[resource] ?? resource}
                                    </p>
                                    <div className="flex flex-col gap-2">
                                        {actions.map((action) => (
                                            <div key={action} className="flex items-center gap-2">
                                                <Checkbox
                                                    id={`perm-${resource}-${action}`}
                                                    checked={permissions[resource]?.includes(action) ?? false}
                                                    onCheckedChange={(checked) =>
                                                        togglePermission(resource, action, checked === true)
                                                    }
                                                />
                                                <Label
                                                    htmlFor={`perm-${resource}-${action}`}
                                                    className="text-sm font-normal"
                                                >
                                                    {ACTION_LABELS[action] ?? action}
                                                </Label>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={createRole.isPending || !roleName.trim()}>
                        {createRole.isPending ? 'Creando…' : 'Crear rol'}
                    </Button>
                </div>
            </form>
        </>
    );
}
