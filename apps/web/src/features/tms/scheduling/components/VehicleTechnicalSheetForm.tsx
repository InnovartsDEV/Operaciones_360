import { useRef, useState, type FormEvent } from 'react';
import {
    normalizeVehiclePlate,
    saveVehicleTechnicalSheetSchema,
    VEHICLE_REGISTRATION_CARD_OCR_MIME_TYPES,
    VEHICLE_TECHNICAL_SHEET_DATE_FIELDS,
    VEHICLE_TECHNICAL_SHEET_FIELDS,
    VEHICLE_TECHNICAL_SHEET_INTEGER_FIELDS,
    VEHICLE_TECHNICAL_SHEET_LABELS,
    type VehicleTechnicalSheetField,
    type VehicleTechnicalSheetView,
} from '@repo/shared';
import {
    AlertCircle,
    AlertTriangle,
    Camera,
    ChevronLeft,
    ChevronRight,
    Loader2,
    Paperclip,
    Sparkles,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
    stepOfField,
    VEHICLE_TECHNICAL_SHEET_GROUPS,
    VEHICLE_TECHNICAL_SHEET_STEPS,
    type VehicleTechnicalSheetStepId,
} from '@/features/tms/fleet/lib/vehicle-technical-sheet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOnlineStatus } from '../../../../hooks/use-online-status';
import { useSaveVehicleTechnicalSheet, useScanVehicleRegistrationCard } from '../api/hooks';

type FormValues = Record<VehicleTechnicalSheetField, string>;

const CARD_STORAGE_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const OCR_ACCEPT = VEHICLE_REGISTRATION_CARD_OCR_MIME_TYPES.join(',');
const CARD_ACCEPT = CARD_STORAGE_MIME_TYPES.join(',');
const ACTION_BUTTON_CLASS = 'w-full sm:w-auto sm:min-w-32';

const isIntegerField = (field: VehicleTechnicalSheetField) =>
    (VEHICLE_TECHNICAL_SHEET_INTEGER_FIELDS as readonly string[]).includes(field);
const isDateField = (field: VehicleTechnicalSheetField) =>
    (VEHICLE_TECHNICAL_SHEET_DATE_FIELDS as readonly string[]).includes(field);

function toFormValues(sheet: VehicleTechnicalSheetView | null): FormValues {
    return Object.fromEntries(
        VEHICLE_TECHNICAL_SHEET_FIELDS.map((field) => {
            const value = sheet?.[field];
            return [field, value === null || value === undefined ? '' : String(value)];
        }),
    ) as FormValues;
}

function toPayload(values: FormValues) {
    return Object.fromEntries(
        VEHICLE_TECHNICAL_SHEET_FIELDS.map((field) => {
            const raw = values[field].trim();
            if (!raw) return [field, null];
            if (isIntegerField(field)) {
                const digits = raw.replace(/[.\s]/g, '');
                return [field, /^\d+$/.test(digits) ? Number(digits) : Number.NaN];
            }
            return [field, raw];
        }),
    );
}

function FilePickerRow({
    label,
    hint,
    file,
    accept,
    capture,
    disabled,
    emptyText,
    actionText,
    onChange,
}: {
    label: string;
    hint?: string;
    file: File | null;
    accept: string;
    capture?: 'environment';
    disabled: boolean;
    emptyText: string;
    actionText: string;
    onChange: (file: File | null) => void;
}) {
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{label}</span>
            <input
                ref={inputRef}
                type="file"
                accept={accept}
                capture={capture}
                className="sr-only"
                tabIndex={-1}
                disabled={disabled}
                onChange={(event) => {
                    onChange(event.target.files?.[0] ?? null);
                    event.target.value = '';
                }}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border px-2.5 text-sm">
                    {capture ? (
                        <Camera className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                        <Paperclip className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className={cn('min-w-0 flex-1 truncate', !file && 'text-muted-foreground')}>
                        {file ? file.name : emptyText}
                    </span>
                    {file && (
                        <button
                            type="button"
                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                            disabled={disabled}
                            aria-label={`Quitar ${label.toLowerCase()}`}
                            onClick={() => onChange(null)}
                        >
                            <X className="size-3.5" />
                        </button>
                    )}
                </div>
                <Button
                    type="button"
                    variant="outline"
                    className={ACTION_BUTTON_CLASS}
                    disabled={disabled}
                    onClick={() => inputRef.current?.click()}
                >
                    {capture ? <Camera /> : <Paperclip />}
                    {file ? 'Cambiar' : actionText}
                </Button>
            </div>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export function VehicleTechnicalSheetForm({
    vehicleId,
    vehiclePlate,
    sheet,
    onDone,
}: {
    vehicleId: string;
    vehiclePlate: string;
    sheet: VehicleTechnicalSheetView | null;
    onDone: () => void;
}) {
    const isOnline = useOnlineStatus();
    const scan = useScanVehicleRegistrationCard();
    const save = useSaveVehicleTechnicalSheet(vehicleId);
    const [step, setStep] = useState<VehicleTechnicalSheetStepId>('card');
    const [values, setValues] = useState<FormValues>(() => toFormValues(sheet));
    const [aiFields, setAiFields] = useState<Set<VehicleTechnicalSheetField>>(new Set());
    const [front, setFront] = useState<File | null>(null);
    const [back, setBack] = useState<File | null>(null);
    const [cardFile, setCardFile] = useState<File | null>(null);
    const [scanWarnings, setScanWarnings] = useState<string[]>([]);
    const [scanError, setScanError] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);

    const busy = scan.isPending || save.isPending;
    const readPlate = values.plate.trim() ? normalizeVehiclePlate(values.plate) : '';
    const plateMismatch = readPlate !== '' && readPlate !== normalizeVehiclePlate(vehiclePlate);
    const stepIndex = VEHICLE_TECHNICAL_SHEET_STEPS.findIndex((item) => item.id === step);
    const prevStep = VEHICLE_TECHNICAL_SHEET_STEPS[stepIndex - 1]?.id;
    const nextStep = VEHICLE_TECHNICAL_SHEET_STEPS[stepIndex + 1]?.id;

    const aiCountByStep = (id: VehicleTechnicalSheetStepId) =>
        VEHICLE_TECHNICAL_SHEET_GROUPS.find((group) => group.id === id)?.fields.filter((field) => aiFields.has(field))
            .length ?? 0;

    const setField = (field: VehicleTechnicalSheetField, value: string) => {
        setValues((current) => ({ ...current, [field]: value }));
        setAiFields((current) => {
            if (!current.has(field)) return current;
            const next = new Set(current);
            next.delete(field);
            return next;
        });
    };

    const handleScan = async () => {
        if (!front) return;
        setScanError(null);
        setScanWarnings([]);
        try {
            const result = await scan.mutateAsync(back ? [front, back] : [front]);
            const filled = new Set<VehicleTechnicalSheetField>();
            setValues((current) => {
                const next = { ...current };
                for (const field of VEHICLE_TECHNICAL_SHEET_FIELDS) {
                    const value = result.fields[field];
                    if (value === null || value === undefined) continue;
                    next[field] = String(value);
                    filled.add(field);
                }
                return next;
            });
            setAiFields(filled);
            setScanWarnings(result.warnings);
            if (!cardFile && CARD_STORAGE_MIME_TYPES.includes(front.type)) setCardFile(front);
            if (filled.size > 0) {
                toast.success(`Se llenaron ${filled.size} campos. Revísalos antes de guardar.`);
                if (result.warnings.length === 0) setStep('identification');
            }
        } catch (error) {
            setScanError((error as ApiError).message ?? 'No se pudo leer la tarjeta.');
        }
    };

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        setFormError(null);
        const parsed = saveVehicleTechnicalSheetSchema.safeParse({
            ...toPayload(values),
            extractedByOcr: aiFields.size > 0 || (sheet?.extractedByOcr ?? false),
        });
        if (!parsed.success) {
            const issue = parsed.error.issues[0];
            const field = issue.path[0] as VehicleTechnicalSheetField | undefined;
            const known = field && field in VEHICLE_TECHNICAL_SHEET_LABELS ? field : null;
            setFormError(known ? `${VEHICLE_TECHNICAL_SHEET_LABELS[known]}: ${issue.message}` : issue.message);
            if (known) setStep(stepOfField(known));
            return;
        }
        try {
            await save.mutateAsync({ data: parsed.data, card: cardFile });
            onDone();
        } catch (error) {
            setFormError((error as ApiError).message ?? 'No se pudo guardar la hoja de vida.');
        }
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Tabs
                value={step}
                onValueChange={(value) => setStep(value as VehicleTechnicalSheetStepId)}
                className="gap-4"
            >
                <TabsList className="w-full">
                    {VEHICLE_TECHNICAL_SHEET_STEPS.map((item, index) => {
                        const aiCount = aiCountByStep(item.id);
                        return (
                            <TabsTrigger key={item.id} value={item.id} className="gap-1.5 px-2.5">
                                <span className="flex size-4 items-center justify-center rounded-full bg-muted-foreground/15 text-[10px] tabular-nums">
                                    {index + 1}
                                </span>
                                {item.title}
                                {aiCount > 0 && (
                                    <span
                                        className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1 text-[10px] text-primary"
                                        aria-label={`${aiCount} campos leídos con IA`}
                                    >
                                        <Sparkles className="size-2.5" />
                                        {aiCount}
                                    </span>
                                )}
                            </TabsTrigger>
                        );
                    })}
                </TabsList>

                <TabsContent value="card" className="flex flex-col gap-4">
                    <p className="text-sm text-muted-foreground">
                        Toma una foto nítida del frente y, si puedes, del reverso. La IA llena los demás pasos y tú los
                        revisas. Ningún paso es obligatorio: también puedes llenarlos a mano.
                    </p>
                    <FilePickerRow
                        label="Frente de la tarjeta"
                        file={front}
                        accept={OCR_ACCEPT}
                        capture="environment"
                        disabled={busy}
                        emptyText="Sin foto"
                        actionText="Tomar foto"
                        onChange={setFront}
                    />
                    <FilePickerRow
                        label="Reverso (opcional)"
                        hint="Trae potencia, puertas, fechas y organismo de tránsito."
                        file={back}
                        accept={OCR_ACCEPT}
                        capture="environment"
                        disabled={busy}
                        emptyText="Sin foto"
                        actionText="Tomar foto"
                        onChange={setBack}
                    />
                    <div className="flex justify-end">
                        <Button
                            type="button"
                            className={ACTION_BUTTON_CLASS}
                            disabled={!front || busy || !isOnline}
                            onClick={handleScan}
                        >
                            {scan.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
                            {scan.isPending ? 'Leyendo tarjeta…' : 'Leer tarjeta con IA'}
                        </Button>
                    </div>
                    {scanError && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{scanError} Puedes llenar los datos a mano.</AlertDescription>
                        </Alert>
                    )}
                    {scanWarnings.length > 0 && (
                        <Alert>
                            <AlertTriangle />
                            <AlertDescription>
                                <ul className="list-disc space-y-0.5 pl-4">
                                    {scanWarnings.map((warning) => (
                                        <li key={warning}>{warning}</li>
                                    ))}
                                </ul>
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="border-t border-border pt-4">
                        <FilePickerRow
                            label="Archivo de soporte"
                            hint="PDF, JPG o PNG. Se guarda con la hoja de vida, sin vencimiento."
                            file={cardFile}
                            accept={CARD_ACCEPT}
                            disabled={busy}
                            emptyText={sheet?.card ? `Actual: ${sheet.card.fileName}` : 'Sin archivo adjunto'}
                            actionText={sheet?.card ? 'Reemplazar' : 'Adjuntar'}
                            onChange={setCardFile}
                        />
                    </div>
                </TabsContent>

                {VEHICLE_TECHNICAL_SHEET_GROUPS.map((group) => (
                    <TabsContent key={group.id} value={group.id} className="flex flex-col gap-4">
                        {group.id === 'identification' && plateMismatch && (
                            <Alert>
                                <AlertTriangle />
                                <AlertDescription>
                                    La placa de la tarjeta ({readPlate}) no coincide con la del vehículo ({vehiclePlate}
                                    ). Verifica que sea la tarjeta correcta.
                                </AlertDescription>
                            </Alert>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                            {group.fields.map((field) => {
                                const id = `tech-sheet-${field}`;
                                const fromAi = aiFields.has(field);
                                return (
                                    <div
                                        key={field}
                                        className={cn('grid gap-1.5', field === 'ownerName' && 'sm:col-span-2')}
                                    >
                                        <Label htmlFor={id} className="flex items-center gap-1.5">
                                            {VEHICLE_TECHNICAL_SHEET_LABELS[field]}
                                            {fromAi && (
                                                <span className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1 text-[10px] font-medium text-primary">
                                                    <Sparkles className="size-2.5" />
                                                    IA
                                                </span>
                                            )}
                                        </Label>
                                        <Input
                                            id={id}
                                            type={isDateField(field) ? 'date' : 'text'}
                                            inputMode={isIntegerField(field) ? 'numeric' : undefined}
                                            value={values[field]}
                                            disabled={busy}
                                            className={cn(fromAi && 'border-primary/50 bg-primary/5')}
                                            onChange={(event) => setField(field, event.target.value)}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>

            {formError && (
                <Alert variant="destructive">
                    <AlertCircle />
                    <AlertDescription>{formError}</AlertDescription>
                </Alert>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button
                    type="button"
                    variant="ghost"
                    className={ACTION_BUTTON_CLASS}
                    disabled={save.isPending}
                    onClick={onDone}
                >
                    Cancelar
                </Button>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button
                        type="button"
                        variant="outline"
                        className={ACTION_BUTTON_CLASS}
                        disabled={!prevStep || busy}
                        onClick={() => prevStep && setStep(prevStep)}
                    >
                        <ChevronLeft />
                        Anterior
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        className={ACTION_BUTTON_CLASS}
                        disabled={!nextStep || busy}
                        onClick={() => nextStep && setStep(nextStep)}
                    >
                        Siguiente
                        <ChevronRight />
                    </Button>
                    <Button type="submit" className={ACTION_BUTTON_CLASS} disabled={busy || !isOnline}>
                        {save.isPending && <Loader2 className="animate-spin" />}
                        {save.isPending ? 'Guardando…' : 'Guardar'}
                    </Button>
                </div>
            </div>
        </form>
    );
}
