import type { CreateWasteRequest, Parameter, SelectableTariff } from '@repo/shared';
import { CheckCircle2 } from 'lucide-react';
import { Badge } from '../../ui/badge';

const currencyFormatter = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export function TariffStep({
    form,
    setForm,
    tariffs,
    vehicleTypes,
}: {
    form: CreateWasteRequest;
    setForm: (form: CreateWasteRequest) => void;
    tariffs: SelectableTariff[];
    vehicleTypes: Parameter[];
}) {
    const vehicleTypeName = (id: string | null) =>
        id ? (vehicleTypes.find((p) => p.id === id)?.name ?? id) : null;

    if (tariffs.length === 0) {
        return (
            <p className="text-sm text-muted-foreground">
                Aún no hay tarifas configuradas para tu perfil. Un asesor te contactará con la
                cotización correspondiente.
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
                Selecciona el servicio o tratamiento que necesitas.
            </p>
            {tariffs.map((tariff) => {
                const selected = form.tariffId === tariff.id;
                const vehicleName = vehicleTypeName(tariff.vehicleTypeId);
                return (
                    <button
                        key={tariff.id}
                        type="button"
                        onClick={() => setForm({ ...form, tariffId: tariff.id })}
                        className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                            selected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted'
                        }`}
                    >
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-foreground">{tariff.name}</span>
                                {tariff.isNegotiated && (
                                    <Badge variant="secondary">Tarifa negociada</Badge>
                                )}
                            </div>
                            {vehicleName && (
                                <span className="text-xs text-muted-foreground">
                                    Vehículo: {vehicleName}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                                {currencyFormatter.format(tariff.value)}
                            </span>
                            {selected && <CheckCircle2 className="size-4 text-primary" />}
                        </div>
                    </button>
                );
            })}
        </div>
    );
}
