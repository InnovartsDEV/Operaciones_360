import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Client } from '@repo/shared';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Button } from '../../../../components/ui/button';
import { clientsQueryKey } from '../../../tms/clients/components/ClientForm';
import { CLIENT_FILTERS_QUERY_KEY } from '../../../tms/clients/lib/client-filters';

export function SiesaSyncButton() {
    const queryClient = useQueryClient();
    const syncSiesa = useMutation({
        mutationFn: () => apiClient.get<Client[]>('/api/integrations/siesa/clients/sync'),
        onSuccess: async (synced) => {
            toast.success(`Sincronizados ${synced.length} clientes desde Siesa.`);
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: clientsQueryKey }),
                queryClient.invalidateQueries({ queryKey: CLIENT_FILTERS_QUERY_KEY }),
            ]);
        },
        onError: (error) => {
            toast.error((error as ApiError).message ?? 'No se pudo sincronizar con Siesa.');
        },
    });
    return (
        <Button variant="outline" disabled={syncSiesa.isPending} onClick={() => syncSiesa.mutate()}>
            <RefreshCw className={syncSiesa.isPending ? 'animate-spin' : undefined} />
            {syncSiesa.isPending ? 'Sincronizando…' : 'Sincronizar con Siesa'}
        </Button>
    );
}
