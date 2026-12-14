import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { customStatement } from '@repo/shared';
import type { Role } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { authClient } from '../../../../lib/auth-client';
import { apiClient } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Checkbox } from '../../../../components/ui/checkbox';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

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
    workflow: 'Flujos de solicitudes',
    tariff: 'Tarifas',
    treatment: 'Tratamientos',
    vehicle: 'Vehículos',
    driver: 'Conductores',
    transportationCompany: 'Empresas de transporte',
    vehicleAssignment: 'Asignaciones de vehículos',
    fixedRoute: 'Rutas fijas',
    scheduledService: 'Servicios programados',
    weighing: 'Pesaje en báscula',
    form: 'Formularios',
    formSubmission: 'Respuestas de formularios',
    reports: 'Reportes',
    notification: 'Notificaciones',
    plantillas: 'Plantillas',
    documentos: 'Documentos emitidos',
    fragmentos: 'Fragmentos',
    bloques: 'Encabezados y pies',
    cargos: 'Cargos (firmas)',
    categorias: 'Categorías de plantillas',
};

export const ACTION_LABELS: Record<string, string> = {
    create: 'Crear',
    update: 'Actualizar',
    delete: 'Eliminar',
    toggleActive: 'Activar/desactivar',
    invitePortal: 'Dar acceso al portal',
    allowOverdueCartera: 'Permitir acciones con cartera vencida',
    read: 'Ver',
    assignMember: 'Asignar miembros',
    assignWasteType: 'Asignar tipo de residuo',
    export: 'Exportar',
    validateClient: 'Validar cliente',
    manageNotificationSettings: 'Gestionar notificaciones',
    decideCartera: 'Decidir cartera pendiente',
    manageDocuments: 'Cargar documentos',
    negotiateTariff: 'Negociar tarifas',
    reopen: 'Reabrir cerradas',
    assign: 'Asignar',
    sync: 'Sincronizar',
    updateUser: 'Editar datos de la cuenta',
    setPassword: 'Restablecer contraseña',
    exclude: 'Excluir',
    reassignVehicle: 'Cambiar vehículo',
    updateStatus: 'Actualizar estado',
    updatePriority: 'Actualizar prioridad',
    recordResult: 'Registrar resultado',
    registerEntry: 'Registrar ingreso',
    registerExit: 'Registrar salida',
    adjustAllocation: 'Ajustar reparto',
    publish: 'Publicar',
    manageFields: 'Gestionar campos',
    approve: 'Aprobar',
    manageAssets: 'Gestionar imágenes',
    generate: 'Generar',
    void: 'Anular',
    manageSeries: 'Gestionar series',
    associateTemplates: 'Asociar plantillas',
};

function emptyPermissions(): Record<string, string[]> {
    return Object.fromEntries(Object.keys(customStatement).map((resource) => [resource, [] as string[]]));
}

export function RoleForm({ onDone, role }: { onDone: () => void; role?: Role | null }) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const isEdit = !!role;
    const isBuiltIn = isEdit && !role.isCustom;
    const [roleName, setRoleName] = useState(role?.name ?? '');
    const [permissions, setPermissions] = useState<Record<string, string[]>>(
        () => role?.permission ?? emptyPermissions(),
    );

    function togglePermission(resource: string, action: string, checked: boolean) {
        setPermissions((prev) => {
            const current = new Set(prev[resource] ?? []);
            if (checked) current.add(action);
            else current.delete(action);
            return { ...prev, [resource]: [...current] };
        });
    }

    const saveRole = useMutation({
        mutationFn: async () => {
            const permission = Object.fromEntries(
                Object.entries(permissions).filter(([, actions]) => actions.length > 0),
            );
            if (isBuiltIn) {
                await apiClient.patch(`/api/roles/built-in/${role!.name}`, { permission });
            } else if (isEdit) {
                const { error: updateError } = await authClient.organization.updateRole({
                    roleId: role!.id!,
                    data: {
                        ...(roleName !== role!.name ? { roleName } : {}),
                        permission,
                    },
                });
                if (updateError) throw updateError;
            } else {
                const { error: createError } = await authClient.organization.createRole({
                    role: roleName,
                    permission,
                });
                if (createError) throw createError;
            }
        },
        onSuccess: async () => {
            toast.success(isEdit ? 'Rol actualizado.' : 'Rol creado.');
            await queryClient.invalidateQueries({ queryKey: ['roles'] });
            onDone();
        },
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        saveRole.mutate();
    }

    const saveError = saveRole.error as { message?: string } | null;

    return (
        <>
            <DialogHeader>
                <DialogTitle>{isEdit ? 'Editar rol' : 'Crear rol'}</DialogTitle>
                <DialogDescription>Define el nombre del rol y sus permisos por recurso.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-4">
                    {saveError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {saveError.message ?? (isEdit ? 'No se pudo actualizar el rol.' : 'No se pudo crear el rol.')}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="grid max-w-sm gap-2">
                        <Label htmlFor="role-name">Nombre</Label>
                        <Input
                            id="role-name"
                            required
                            disabled={isBuiltIn}
                            value={roleName}
                            onChange={(e) => setRoleName(e.target.value)}
                        />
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
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onDone}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={saveRole.isPending || !roleName.trim() || !isOnline}>
                        {saveRole.isPending ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear rol'}
                    </Button>
                </div>
            </form>
        </>
    );
}
