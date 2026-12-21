import { memo, useCallback, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    CLIENT_WITHOUT_WASTE_TYPES_MESSAGE,
    LEGACY_DRIVER_APP_SETTINGS,
    type DriverAppSettings,
    type DriverMeasurementUnit,
    type DriverServiceItem,
    type DriverWasteType,
} from '@repo/shared';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import {
    driverMeasurementUnitsQueryOptions,
    driverProfileQueryOptions,
    driverWasteTypesQueryOptions,
    useRecordCollection,
} from '../lib/driver-portal';
import { useDriverTerms } from '../lib/driver-terms';
import type { ApiError } from '../../../../lib/api-client';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Button } from '../../../../components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../../components/ui/dialog';
import { ResponsiveDialog, ResponsiveDialogContent } from '@/components/responsive-dialog';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../../components/ui/select';
import { EvidenceUploader } from './EvidenceUploader';
import { SignaturePad } from './SignaturePad';
import { WasteTypeCombobox } from '../../items/components/WasteTypeCombobox';
import { Skeleton } from '../../../../components/ui/skeleton';

type DischargeRow = { wasteTypeId: string; quantity: string; measurementUnitId: string };

const EMPTY_ROW: DischargeRow = { wasteTypeId: '', quantity: '', measurementUnitId: '' };
const NO_WASTE_TYPES: DriverWasteType[] = [];
const NO_UNITS: DriverMeasurementUnit[] = [];

function RequiredMark() {
    return (
        <span className="text-destructive" aria-hidden="true">
            {' '}
            *
        </span>
    );
}

export function CollectionRecordDialog({
    service,
    onOpenChange,
}: {
    service: DriverServiceItem | null;
    onOpenChange: (open: boolean) => void;
}) {
    const { data: profile, isPending } = useQuery(driverProfileQueryOptions());
    const settings = profile?.organization.driverApp ?? (isPending ? null : LEGACY_DRIVER_APP_SETTINGS);

    return (
        <ResponsiveDialog open={!!service} onOpenChange={onOpenChange}>
            <ResponsiveDialogContent className="sm:max-w-[40rem]">
                {service && settings && (
                    <CollectionRecordForm
                        service={service}
                        settings={settings}
                        onDone={() => onOpenChange(false)}
                    />
                )}
                {service && isPending && !settings && (
                    <div className="flex flex-col gap-3 p-1">
                        <Skeleton className="h-8 w-1/2" />
                        <Skeleton className="h-24 w-full" />
                        <Skeleton className="h-32 w-full" />
                    </div>
                )}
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

function CollectionRecordForm({
    service,
    settings,
    onDone,
}: {
    service: DriverServiceItem;
    settings: DriverAppSettings;
    onDone: () => void;
}) {
    const terms = useDriverTerms();
    const wasteEnabled = terms.wasteEnabled;
    const proof = settings.proofOfDelivery;
    const [manifestNumber, setManifestNumber] = useState('');
    const [receivedByName, setReceivedByName] = useState('');
    const [receivedByDocument, setReceivedByDocument] = useState('');
    const [signature, setSignature] = useState<File | null>(null);
    const [photos, setPhotos] = useState<File[]>([]);
    const [discharges, setDischarges] = useState<DischargeRow[]>(() => {
        if (settings.items === 'hidden') return [];
        if (service.wasteTypes.length > 0) {
            return service.wasteTypes.map((type) => ({ ...EMPTY_ROW, wasteTypeId: type.id }));
        }
        return settings.items === 'required' ? [EMPTY_ROW] : [];
    });
    const wasteTypes = useQuery(driverWasteTypesQueryOptions(service.id));
    const measurementUnits = useQuery(driverMeasurementUnitsQueryOptions());
    const record = useRecordCollection(terms);

    const units = measurementUnits.data ?? NO_UNITS;
    const defaultUnitId = units.length === 1 ? units[0].id : '';
    const hasNoUnits = measurementUnits.isSuccess && units.length === 0;
    const unitOf = (row: DischargeRow) => row.measurementUnitId || defaultUnitId;
    const isComplete = (row: DischargeRow) =>
        !!row.wasteTypeId && Number(row.quantity) > 0 && !!unitOf(row);

    const documentRequired = settings.document.mode === 'required';
    const itemsHidden = settings.items === 'hidden';
    const itemsRequired = settings.items === 'required';
    const itemsOptional = settings.items === 'optional';
    const itemsOk = itemsHidden
        ? true
        : itemsOptional
          ? discharges.length === 0 || discharges.every(isComplete)
          : discharges.length > 0 && discharges.every(isComplete);
    const proofNameRequired = proof.enabled && proof.name === 'required';
    const proofDocumentRequired = proof.enabled && proof.document === 'required';
    const proofSignatureRequired = proof.enabled && proof.signature === 'required';

    const canSubmit =
        itemsOk &&
        photos.length >= settings.photos.min &&
        (!documentRequired || manifestNumber.trim().length > 0) &&
        (!proofNameRequired || receivedByName.trim().length > 0) &&
        (!proofDocumentRequired || receivedByDocument.trim().length > 0) &&
        (!proofSignatureRequired || signature !== null);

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
                manifestNumber: settings.document.mode === 'hidden' ? '' : manifestNumber.trim(),
                receivedByName: proof.enabled ? receivedByName.trim() : '',
                receivedByDocument:
                    proof.enabled && proof.document !== 'hidden' ? receivedByDocument.trim() : '',
                signature: proof.enabled && proof.signature !== 'hidden' ? signature : null,
                discharges: itemsHidden
                    ? []
                    : discharges.map((row) => ({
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
                <DialogTitle>{terms.collectionRecordTitle}</DialogTitle>
                <DialogDescription>
                    {service.clientName ?? service.label ?? 'Este servicio'} se completará al confirmar el registro.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4">
                {record.error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertDescription>
                            {(record.error as ApiError).message ?? terms.collectionError}
                        </AlertDescription>
                    </Alert>
                )}
                {!itemsHidden && (
                    <div className="grid min-w-0 gap-2">
                        <div className="flex items-center justify-between gap-2">
                            <Label>
                                {terms.itemTitle}, cantidad y unidad
                                {itemsRequired && <RequiredMark />}
                            </Label>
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
                            <p className="text-xs text-destructive">
                                {terms.wasteEnabled
                                    ? CLIENT_WITHOUT_WASTE_TYPES_MESSAGE
                                    : 'La organización no tiene productos activos configurados.'}
                            </p>
                        )}
                        {wasteTypes.isError && (
                            <p className="text-xs text-destructive">
                                No se pudieron cargar los {terms.itemTypes}. Cierra y vuelve a abrir el registro.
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
                                canRemove={itemsOptional || discharges.length > 1}
                                onChange={updateRow}
                                onRemove={removeRow}
                            />
                        ))}
                    </div>
                )}
                {settings.document.mode !== 'hidden' && (
                    <div className="grid gap-2">
                        <Label htmlFor="collection-manifest">
                            {settings.document.label}
                            {documentRequired && <RequiredMark />}
                        </Label>
                        <Input
                            id="collection-manifest"
                            value={manifestNumber}
                            onChange={(e) => setManifestNumber(e.target.value)}
                            autoComplete="off"
                            required={documentRequired}
                            aria-required={documentRequired || undefined}
                        />
                    </div>
                )}
                <div className="grid gap-2">
                    <Label id="collection-photos-label">
                        {terms.collectionEvidenceTitle}
                        {settings.photos.min > 0 && (
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                                (mínimo {settings.photos.min})
                            </span>
                        )}
                    </Label>
                    <EvidenceUploader
                        files={photos}
                        onChange={setPhotos}
                        disabled={record.isBusy}
                        labelId="collection-photos-label"
                    />
                </div>
                {proof.enabled && (
                    <fieldset className="grid gap-3 rounded-lg border border-border p-3">
                        <legend className="px-1 text-sm font-medium">Recibido por</legend>
                        <div className="grid gap-2">
                            <Label htmlFor="collection-received-by">
                                Nombre de quien recibe
                                {proofNameRequired && <RequiredMark />}
                            </Label>
                            <Input
                                id="collection-received-by"
                                value={receivedByName}
                                onChange={(e) => setReceivedByName(e.target.value)}
                                autoComplete="off"
                                required={proofNameRequired}
                                aria-required={proofNameRequired || undefined}
                            />
                        </div>
                        {proof.document !== 'hidden' && (
                            <div className="grid gap-2">
                                <Label htmlFor="collection-received-document">
                                    Documento de quien recibe
                                    {proofDocumentRequired && <RequiredMark />}
                                </Label>
                                <Input
                                    id="collection-received-document"
                                    value={receivedByDocument}
                                    onChange={(e) => setReceivedByDocument(e.target.value)}
                                    autoComplete="off"
                                    required={proofDocumentRequired}
                                    aria-required={proofDocumentRequired || undefined}
                                />
                            </div>
                        )}
                        {proof.signature !== 'hidden' && (
                            <div className="grid gap-2">
                                <Label id="collection-signature-label">
                                    Firma de quien recibe
                                    {proofSignatureRequired && <RequiredMark />}
                                </Label>
                                <SignaturePad
                                    file={signature}
                                    onChange={setSignature}
                                    disabled={record.isBusy}
                                    labelId="collection-signature-label"
                                />
                            </div>
                        )}
                    </fieldset>
                )}
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={onDone} disabled={record.isBusy}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={!canSubmit || record.isBusy}>
                        {record.preparing
                            ? 'Preparando evidencias…'
                            : record.isBusy
                              ? 'Guardando…'
                              : terms.confirmCollection}
                    </Button>
                </DialogFooter>
            </form>
        </>
    );
}
