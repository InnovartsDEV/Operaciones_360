import QRCode from 'react-qr-code';
import { businessTerms, type TicketSettings } from '@repo/shared';
import { useTicketNumberFormatter } from '../../../../lib/ticket-number';
import { cn } from '../../../../lib/utils';

type PreviewRow = {
    label: string;
    value: string;
    emphasized?: boolean;
};

const SAMPLE = {
    client: 'Cliente de ejemplo S.A.S.',
    nit: '900.000.000-0',
    generator: 'Generador de ejemplo S.A.S.',
    plate: 'ABC123',
    firstWeightAt: '24/08/2026 03:04:27 p. m.',
    secondWeightAtLabel: 'Fecha Peso 2',
    secondWeightAt: '24/08/2026 03:54:27 p. m.',
    firstWeight: '29.100 kg',
    secondWeightLabel: 'Peso 2',
    secondWeight: '10.970 kg',
    netWeight: '18.130 kg',
    netWeightMethod: 'Entrada - salida',
    allocation: 'Producto de ejemplo · Cliente de ejemplo S.A.S.: 18.130 kg',
    vehicleType: 'Camión sencillo',
    capacity: '99.999 kg',
    driver: 'Conductor de ejemplo',
    product: 'Producto de ejemplo',
    entryType: 'Ruta fija',
    origin: 'Origen de ejemplo',
    destination: 'Destino de ejemplo',
    note: 'Observación de ejemplo',
};

function previewRows(settings: TicketSettings, wasteEnabled: boolean): PreviewRow[][] {
    const field = settings.fields;
    const groups: PreviewRow[][] = [];

    const general: PreviewRow[] = [];
    if (field.client) general.push({ label: 'Cliente', value: SAMPLE.client });
    if (field.nit) general.push({ label: 'NIT', value: SAMPLE.nit });
    if (field.generator && wasteEnabled) general.push({ label: 'Generador', value: SAMPLE.generator });
    if (general.length > 0) groups.push(general);

    if (field.plate) groups.push([{ label: 'Placa', value: SAMPLE.plate, emphasized: true }]);

    const weighing: PreviewRow[] = [];
    if (field.weights) {
        weighing.push(
            { label: 'Fecha Peso 1', value: SAMPLE.firstWeightAt },
            { label: SAMPLE.secondWeightAtLabel, value: SAMPLE.secondWeightAt },
            { label: 'Peso 1', value: SAMPLE.firstWeight },
            { label: SAMPLE.secondWeightLabel, value: SAMPLE.secondWeight },
            { label: 'Peso Neto', value: SAMPLE.netWeight },
        );
    }
    if (field.netWeightMethod) weighing.push({ label: 'Método', value: SAMPLE.netWeightMethod });
    if (field.allocation) weighing.push({ label: 'Reparto neto', value: SAMPLE.allocation });
    if (weighing.length > 0) groups.push(weighing);

    const vehicle: PreviewRow[] = [];
    if (field.vehicleType) vehicle.push({ label: 'Tipo de vehículo', value: SAMPLE.vehicleType });
    if (field.capacity) vehicle.push({ label: 'Capacidad', value: SAMPLE.capacity });
    if (field.driver) vehicle.push({ label: 'Conductor', value: SAMPLE.driver });
    if (vehicle.length > 0) groups.push(vehicle);

    const detail: PreviewRow[] = [];
    if (field.product) detail.push({ label: businessTerms(wasteEnabled).itemTitle, value: SAMPLE.product });
    if (field.entryType) detail.push({ label: 'Tipo de ingreso', value: SAMPLE.entryType });
    if (field.origin) detail.push({ label: 'Origen', value: SAMPLE.origin });
    if (field.destination) detail.push({ label: 'Destino', value: SAMPLE.destination });
    if (field.note) detail.push({ label: 'Nota', value: SAMPLE.note });
    if (detail.length > 0) groups.push(detail);

    return groups;
}

export function TicketPreview({
    settings,
    logoUrl,
    wasteEnabled,
    organizationName,
}: {
    settings: TicketSettings;
    logoUrl: string | null;
    wasteEnabled: boolean;
    organizationName: string;
}) {
    const formatTicket = useTicketNumberFormatter();
    const groups = previewRows(settings, wasteEnabled);
    const titleLines = [
        settings.header.legalName?.trim() || organizationName,
        settings.header.taxId?.trim() || 'NIT 900.000.000-0',
        settings.header.facilityName?.trim(),
    ].filter((line): line is string => !!line);
    const detailLines = [settings.header.address?.trim(), settings.header.phone?.trim()].filter(
        (line): line is string => !!line,
    );
    const footerNote = settings.texts.footerNote?.trim();

    return (
        <article
            aria-label="Vista previa del tiquete"
            className="flex w-full max-w-[20rem] flex-col rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900"
        >
            {logoUrl && (
                <img
                    src={logoUrl}
                    alt="Logo de la empresa"
                    className="mx-auto mb-3 max-h-20 max-w-[10rem] object-contain"
                />
            )}
            <header className="flex flex-col items-center gap-0.5 text-center">
                {titleLines.map((line, index) => (
                    <p key={`${line}-${index}`} className="text-[11px] leading-snug font-semibold">
                        {line}
                    </p>
                ))}
                {detailLines.map((line, index) => (
                    <p key={`${line}-${index}`} className="text-[10px] leading-snug text-zinc-600">
                        {line}
                    </p>
                ))}
            </header>
            <div className="my-3 border-t border-dashed border-zinc-300" />
            <p className="text-center text-base leading-tight font-semibold">Tiquete No. {formatTicket(123)}</p>
            {settings.texts.stageExit.trim() && (
                <p className="text-center text-[10px] text-zinc-600">{settings.texts.stageExit}</p>
            )}
            <div className="mt-3 flex flex-col gap-3">
                {groups.map((group, groupIndex) => (
                    <div
                        key={groupIndex}
                        className={cn(
                            'flex flex-col gap-1',
                            groupIndex > 0 && 'border-t border-dashed border-zinc-300 pt-3',
                        )}
                    >
                        {group.map((row) => (
                            <div
                                key={row.label}
                                className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 text-[10px] leading-snug"
                            >
                                <span className="font-semibold">{row.label}:</span>
                                <span className={cn('break-words', row.emphasized && 'text-[12px] font-semibold')}>
                                    {row.value}
                                </span>
                            </div>
                        ))}
                    </div>
                ))}
            </div>
            <div className="my-3 border-t border-dashed border-zinc-300" />
            <div className="flex flex-col items-center gap-1">
                <div className="rounded-sm bg-white p-1">
                    <QRCode
                        value="https://app.example.com/portal/pesajes/tiquete-ejemplo"
                        size={88}
                        fgColor="#18181b"
                        bgColor="#ffffff"
                    />
                </div>
                {settings.texts.qrCaption.trim() && (
                    <p className="text-center text-[10px] leading-snug text-zinc-600">{settings.texts.qrCaption}</p>
                )}
            </div>
            {footerNote && <p className="mt-3 text-center text-[10px] leading-snug text-zinc-700">{footerNote}</p>}
        </article>
    );
}
