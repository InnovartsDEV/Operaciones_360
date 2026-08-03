import type { Variants } from 'motion/react';

/** Single element entrance: fade + small rise. 200ms per DESIGN.md transition budget. */
export const fadeUp: Variants = {
    hidden: { opacity: 0, y: 8 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
};

/** Parent that staggers its `fadeUp` children (auth screens, forms). */
export const staggerContainer: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.06 } },
};

/** Tighter stagger for table rows. */
export const rowStagger: Variants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.03 } },
};

/**
 * Table row entrance: fade only, no translate. `fadeUp`'s y:8 makes the last
 * row momentarily overflow the table/page bottom during the stagger, which
 * flashes a scrollbar on load. Rows fade in place instead.
 */
export const rowFade: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.15, ease: 'easeOut' } },
};

/**
 * Subtle cross-route transition, applied to AppLayout's <main> keyed by pathname.
 * Fade only, no translate — a y offset (like fadeUp's) makes content momentarily
 * overflow the viewport bottom on mount, flashing a scrollbar on every route change.
 */
export const pageFade = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: { duration: 0.18, ease: 'easeOut' as const },
};
