export function safeRedirect(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return undefined;
    try {
        const resolved = new URL(value, window.location.origin);
        if (resolved.origin !== window.location.origin) return undefined;
        return `${resolved.pathname}${resolved.search}${resolved.hash}`;
    } catch {
        return undefined;
    }
}
