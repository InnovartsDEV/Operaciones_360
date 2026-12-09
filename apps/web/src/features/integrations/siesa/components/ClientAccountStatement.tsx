import { useQuery } from '@tanstack/react-query';
import type { Client } from '@repo/shared';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Badge } from '../../../../components/ui/badge';
import { SheetHeader, SheetTitle, SheetDescription } from '../../../../components/ui/sheet';

type AccountStatementRow = {
    factura: string;
    NumeroFactura: number;
    fecha: string;
    fechavcto: string;
    diasvencidos: number;
    saldo: number;
};

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

function formatSiesaDate(value: string): string {
    if (!value || value.length !== 8) return value;
    return `${value.slice(6, 8)}/${value.slice(4, 6)}/${value.slice(0, 4)}`;
}

export function ClientAccountStatement({ client }: { client: Client }) {
    const { data, isPending, error } = useQuery({
        queryKey: ['siesa-account-statement', client.id],
        queryFn: () =>
            apiClient.get<AccountStatementRow[]>(
                `/api/integrations/siesa/clients/${client.id}/account-statement`,
            ),
    });

    const rows = data ?? [];
    const overdueRows = rows.filter((row) => row.saldo > 0 && row.diasvencidos > 0);
    const totalSaldo = rows.reduce((sum, row) => sum + row.saldo, 0);

    return (
        <>
            <SheetHeader>
                <SheetTitle>Estado de cuenta de {client.name}</SheetTitle>
                <SheetDescription>
                    Facturas pendientes según Siesa, consultadas en este momento.
                </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3 px-4 pb-6">
                {isPending && (
                    <>
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-14 w-full" />
                    </>
                )}

                {!!error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(error as ApiError).message ??
                                'No se pudo consultar el estado de cuenta en Siesa.'}
                        </AlertDescription>
                    </Alert>
                )}

                {!isPending && !error && rows.length === 0 && (
                    <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
                        <ShieldCheck className="size-4 text-primary" />
                        <span>Sin facturas pendientes en Siesa.</span>
                    </div>
                )}

                {!isPending && !error && rows.length > 0 && (
                    <>
                        <div className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                            <span className="text-muted-foreground">Saldo total pendiente</span>
                            <span className="font-semibold">
                                {currencyFormatter.format(totalSaldo)}
                            </span>
                        </div>
                        {overdueRows.length > 0 && (
                            <Alert variant="warning">
                                <AlertCircle />
                                <AlertDescription>
                                    {overdueRows.length} factura(s) con cartera vencida.
                                </AlertDescription>
                            </Alert>
                        )}
                        <div className="flex flex-col gap-2">
                            {rows.map((row) => {
                                const isOverdue = row.saldo > 0 && row.diasvencidos > 0;
                                return (
                                    <div
                                        key={row.factura}
                                        className="flex flex-col gap-1 rounded-lg border border-border p-3"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium">{row.factura}</span>
                                            <Badge variant={isOverdue ? 'destructive' : 'outline'}>
                                                {isOverdue
                                                    ? `${row.diasvencidos} días vencida`
                                                    : 'Al día'}
                                            </Badge>
                                        </div>
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span>
                                                Emisión {formatSiesaDate(row.fecha)} · Vence{' '}
                                                {formatSiesaDate(row.fechavcto)}
                                            </span>
                                            <span className="font-medium text-foreground">
                                                {currencyFormatter.format(row.saldo)}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
