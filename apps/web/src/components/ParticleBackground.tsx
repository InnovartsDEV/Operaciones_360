import { memo, useEffect, useMemo, useState } from 'react';
import { Particles, ParticlesProvider, useParticlesProvider } from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';
import type { Engine, ISourceOptions } from '@tsparticles/engine';

async function initEngine(engine: Engine) {
    await loadSlim(engine);
}

function ParticleCanvas({ id, color }: { id: string; color: string }) {
    const { loaded } = useParticlesProvider();

    const options: ISourceOptions = useMemo(
        () => ({
            background: { color: { value: 'transparent' } },
            fpsLimit: 120,
            fullScreen: { enable: false },
            interactivity: {
                events: {
                    onHover: { enable: false },
                    onClick: { enable: false },
                    resize: { enable: true },
                },
            },
            particles: {
                number: {
                    density: { enable: true, width: 900, height: 900 },
                    value: 55,
                },
                color: { value: color },
                paint: {
                    fill: { enable: true, color: { value: color } },
                },
                shape: { type: 'circle' },
                opacity: { value: 0.55 },
                size: { value: 2.4 },
                links: {
                    enable: true,
                    distance: 130,
                    color,
                    opacity: 0.35,
                    width: 1,
                },
                move: {
                    enable: true,
                    speed: 1,
                    direction: 'right',
                    random: true,
                    straight: false,
                },
            },
            detectRetina: true,
        }),
        [color],
    );

    if (!loaded) return null;

    return <Particles id={id} options={options} className="pointer-events-none absolute inset-0 block h-full w-full" />;
}

export const ParticleBackground = memo(function ParticleBackground({
    id = 'tsparticles',
    color = '#055114',
}: {
    id?: string;
    color?: string;
}) {
    const [reducedMotion, setReducedMotion] = useState(
        () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );

    useEffect(() => {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        query.addEventListener('change', onChange);
        return () => query.removeEventListener('change', onChange);
    }, []);

    if (reducedMotion) return null;

    return (
        <ParticlesProvider init={initEngine}>
            <ParticleCanvas id={id} color={color} />
        </ParticlesProvider>
    );
});
