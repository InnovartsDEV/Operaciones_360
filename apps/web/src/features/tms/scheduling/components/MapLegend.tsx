import { Factory } from 'lucide-react';

function LegendSwatch({ color, dashed }: { color: string; dashed?: boolean }) {
    return (
        <span
            className="inline-block h-0.5 w-4 shrink-0"
            style={{
                backgroundColor: dashed ? 'transparent' : color,
                borderTop: dashed ? `2px dashed ${color}` : undefined,
            }}
        />
    );
}

export function MapLegend({
    routeColor,
    showClientDestinations,
    showPlannedRoute,
}: {
    routeColor: string;
    showClientDestinations: boolean;
    showPlannedRoute: boolean;
}) {
    return (
        <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-col gap-1 rounded-md border border-border bg-background/90 px-2.5 py-2 text-xs text-muted-foreground shadow-sm">
            <div className="flex items-center gap-1.5">
                <LegendSwatch color={routeColor} />
                <span>Plantilla de la ruta</span>
            </div>
            <div className="flex items-center gap-1.5">
                <Factory className="size-3" />
                <span>Sitio de disposición</span>
            </div>
            {showClientDestinations && (
                <div className="flex items-center gap-1.5">
                    <LegendSwatch color="#64748b" dashed />
                    <span>Destino final del cliente</span>
                </div>
            )}
            {showPlannedRoute && (
                <>
                    <div className="flex items-center gap-1.5">
                        <LegendSwatch color="#7c3aed" dashed />
                        <span>Recorrido programado</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="inline-block size-3 shrink-0 rounded-[3px] border-2 border-dashed border-[#7c3aed]" />
                        <span>Ubicación aproximada</span>
                    </div>
                </>
            )}
        </div>
    );
}
