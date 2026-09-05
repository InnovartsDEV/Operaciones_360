import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisposalSite } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { AlertCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../lib/api-client';
import { useParametersForType } from '../../lib/waste-request-catalogs';
import { disposalSitesQueryKey } from './DisposalSiteForm';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Alert, AlertDescription } from '../ui/alert';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import {
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '../ui/select';

export function SiteWasteTypesDialog({
    site,
    onClose,
}: {
    site: DisposalSite;
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const [selectedWasteTypeId, setSelectedWasteTypeId] = useState<string>('');

    const { data: liveSite } = useQuery({
        queryKey: [disposalSitesQueryKey[0], site.id],
        queryFn: () => apiClient.get<DisposalSite>(`/api/disposal-sites/${site.id}`),
        initialData: site,
    });

    const assignedIds = liveSite?.wasteTypes?.map((link) => link.wasteTypeId) ?? [];
    const allWasteTypes = useParametersForType(WASTE_REQUEST_CATALOG_CODES.wasteType);
    const available = (allWasteTypes.data ?? []).filter(
        (p) => !assignedIds.includes(p.id),
    );

    const invalidate = async () => {
        await queryClient.invalidateQueries({ queryKey: disposalSitesQueryKey });
        await queryClient.invalidateQueries({ queryKey: [disposalSitesQueryKey[0], site.id] });
    };

    const assign = useMutation({
        mutationFn: (wasteTypeId: string) =>
            apiClient.post(`/api/disposal-sites/${site.id}/waste-types`, { wasteTypeId }),
        onSuccess: async () => {
            setSelectedWasteTypeId('');
            await invalidate();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo asignar el tipo de residuo.');
        },
    });

    const unassign = useMutation({
        mutationFn: (wasteTypeId: string) =>
            apiClient.delete(`/api/disposal-sites/${site.id}/waste-types/${wasteTypeId}`),
        onSuccess: async () => {
            await invalidate();
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo quitar el tipo de residuo.');
        },
    });

    return (
        <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
            <ResponsiveDialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Tipos de residuo</DialogTitle>
                    <DialogDescription>
                        Tipos de residuo que se disponen en {site.name}. Cada tipo se asigna a una
                        sola celda — al asignarlo aquí, se mueve de su celda anterior.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                        <Select
                            value={selectedWasteTypeId}
                            onValueChange={setSelectedWasteTypeId}
                        >
                            <SelectTrigger className="flex-1">
                                <SelectValue placeholder="Selecciona un tipo de residuo" />
                            </SelectTrigger>
                            <SelectContent>
                                {available.map((parameter) => (
                                    <SelectItem key={parameter.id} value={parameter.id}>
                                        {parameter.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            type="button"
                            disabled={!selectedWasteTypeId || assign.isPending}
                            onClick={() => selectedWasteTypeId && assign.mutate(selectedWasteTypeId)}
                        >
                            Asignar
                        </Button>
                    </div>

                    {assign.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(assign.error as ApiError).message ?? 'No se pudo asignar.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    <div className="flex flex-col gap-1.5">
                        {liveSite?.wasteTypes && liveSite.wasteTypes.length > 0 ? (
                            liveSite.wasteTypes.map((link) => (
                                <div
                                    key={link.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                                >
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm">{link.wasteType.name}</span>
                                        <Badge variant="outline" className="font-mono text-xs">
                                            {link.wasteType.code}
                                        </Badge>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-sm"
                                        disabled={unassign.isPending}
                                        onClick={() => unassign.mutate(link.wasteTypeId)}
                                    >
                                        <X />
                                        <span className="sr-only">Quitar</span>
                                    </Button>
                                </div>
                            ))
                        ) : (
                            <p className="py-4 text-center text-sm text-muted-foreground">
                                No hay tipos de residuo asignados a esta celda.
                            </p>
                        )}
                    </div>
                </div>

                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onClose}>
                        Cerrar
                    </Button>
                </DialogFooter>
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}
