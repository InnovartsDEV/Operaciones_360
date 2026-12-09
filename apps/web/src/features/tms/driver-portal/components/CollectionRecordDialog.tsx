import { memo, useCallback, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CLIENT_WITHOUT_WASTE_TYPES_MESSAGE, DRIVER_COLLECTION_PHOTO_MIN_COUNT } from '@repo/shared';
import type { DriverMeasurementUnit, DriverServiceItem, DriverWasteType } from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import {
    driverMeasurementUnitsQueryOptions,
    driverProfileQueryOptions,
    driverWasteTypesQueryOptions,
    useRecordCollection,
} from '../lib/driver-portal';
import type { ApiError } from '../../../../lib/api-client';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { EvidenceUploader } from './EvidenceUploader';
import { WasteTypeCombobox } from '../../items/components/WasteTypeCombobox';

type DischargeRow = { wasteTypeId: string; quantity: string; measurementUnitId: string };

const EMPTY_ROW: DischargeRow = { wasteTypeId: '', quantity: '', measurementUnitId: '' };
const NO_WASTE_TYPES: DriverWasteType[] = [];
const NO_UNITS: DriverMeasurementUnit[] = [];

export function CollectionRecordDialog({
    service,
    onOpenChange,
}: {
    service: DriverServiceItem | null;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <ResponsiveDialog open={!!service} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent className="sm:max-w-[40rem]">
                {service && <CollectionRecordForm service={service} onDone={() => onOpenChange(false)} />}
            </ResponsiveDialogContent>
        </ResponsiveDialog>
    );
}

const DischargeRowFields = memo(function DischargeRowFields({
    index,
    row,
    defaultUnitId,
    wasteTypes,
    wasteTypesLoading,
    units,
    unitsLoading,
    unitsUnavailable,
    hasNoUnits,
    canRemove,
    wasteEnabled,
    onChange,
    onRemove,
}: {
    wasteEnabled: boolean;
    index: number;
    row: DischargeRow;
    defaultUnitId: string;
    wasteTypes: DriverWasteType[];
    wasteTypesLoading: boolean;
    units: DriverMeasurementUnit[];
    unitsLoading: boolean;
    unitsUnavailable: boolean;
    hasNoUnits: boolean;
    canRemove: boolean;
    onChange: (index: number, patch: Partial<DischargeRow>) => void;
    onRemove: (index: number) => void;
}) {
    const unitId = row.measurementUnitId || defaultUnitId;
    const unitErrorId = `collection-unit-error-${index}`;
    const missingUnit = !unitId && (!!row.wasteTypeId || row.quantity.length > 0) && !hasNoUnits;
    const handleWasteType = useCallback((id: string) => onChange(index, { wasteTypeId: id }), [onChange, index]);

    return (
        <div className="grid min-w-0 gap-2 rounded-lg border p-2">
            <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                    <WasteTypeCombobox
                        options={wasteTypes}
                        value={row.wasteTypeId}
                        onChange={handleWasteType}
                        loading={wasteTypesLoading}
                        wasteEnabled={wasteEnabled}
                    />
                </div>
                {canRemove && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Quitar fila"
                        className="shrink-0 text-destructive hover:text-destructive"
                        onClick={() => onRemove(index)}
                    >
                        <Trash2 />
                    </Button>
                )}
            </div>
            <div className="grid min-w-0 gap-2 min-[360px]:grid-cols-[7rem_minmax(0,1fr)]">
                <Input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Cantidad"
                    aria-label="Cantidad"
                    className="w-full min-w-0"
                    value={row.quantity}
                    onChange={(e) => onChange(index, { quantity: e.target.value })}
                />
                <Select
                    value={unitId || undefined}
                    onValueChange={(value) => onChange(index, { measurementUnitId: value })}
                    disabled={unitsLoading || hasNoUnits || unitsUnavailable}
                >
                    <SelectTrigger
                        className="w-full min-w-0"
                        aria-label="Unidad de medida"
                        aria-invalid={missingUnit || undefined}
                        aria-describedby={missingUnit ? unitErrorId : undefined}
                    >
                        <SelectValue placeholder={unitsLoading ? 'Cargando unidades…' : 'Unidad de medida'} />
                    </SelectTrigger>
                    <SelectContent>
                        {units.map((unit) => (
                            <SelectItem key={unit.id} value={unit.id}>
                                {unit.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {missingUnit && (
                <p id={unitErrorId} className="text-xs text-destructive">
                    Selecciona la unidad de medida.
                </p>
            )}
        </div>
    );
});

function CollectionRecordForm({ service, onDone }: { service: DriverServiceItem; onDone: () => void }) {
    const wasteEnabled = useQuery(driverProfileQueryOptions()).data?.organization.wasteEnabled ?? true;
    const [manifestNumber, setManifestNumber] = useState('');
    const [photos, setPhotos] = useState<File[]>([]);
    const [discharges, setDischarges] = useState<DischargeRow[]>(() =>
        service.wasteTypes.length > 0
            ? service.wasteTypes.map((type) => ({ ...EMPTY_ROW, wasteTypeId: type.id }))
            : [EMPTY_ROW],
    );
    const wasteTypes = useQuery(driverWasteTypesQueryOptions(service.id));
    const measurementUnits = useQuery(driverMeasurementUnitsQueryOptions());
    const record = useRecordCollection();

    const units = measurementUnits.data ?? NO_UNITS;
    const defaultUnitId = units.length === 1 ? units[0].id : '';
    const hasNoUnits = measurementUnits.isSuccess && units.length === 0;
    const unitOf = (row: DischargeRow) => row.measurementUnitId || defaultUnitId;
    const isComplete = (row: DischargeRow) => !!row.wasteTypeId && Number(row.quantity) > 0 && !!unitOf(row);

    const canSubmit =
        discharges.length > 0 &&
        discharges.every(isComplete) &&
        manifestNumber.trim().length > 0 &&
        photos.length >= DRIVER_COLLECTION_PHOTO_MIN_COUNT;

    const updateRow = useCallback((index: number, patch: Partial<DischargeRow>) => {
        setDischarges((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    }, []);

    const removeRow = useCallback((index: number) => {
        setDischarges((rows) => rows.filter((_, i) => i !== index));
    }, []);

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!canSubmit) return;
        void record.record(
            {
                serviceId: service.id,
                serviceName: service.clientName ?? service.label ?? 'Servicio',
                photos,
                manifestNumber: manifestNumber.trim(),
                discharges: discharges.map((row) => ({
                    wasteTypeId: row.wasteTypeId,
                    quantity: Number(row.quantity),
                    measurementUnitId: unitOf(row),
                })),
            },
            onDone,
        );
    }

    return (
        <>
            <DialogHeader>
                <DialogTitle>Registro de recolección</DialogTitle>
                <DialogDescription>
                    {service.clientName ?? service.label ?? 'Este servicio'} se completará al confirmar el registro.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4">
                {record.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(record.error as ApiError).message ?? 'No se pudo registrar la recolección.'}
                        </AlertDescription>
                    </Alert>
                )}
                <div className="grid min-w-0 gap-2">
                    <div className="flex items-center justify-between gap-2">
                        <Label>Residuo, cantidad y unidad</Label>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDischarges((rows) => [...rows, EMPTY_ROW])}
                        >
                            <Plus />
                            Agregar
                        </Button>
                    </div>
                    {hasNoUnits && (
                        <p className="text-xs text-destructive">
                            Tu organización no tiene unidades de medida configuradas. Contacta a tu supervisor.
                        </p>
                    )}
                    {measurementUnits.isError && (
                        <p className="text-xs text-destructive">
                            No se pudieron cargar las unidades de medida. Cierra y vuelve a abrir el registro.
                        </p>
                    )}
                    {wasteTypes.data?.length === 0 && (
                        <p className="text-xs text-destructive">{CLIENT_WITHOUT_WASTE_TYPES_MESSAGE}</p>
                    )}
                    {wasteTypes.isError && (
                        <p className="text-xs text-destructive">
                            No se pudieron cargar los tipos de residuo. Cierra y vuelve a abrir el registro.
                        </p>
                    )}
                    {discharges.map((row, index) => (
                        <DischargeRowFields
                            key={index}
                            index={index}
                            row={row}
                            defaultUnitId={defaultUnitId}
                            wasteEnabled={wasteEnabled}
                            wasteTypes={wasteTypes.data ?? NO_WASTE_TYPES}
                            wasteTypesLoading={wasteTypes.isPending}
                            units={units}
                            unitsLoading={measurementUnits.isPending}
                            unitsUnavailable={measurementUnits.isError}
                            hasNoUnits={hasNoUnits}
                            canRemove={discharges.length > 1}
                            onChange={updateRow}
                            onRemove={removeRow}
                        />
                    ))}
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="collection-manifest">Número de manifiesto</Label>
                    <Input
                        id="collection-manifest"
                        value={manifestNumber}
                        onChange={(e) => setManifestNumber(e.target.value)}
                        autoComplete="off"
                    />
                </div>
                <div className="grid gap-2">
                    <Label id="collection-photos-label">Evidencias de la recolección</Label>
                    <EvidenceUploader
                        files={photos}
                        onChange={setPhotos}
                        disabled={record.isBusy}
                        labelId="collection-photos-label"
                    />
                </div>
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={record.isBusy}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={!canSubmit || record.isBusy}>
                        {record.preparing ? 'Preparando evidencias…' : record.isBusy ? 'Guardando…' : 'Confirmar recolección'}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
