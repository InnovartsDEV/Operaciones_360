import { useMemo } from 'react';
import type { Zone } from '@repo/shared';
import { motion } from 'motion/react';
import { fadeUp } from '../../../../lib/motion';
import { Badge } from '../../../../components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '../../../../components/ui/card';

export function ZoneHierarchy({ zones }: { zones: Zone[] }) {
    const { byParent, roots } = useMemo(() => {
        const byParent = new Map<string | null, Zone[]>();
        for (const zone of zones) {
            const siblings = byParent.get(zone.parentId) ?? [];
            siblings.push(zone);
            byParent.set(zone.parentId, siblings);
        }
        return { byParent, roots: byParent.get(null) ?? [] };
    }, [zones]);

    function renderNode(zone: Zone) {
        const children = byParent.get(zone.id) ?? [];
        return (
            <div key={zone.id} className="flex flex-col items-center">
                <ZoneNode zone={zone} />
                {children.length > 0 && (
                    <div className="flex flex-col items-center">
                        <div className="h-5 w-px bg-border" aria-hidden="true" />
                        <div className="flex items-start gap-8 border-t border-border pt-5">
                            {children.map((child) => (
                                <div key={child.id} className="flex flex-col items-center">
                                    <div className="-mt-5 h-5 w-px bg-border" aria-hidden="true" />
                                    {renderNode(child)}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="overflow-x-auto rounded-lg border border-border bg-background p-6"
        >
            {roots.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                    Crea zonas y asígnales una zona padre para armar la jerarquía.
                </p>
            )}

            {roots.length > 0 && (
                <div className="flex items-start justify-center gap-10">{roots.map(renderNode)}</div>
            )}
        </motion.div>
    );
}

function ZoneNode({ zone }: { zone: Zone }) {
    return (
        <Card size="sm" className="min-w-47.5">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                    <span className="truncate">{zone.name}</span>
                </CardTitle>
                <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">{zone.code}</span>
                    <Badge variant={zone.active ? 'default' : 'outline'}>{zone.active ? 'Activa' : 'Inactiva'}</Badge>
                </div>
            </CardHeader>
            {zone.description && (
                <CardContent>
                    <p className="text-xs text-muted-foreground">{zone.description}</p>
                </CardContent>
            )}
        </Card>
    );
}
