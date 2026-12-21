import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser } from 'lucide-react';
import { Button } from '../../../../components/ui/button';

type Point = { x: number; y: number };

type SignaturePadProps = {
    file: File | null;
    onChange: (file: File | null) => void;
    disabled?: boolean;
    labelId?: string;
};

export function SignaturePad({ file, onChange, disabled = false, labelId }: SignaturePadProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const strokesRef = useRef<Point[][]>([]);
    const activeStrokeRef = useRef<Point[] | null>(null);
    const exportVersionRef = useRef(0);
    const [hasStrokes, setHasStrokes] = useState(false);

    const redraw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width));
        const height = Math.max(1, Math.round(rect.height));
        const ratio = window.devicePixelRatio || 1;
        const pixelWidth = Math.round(width * ratio);
        const pixelHeight = Math.round(height * ratio);
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
            canvas.width = pixelWidth;
            canvas.height = pixelHeight;
        }
        const context = canvas.getContext('2d');
        if (!context) return;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.strokeStyle = '#111827';
        context.lineWidth = 2.5;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        for (const stroke of strokesRef.current) {
            if (stroke.length === 0) continue;
            context.beginPath();
            context.moveTo(stroke[0].x, stroke[0].y);
            if (stroke.length === 1) {
                context.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
            } else {
                for (let index = 1; index < stroke.length; index += 1) {
                    context.lineTo(stroke[index].x, stroke[index].y);
                }
            }
            context.stroke();
        }
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const observer = new ResizeObserver(() => redraw());
        observer.observe(canvas);
        redraw();
        return () => observer.disconnect();
    }, [redraw]);

    useEffect(() => {
        if (!file && strokesRef.current.length > 0) {
            strokesRef.current = [];
            activeStrokeRef.current = null;
            setHasStrokes(false);
            redraw();
        }
    }, [file, redraw]);

    const pointOf = (event: PointerEvent<HTMLCanvasElement>): Point => {
        const rect = event.currentTarget.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const exportPng = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const version = ++exportVersionRef.current;
        canvas.toBlob((blob) => {
            if (!blob || version !== exportVersionRef.current || strokesRef.current.length === 0) return;
            onChange(new File([blob], 'firma.png', { type: 'image/png' }));
        }, 'image/png');
    };

    const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
        if (disabled) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const stroke = [pointOf(event)];
        activeStrokeRef.current = stroke;
        strokesRef.current = [...strokesRef.current, stroke];
        exportVersionRef.current += 1;
        setHasStrokes(true);
        redraw();
    };

    const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
        if (disabled || !activeStrokeRef.current) return;
        event.preventDefault();
        activeStrokeRef.current.push(pointOf(event));
        redraw();
    };

    const finishStroke = (event: PointerEvent<HTMLCanvasElement>) => {
        if (!activeStrokeRef.current) return;
        event.preventDefault();
        activeStrokeRef.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        exportPng();
    };

    const clear = () => {
        strokesRef.current = [];
        activeStrokeRef.current = null;
        exportVersionRef.current += 1;
        setHasStrokes(false);
        redraw();
        onChange(null);
    };

    return (
        <div className="grid min-w-0 gap-2">
            <div className="relative overflow-hidden rounded-lg border border-dashed border-input bg-white">
                <canvas
                    ref={canvasRef}
                    role="img"
                    aria-label={labelId ? undefined : 'Firma de quien recibe'}
                    aria-labelledby={labelId}
                    aria-describedby="collection-signature-hint"
                    className="block h-40 w-full cursor-crosshair touch-none"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                />
                {!hasStrokes && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center text-xs text-muted-foreground">
                        Dibuja la firma con el dedo o el ratón
                    </span>
                )}
            </div>
            <div className="flex items-center justify-between gap-2">
                <p id="collection-signature-hint" className="text-xs text-muted-foreground">
                    La firma se guarda como imagen PNG.
                </p>
                <Button type="button" variant="outline" size="sm" disabled={disabled || !hasStrokes} onClick={clear}>
                    <Eraser />
                    Limpiar
                </Button>
            </div>
            <p className="sr-only" aria-live="polite">
                {hasStrokes ? 'Firma capturada.' : 'Sin firma.'}
            </p>
        </div>
    );
}
