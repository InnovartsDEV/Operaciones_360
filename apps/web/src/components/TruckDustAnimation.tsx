import { memo, type CSSProperties } from 'react';
import { Truck } from 'lucide-react';
import { cn } from '@/lib/utils';

const PARTICLES = [
    { size: 8, delay: 0, duration: 1.1, x: -28, y: -10, bottom: 9 },
    { size: 6, delay: 0.3, duration: 0.9, x: -22, y: -14, bottom: 11 },
    { size: 10, delay: 0.6, duration: 1.3, x: -34, y: -8, bottom: 8 },
    { size: 7, delay: 0.9, duration: 1.2, x: -30, y: -12, bottom: 10 },
];

function TruckDustAnimationComponent({ className }: { className?: string }) {
    return (
        <div
            aria-hidden="true"
            className={cn('relative isolate mx-auto h-12 w-40 overflow-hidden contain-paint', className)}
        >
            <div className="absolute inset-x-0 top-2 flex justify-center">
                <div className="truck-sway will-change-transform">
                    <div className="truck-rumble will-change-transform">
                        <Truck className="size-7 text-muted-foreground" />
                    </div>
                </div>
            </div>
            {PARTICLES.map((particle) => (
                <span
                    key={particle.delay}
                    className="truck-dust absolute left-16 rounded-full bg-[radial-gradient(circle,var(--muted-foreground)_0%,transparent_70%)] opacity-0 will-change-[transform,opacity]"
                    style={
                        {
                            width: particle.size,
                            height: particle.size,
                            bottom: particle.bottom,
                            animationDelay: `${particle.delay}s`,
                            animationDuration: `${particle.duration}s`,
                            '--dust-x': `${particle.x}px`,
                            '--dust-y': `${particle.y}px`,
                        } as CSSProperties
                    }
                />
            ))}
            <div className="truck-ground absolute bottom-2 left-0 h-0.5 w-[calc(100%+8px)] bg-[repeating-linear-gradient(90deg,var(--muted-foreground)_0_4px,transparent_4px_8px)] opacity-40 will-change-transform motion-reduce:hidden" />
        </div>
    );
}

export const TruckDustAnimation = memo(TruckDustAnimationComponent);
