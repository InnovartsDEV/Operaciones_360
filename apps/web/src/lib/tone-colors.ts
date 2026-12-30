import type { OrderStageTone } from '@repo/shared';

export const TONE_BADGE_CLASS: Record<OrderStageTone, string> = {
    red: 'border-red-500/30 bg-red-500/12 text-red-700 dark:border-red-400/35 dark:bg-red-400/15 dark:text-red-300',
    rose: 'border-rose-500/25 bg-rose-500/8 text-rose-600 dark:border-rose-400/30 dark:bg-rose-400/12 dark:text-rose-300',
    yellow:
        'border-yellow-500/30 bg-yellow-500/12 text-yellow-700 dark:border-yellow-400/35 dark:bg-yellow-400/15 dark:text-yellow-300',
    amber: 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300',
    orange: 'border-orange-500/40 bg-orange-500/18 text-orange-700 dark:border-orange-400/40 dark:bg-orange-400/18 dark:text-orange-300',
    sky: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300',
    teal: 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:border-teal-400/35 dark:bg-teal-400/15 dark:text-teal-300',
    emerald:
        'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300',
    zinc: 'border-zinc-400/30 bg-zinc-500/10 text-zinc-600 dark:border-zinc-500/35 dark:bg-zinc-400/10 dark:text-zinc-400',
};

export const TONE_DOT_CLASS: Record<OrderStageTone, string> = {
    red: 'bg-red-500',
    rose: 'bg-rose-500',
    yellow: 'bg-yellow-500',
    amber: 'bg-amber-500',
    orange: 'bg-orange-500',
    sky: 'bg-sky-500',
    teal: 'bg-teal-500',
    emerald: 'bg-emerald-500',
    zinc: 'bg-zinc-500',
};

export const FLAT_BADGE_CLASS = {
    neutral: 'bg-muted text-muted-foreground',
    secondary: 'bg-secondary text-secondary-foreground',
    primary: 'bg-primary/10 text-primary',
    info: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    warning: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
    success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    danger: 'bg-destructive/10 text-destructive',
    red: 'bg-red-500/10 text-red-700 dark:text-red-400',
    orange: 'bg-orange-500/10 text-orange-700 dark:text-orange-400',
} as const;

export const SOLID_BADGE_CLASS = {
    blue: 'border-transparent bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    orange: 'border-transparent bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
    amber: 'border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    sky: 'border-transparent bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    green: 'border-transparent bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
    red: 'border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
    teal: 'border-transparent bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300',
    violet: 'border-transparent bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
    muted: 'border-transparent bg-muted text-muted-foreground',
} as const;

export const STATUS_BADGE_CLASS = {
    active: TONE_BADGE_CLASS.emerald,
    inactive: TONE_BADGE_CLASS.zinc,
    warning: TONE_BADGE_CLASS.amber,
    danger: TONE_BADGE_CLASS.red,
} as const;

export function statusBadgeClass(active: boolean) {
    return active ? STATUS_BADGE_CLASS.active : STATUS_BADGE_CLASS.inactive;
}

export const STATUS_DOT_CLASS = {
    green: 'bg-green-500',
    amber: 'bg-amber-500',
    red: 'bg-red-500',
    sky: 'bg-sky-500',
    emerald: 'bg-emerald-500',
} as const;

export const SOFT_TINT_CLASS = {
    warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
    error: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    info: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
} as const;
