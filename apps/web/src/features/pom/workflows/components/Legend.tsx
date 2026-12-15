import { ExitChips } from './StageNode';
import { EDGE_COLOR } from '../lib/labels';

export function Legend() {
    const line = (color: string, width: number, dashed: boolean) => (
        <svg aria-hidden width="22" height="6" viewBox="0 0 22 6">
            <path d="M1 3h20" stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 4' : undefined} />
        </svg>
    );
    return (
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-border bg-card/95 px-3 py-1.5 text-xs text-foreground/80 shadow-xs">
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.track, 4, false)}Camino principal</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.MANUAL, 2, false)}La usa una persona</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.CLIENT, 2, false)}La usa el cliente</li>
            <li className="flex items-center gap-1.5">{line(EDGE_COLOR.SYSTEM, 2, true)}La mueve el sistema</li>
            <li className="flex items-center gap-1.5">
                <ExitChips
                    chips={[
                        { pair: 'a', label: 'Saltar', title: '', kind: 'jump' },
                        { pair: 'b', label: 'Volver', title: '', kind: 'back' },
                        { pair: 'c', label: 'Cerrar', title: '', kind: 'close' },
                        { pair: 'd', label: 'Rechazar', title: '', kind: 'cancel' },
                    ]}
                />
                Otras salidas: clic para verlas
            </li>
        </ul>
    );
}
