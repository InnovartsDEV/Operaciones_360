import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { ParticleBackground } from './ParticleBackground';
import { staggerContainer } from '../lib/motion';
import { useApplyAuthBranding, useAuthBranding } from '../lib/auth-branding';
import { useIsMobile } from '../hooks/use-mobile';

export function AuthLayout({ children }: { children: ReactNode }) {
    const branding = useAuthBranding();
    const isMobile = useIsMobile();
    useApplyAuthBranding(branding);

    return (
        <div className="flex min-h-svh bg-background font-sans">
            <div
                className="relative hidden flex-col justify-between overflow-hidden lg:flex lg:w-1/2"
                style={{
                    background: `linear-gradient(135deg, ${branding.authGradientFrom} 0%, ${branding.authGradientTo} 100%)`,
                }}
            >
                <div className="flex h-full w-full flex-col items-center justify-between px-10">
                    <div className="relative z-10 flex w-full flex-1 flex-col items-center justify-center">
                        <motion.img
                            src="/Logo-light.webp"
                            alt="Operations360"
                            width={320}
                            height={213}
                            fetchPriority="high"
                            className="h-60 w-auto max-w-full object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.25)]"
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.3, ease: 'easeOut' }}
                        />
                    </div>
                    <div className="mb-10 flex w-full justify-between border-t border-white/20 pt-8 text-sm text-white/80">
                        <span>© 2026 Operations360</span>
                        <span>Versión 1.0.0</span>
                    </div>
                </div>
            </div>

            <div className="relative flex items-center justify-center overflow-hidden bg-background p-6 max-lg:w-full sm:p-12 lg:w-1/2">
                {!isMobile && <ParticleBackground color={branding.particleColor} />}
                <motion.div
                    className="auth-form relative z-10 flex w-full max-w-sm flex-col gap-6"
                    variants={staggerContainer}
                    initial="hidden"
                    animate="visible"
                >
                    <img
                        src="/Logo.webp"
                        alt="Operations360"
                        width={320}
                        height={213}
                        className="mx-auto h-14 w-auto max-w-full object-contain lg:hidden"
                    />
                    {children}
                </motion.div>
            </div>
        </div>
    );
}
