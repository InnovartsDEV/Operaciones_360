import { statusBadgeClass } from '@/lib/tone-colors';
import { useQuery } from '@tanstack/react-query';
import { ORGANIZATION_MODULE_GROUPS, ORGANIZATION_MODULE_LABELS } from '@repo/shared';
import { AlertCircle } from 'lucide-react';
import type { ApiError } from '../../../../lib/api-client';
import { MODULE_OPTIONS } from '../lib/organization-config';
import { organizationModulesQueryOptions } from '../../../../lib/permissions';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { DialogDescription, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../../components/ui/tabs';
import { OrganizationReadinessPanel } from './OrganizationReadinessPanel';

function ModulesStatus({ organizationId }: { organizationId: string }) {
    const modules = useQuery(organizationModulesQueryOptions(organizationId));

    if (modules.error && !modules.data) {
        return (
            <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>
                    {(modules.error as ApiError).message ?? 'No se pudo cargar la configuración.'}
                </AlertDescription>
            </Alert>
        );
    }
    if (!modules.data) return <Skeleton className="h-40 w-full" />;

    return (
        <div className="grid items-start gap-3 md:grid-cols-2">
            {ORGANIZATION_MODULE_GROUPS.map((group) => {
                const options = MODULE_OPTIONS.filter(({ code }) => group.modules.includes(code));
                if (options.length === 0) return null;
                const activeInGroup = options.filter(({ code }) => modules.data.modules.includes(code)).length;
                return (
                    <fieldset key={group.key} className="min-w-0 overflow-hidden rounded-xl border border-border">
                        <legend className="sr-only">{group.label}</legend>
                        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
                            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                {group.label}
                            </h3>
                            <span className="text-xs text-muted-foreground">
                                {activeInGroup}/{options.length}
                            </span>
                        </div>
                        <ul className="divide-y divide-border">
                            {options.map(({ code, description }) => {
                                const active = modules.data.modules.includes(code);
                                return (
                                    <li key={code} className="flex items-start justify-between gap-4 px-3 py-3">
                                        <div className="grid min-w-0 gap-0.5">
                                            <span className="text-sm font-medium">
                                                {ORGANIZATION_MODULE_LABELS[code]}
                                            </span>
                                            <span className="text-xs leading-relaxed text-muted-foreground">
                                                {description}
                                            </span>
                                        </div>
                                        <Badge variant="outline" className={statusBadgeClass(active) + ' mt-0.5'}>
                                            {active ? 'Activo' : 'Inactivo'}
                                        </Badge>
                                    </li>
                                );
                            })}
                        </ul>
                    </fieldset>
                );
            })}
        </div>
    );
}

export function OrganizationConfigView({ organization }: { organization: { id: string; name: string } }) {
    return (
        <>
            <DialogHeader>
                <DialogTitle>Configuración de {organization.name}</DialogTitle>
                <DialogDescription>
                    Consulta los módulos activos y el estado para operar. Para cambiarla, contacta al administrador de
                    la plataforma.
                </DialogDescription>
            </DialogHeader>
            <Tabs defaultValue="modules" className="grid gap-3">
                <TabsList variant="line" className="h-10 w-fit">
                    <TabsTrigger value="modules">Módulos</TabsTrigger>
                    <TabsTrigger value="readiness">Estado</TabsTrigger>
                </TabsList>
                <TabsContent value="modules">
                    <ModulesStatus organizationId={organization.id} />
                </TabsContent>
                <TabsContent value="readiness">
                    <OrganizationReadinessPanel organizationId={organization.id} scope="active" />
                </TabsContent>
            </Tabs>
        </>
    );
}
