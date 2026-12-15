import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { OrganizationBranding } from '@repo/shared';
import { AlertCircle, Upload, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { useOrganizationBranding, useInvalidateBranding } from '../../../../lib/org-branding';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
import { Badge } from '../../../../components/ui/badge';
import { useOnlineStatus } from '../../../../hooks/use-online-status';

const LOGO_MIME_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
const LOGO_MAX_BYTES = 500_000;

type BrandingForm = {
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
};

function toForm(branding: OrganizationBranding): BrandingForm {
    return {
        logoUrl: branding.logoUrl ?? null,
        primaryColor: branding.primaryColor ?? '',
        secondaryColor: branding.secondaryColor ?? '',
    };
}

export function OrganizationBrandingForm() {
    const { data: branding, isPending } = useOrganizationBranding();

    if (isPending || !branding) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Apariencia de la organización</CardTitle>
                    <CardDescription>
                        Personaliza los colores y el logo que ven los miembros activos.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-32 w-full" />
                </CardContent>
            </Card>
        );
    }

    return <BrandEditor key={branding.logoUrl ?? '_empty'} branding={branding} />;
}

function BrandEditor({ branding }: { branding: OrganizationBranding }) {
    const isOnline = useOnlineStatus();
    const invalidateBranding = useInvalidateBranding();
    const [form, setForm] = useState<BrandingForm>(() => toForm(branding));
    const [logoError, setLogoError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    function handleFile(file: File) {
        setLogoError(null);
        if (!LOGO_MIME_TYPES.includes(file.type)) {
            setLogoError('Formato no soportado. Usa PNG, JPG, SVG o WebP.');
            return;
        }
        if (file.size > LOGO_MAX_BYTES) {
            setLogoError('El logo no puede pesar más de 500 KB.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result;
            if (typeof result === 'string') {
                setForm((prev) => ({ ...prev, logoUrl: result }));
            }
        };
        reader.readAsDataURL(file);
    }

    const save = useMutation({
        mutationFn: () => apiClient.patch<OrganizationBranding>('/api/organization/branding', form),
        onSuccess: async () => {
            toast.success('Apariencia actualizada.');
            authClient.$store.notify('$activeOrgSignal');
            authClient.$store.notify('$listOrg');
            await invalidateBranding();
        },
        onError: (error) =>
            toast.error((error as ApiError).message ?? 'No se pudo actualizar la apariencia.'),
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate();
    }

    const labelClass = 'text-sm font-medium text-foreground';

    return (
        <Card>
            <CardHeader>
                <CardTitle>Apariencia de la organización</CardTitle>
                <CardDescription>
                    Personaliza los colores y el logo que ven los miembros activos.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                    {save.error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>
                                {(save.error as ApiError).message ??
                                    'No se pudo actualizar la apariencia.'}
                            </AlertDescription>
                        </Alert>
                    )}

                    <section className="flex flex-col gap-3">
                        <h3 className={labelClass}>Logo</h3>
                        <p className="text-xs text-muted-foreground">
                            Se muestra junto al nombre en el panel lateral. Si lo quitas, vuelve a aparecer
                            el icono por defecto. Formatos: PNG, JPG, SVG o WebP; hasta 500 KB.
                        </p>

                        <div className="flex items-center gap-4">
                            <div className="flex size-14 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
                                {form.logoUrl ? (
                                    <img
                                        src={form.logoUrl}
                                        alt="Vista previa del logo"
                                        className="size-full object-contain"
                                    />
                                ) : (
                                    <span className="text-xs text-muted-foreground">Sin logo</span>
                                )}
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={LOGO_MIME_TYPES.join(',')}
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) handleFile(file);
                                }}
                            />
                            <div className="flex flex-col gap-2">
                                <div className="flex gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <Upload />
                                        {form.logoUrl ? 'Reemplazar' : 'Cargar archivo'}
                                    </Button>
                                    {form.logoUrl && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() =>
                                                setForm((prev) => ({ ...prev, logoUrl: null }))
                                            }
                                        >
                                            <Trash2 />
                                            Quitar
                                        </Button>
                                    )}
                                </div>
                                {logoError && (
                                    <span className="text-xs text-destructive">{logoError}</span>
                                )}
                            </div>
                        </div>
                    </section>

                    <section className="flex flex-col gap-3">
                        <h3 className={labelClass}>Colores</h3>
                        <p className="text-xs text-muted-foreground">
                            Cambian botones primarios y secundarios. Los estados de las solicitudes y
                            otras badges semánticas usan su propia paleta y no se ven afectados. Deja un
                            campo vacío para usar el valor por defecto.
                        </p>

                        <div className="flex flex-wrap gap-6">
                            <ColorField
                                id="branding-primary"
                                label="Color primario"
                                value={form.primaryColor}
                                onChange={(value) =>
                                    setForm((prev) => ({ ...prev, primaryColor: value }))
                                }
                            />
                            <ColorField
                                id="branding-secondary"
                                label="Color secundario"
                                value={form.secondaryColor}
                                onChange={(value) =>
                                    setForm((prev) => ({ ...prev, secondaryColor: value }))
                                }
                            />
                        </div>
                    </section>

                    <section className="flex flex-col gap-3">
                        <h3 className={labelClass}>Vista previa</h3>
                        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-4">
                            <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-lg">
                                {form.logoUrl ? (
                                    <img
                                        src={form.logoUrl}
                                        alt=""
                                        className="size-full object-contain"
                                    />
                                ) : (
                                    <span
                                        className="size-full"
                                        style={{
                                            backgroundColor: form.primaryColor || 'color-mix(in oklab, var(--primary) 30%, transparent)',
                                        }}
                                        aria-hidden="true"
                                    />
                                )}
                            </div>
                            <span className="text-sm font-semibold text-foreground">
                                Organización
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                style={
                                    form.primaryColor
                                        ? { backgroundColor: form.primaryColor }
                                        : undefined
                                }
                            >
                                Primario
                            </Button>
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                style={
                                    form.secondaryColor
                                        ? { backgroundColor: form.secondaryColor }
                                        : undefined
                                }
                            >
                                Secundario
                            </Button>
                            <Badge variant="default">Estado</Badge>
                        </div>
                    </section>

                    <p className="text-xs text-muted-foreground">
                        Los botones de <strong>Estado</strong> (activo/inactivo, estatus de solicitudes)
                        mantienen sus colores semánticos fijos — solo los primarios y secundarios quedan
                        personalizados aquí.
                    </p>

                    <div className="flex flex-wrap justify-end gap-2">
                        <Button type="submit" disabled={save.isPending || !isOnline}>
                            {save.isPending ? 'Guardando…' : 'Guardar cambios'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}

function ColorField({
    id,
    label,
    value,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex items-center gap-2">
                <input
                    id={id}
                    type="color"
                    value={value || '#000000'}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label={`${label} (selector de color)`}
                    className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
                />
                <Input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder="#ff8a00"
                    className="w-32 font-mono text-xs"
                    aria-label={`${label} (código hex)`}
                />
                {value && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}>
                        Restablecer
                    </Button>
                )}
            </div>
        </div>
    );
}