import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { OrganizationBranding } from '@repo/shared';
import { AlertCircle, Building2, Loader2, Palette, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { authClient } from '../../../../lib/auth-client';
import { extractLogoPalette, readableTextColor } from '../../../../lib/logo-palette';
import { useOrganizationBranding, useInvalidateBranding } from '../../../../lib/org-branding';
import { Button } from '../../../../components/ui/button';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import { Alert, AlertDescription } from '../../../../components/ui/alert';
import { Skeleton } from '../../../../components/ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../../components/ui/card';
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
                <CardContent className="grid gap-4 lg:grid-cols-2">
                    <div className="flex flex-col gap-3">
                        <Skeleton className="h-16 w-full" />
                        <Skeleton className="h-16 w-full" />
                    </div>
                    <Skeleton className="h-64 w-full" />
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
    const [palette, setPalette] = useState<string[]>([]);
    const [paletteError, setPaletteError] = useState<string | null>(null);
    const [isExtracting, setIsExtracting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    async function suggestPalette(logoUrl: string) {
        setIsExtracting(true);
        setPaletteError(null);
        try {
            const colors = await extractLogoPalette(logoUrl);
            if (colors.length === 0) {
                setPalette([]);
                setPaletteError('No se detectaron colores en el logo.');
                return;
            }
            setPalette(colors);
            setForm((prev) => ({
                ...prev,
                primaryColor: colors[0],
                secondaryColor: colors[1] ?? prev.secondaryColor,
            }));
        } catch {
            setPalette([]);
            setPaletteError('No se pudieron leer los colores del logo.');
        } finally {
            setIsExtracting(false);
        }
    }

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
            if (typeof result !== 'string') return;
            setForm((prev) => ({ ...prev, logoUrl: result }));
            void suggestPalette(result);
        };
        reader.readAsDataURL(file);
    }

    function removeLogo() {
        setForm((prev) => ({ ...prev, logoUrl: null }));
        setPalette([]);
        setPaletteError(null);
    }

    function applyPalette() {
        if (palette.length === 0) return;
        setForm((prev) => ({
            ...prev,
            primaryColor: palette[0],
            secondaryColor: palette[1] ?? palette[0],
        }));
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

    const sectionClass = 'flex flex-col gap-3 rounded-lg border border-border p-4';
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
                <form
                    onSubmit={handleSubmit}
                    className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]"
                >
                    <div className="flex min-w-0 flex-col gap-4">
                        {save.error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>
                                    {(save.error as ApiError).message ??
                                        'No se pudo actualizar la apariencia.'}
                                </AlertDescription>
                            </Alert>
                        )}

                        <section className={sectionClass}>
                            <div className="flex flex-col gap-1">
                                <h3 className={labelClass}>Logo</h3>
                                <p className="text-xs text-muted-foreground">
                                    Se muestra junto al nombre en el panel lateral. Formatos: PNG,
                                    JPG, SVG o WebP; hasta 500 KB.
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-4">
                                <div className="flex size-16 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40">
                                    {form.logoUrl ? (
                                        <img
                                            src={form.logoUrl}
                                            alt="Vista previa del logo"
                                            className="size-full object-contain"
                                        />
                                    ) : (
                                        <Building2 className="size-6 text-muted-foreground" />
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
                                    <div className="flex flex-wrap gap-2">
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
                                                onClick={removeLogo}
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

                            {isExtracting && (
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Loader2 className="size-3.5 animate-spin" />
                                    Leyendo los colores del logo…
                                </div>
                            )}

                            {palette.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2">
                                    <Palette className="size-4 text-muted-foreground" />
                                    <span className="text-xs text-muted-foreground">
                                        Colores del logo:
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        {palette.map((color) => (
                                            <span
                                                key={color}
                                                title={color}
                                                className="size-5 rounded-full border border-border"
                                                style={{ backgroundColor: color }}
                                            />
                                        ))}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="ml-auto h-7"
                                        onClick={applyPalette}
                                    >
                                        Aplicar
                                    </Button>
                                </div>
                            )}

                            {paletteError && (
                                <span className="text-xs text-muted-foreground">{paletteError}</span>
                            )}
                        </section>

                        <section className={sectionClass}>
                            <div className="flex flex-col gap-1">
                                <h3 className={labelClass}>Colores</h3>
                                <p className="text-xs text-muted-foreground">
                                    El primario se usa en botones principales, enlaces y el
                                    elemento activo del menú. El secundario en botones y
                                    superficies alternas. Deja un campo vacío para usar el valor
                                    por defecto.
                                </p>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <ColorField
                                    id="branding-primary"
                                    label="Color primario"
                                    value={form.primaryColor}
                                    placeholder="#ff8a00"
                                    onChange={(value) =>
                                        setForm((prev) => ({ ...prev, primaryColor: value }))
                                    }
                                />
                                <ColorField
                                    id="branding-secondary"
                                    label="Color secundario"
                                    value={form.secondaryColor}
                                    placeholder="#18181b"
                                    onChange={(value) =>
                                        setForm((prev) => ({ ...prev, secondaryColor: value }))
                                    }
                                />
                            </div>
                        </section>

                        <div className="flex flex-wrap justify-end gap-2">
                            <Button type="submit" disabled={save.isPending || !isOnline}>
                                {save.isPending ? 'Guardando…' : 'Guardar cambios'}
                            </Button>
                        </div>
                    </div>

                    <aside className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-20">
                        <div className="flex flex-col gap-1">
                            <h3 className={labelClass}>Vista previa</h3>
                            <p className="text-xs text-muted-foreground">
                                Así se ven el panel y los controles con la configuración actual.
                            </p>
                        </div>
                        <BrandPreview
                            logoUrl={form.logoUrl}
                            primaryColor={form.primaryColor}
                            secondaryColor={form.secondaryColor}
                        />
                        <p className="text-xs text-muted-foreground">
                            Los estados (activo/inactivo, estatus de solicitudes) mantienen sus
                            colores semánticos fijos.
                        </p>
                    </aside>
                </form>
            </CardContent>
        </Card>
    );
}

function BrandPreview({
    logoUrl,
    primaryColor,
    secondaryColor,
}: {
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
}) {
    const primary = primaryColor || 'var(--primary)';
    const primaryForeground = primaryColor
        ? readableTextColor(primaryColor)
        : 'var(--primary-foreground)';
    const secondary = secondaryColor || 'var(--secondary)';
    const secondaryForeground = secondaryColor
        ? readableTextColor(secondaryColor)
        : 'var(--secondary-foreground)';
    const softPrimary = primaryColor
        ? `color-mix(in oklab, ${primaryColor} 14%, transparent)`
        : 'color-mix(in oklab, var(--primary) 14%, transparent)';

    const navItems = [
        { label: 'Inicio', active: false },
        { label: 'Solicitudes', active: true },
        { label: 'Clientes', active: false },
        { label: 'Vehículos', active: false },
    ];

    return (
        <div className="overflow-hidden rounded-lg border border-border bg-background">
            <div className="flex min-h-72">
                <aside className="flex w-32 shrink-0 flex-col gap-4 border-r border-border bg-sidebar p-3">
                    <div className="flex items-center gap-2">
                        <div className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                            {logoUrl ? (
                                <img src={logoUrl} alt="" className="size-full object-contain" />
                            ) : (
                                <Building2 className="size-4 text-muted-foreground" />
                            )}
                        </div>
                        <span className="truncate text-[11px] font-semibold text-sidebar-foreground">
                            Organización
                        </span>
                    </div>

                    <nav className="flex flex-col gap-1">
                        {navItems.map((item) => (
                            <div
                                key={item.label}
                                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[10px]"
                                style={
                                    item.active
                                        ? {
                                              backgroundColor: primary,
                                              color: primaryForeground,
                                          }
                                        : undefined
                                }
                            >
                                <span
                                    className="size-2 rounded-full"
                                    style={{
                                        backgroundColor: item.active
                                            ? primaryForeground
                                            : 'var(--muted-foreground)',
                                    }}
                                />
                                {item.label}
                            </div>
                        ))}
                    </nav>

                    <div className="mt-auto flex items-center gap-2 border-t border-border pt-2">
                        <div className="size-5 rounded-full bg-muted" />
                        <div className="flex flex-col">
                            <span className="text-[9px] font-medium">Ana Torres</span>
                            <span className="text-[8px] text-muted-foreground">Administrador</span>
                        </div>
                    </div>
                </aside>

                <div className="flex min-w-0 flex-1 flex-col">
                    <header className="flex items-center justify-between border-b border-border px-3 py-2">
                        <span className="text-[10px] text-muted-foreground">
                            Inicio / Solicitudes
                        </span>
                        <div className="size-5 rounded-full bg-muted" />
                    </header>

                    <div className="flex flex-1 flex-col gap-3 p-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-col">
                                <span className="text-xs font-semibold">Solicitudes</span>
                                <span className="text-[10px] text-muted-foreground">
                                    Gestiona tus solicitudes activas
                                </span>
                            </div>
                            <span
                                className="rounded-md px-2 py-1 text-[10px] font-medium"
                                style={{ backgroundColor: primary, color: primaryForeground }}
                            >
                                Nueva
                            </span>
                        </div>

                        <div className="rounded-md border border-border p-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-medium">
                                    Residuos aprovechables
                                </span>
                                <span
                                    className="rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                                    style={{ backgroundColor: softPrimary, color: primary }}
                                >
                                    Programada
                                </span>
                            </div>
                            <div className="mt-2 h-1.5 rounded-full bg-muted">
                                <div
                                    className="h-full w-2/3 rounded-full"
                                    style={{ backgroundColor: primary }}
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <span
                                className="rounded-md px-2 py-1 text-[10px] font-medium"
                                style={{ backgroundColor: primary, color: primaryForeground }}
                            >
                                Primario
                            </span>
                            <span
                                className="rounded-md px-2 py-1 text-[10px] font-medium"
                                style={{
                                    backgroundColor: secondary,
                                    color: secondaryForeground,
                                }}
                            >
                                Secundario
                            </span>
                            <span className="rounded-md border border-border px-2 py-1 text-[10px] font-medium">
                                Outline
                            </span>
                        </div>

                        <div className="mt-auto rounded-md bg-muted/50 p-2 text-[9px] text-muted-foreground">
                            El logo y los colores se aplican al panel, portales y correos de la
                            organización.
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ColorField({
    id,
    label,
    value,
    placeholder,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
}) {
    return (
        <div className="flex flex-col gap-2">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex items-center gap-2">
                <input
                    id={id}
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label={`${label} (selector de color)`}
                    className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-background p-1"
                />
                <Input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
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
