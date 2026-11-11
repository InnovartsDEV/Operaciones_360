const RELOAD_KEY = 'stale-chunk-reload-at';
const RELOAD_GUARD_MS = 30_000;
const SW_WAIT_MS = 8_000;

function recentlyReloaded(): boolean {
    try {
        const at = Number(sessionStorage.getItem(RELOAD_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < RELOAD_GUARD_MS;
    } catch {
        return false;
    }
}

function markReload() {
    try {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
        return;
    }
}

function waitForInstalled(worker: ServiceWorker): Promise<ServiceWorker | null> {
    if (worker.state === 'installed') return Promise.resolve(worker);
    return new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve(null), SW_WAIT_MS);
        worker.addEventListener('statechange', () => {
            if (worker.state === 'installed') {
                window.clearTimeout(timer);
                resolve(worker);
            } else if (worker.state === 'redundant') {
                window.clearTimeout(timer);
                resolve(null);
            }
        });
    });
}

async function activateLatestServiceWorker(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    await registration.update().catch(() => undefined);
    const waiting =
        registration.waiting ?? (registration.installing ? await waitForInstalled(registration.installing) : null);
    if (!waiting) return;
    await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, SW_WAIT_MS);
        navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
                window.clearTimeout(timer);
                resolve();
            },
            { once: true },
        );
        waiting.postMessage({ type: 'SKIP_WAITING' });
    });
}

export function installStaleChunkRecovery() {
    window.addEventListener('vite:preloadError', (event) => {
        if (recentlyReloaded()) return;
        event.preventDefault();
        markReload();
        void activateLatestServiceWorker()
            .catch(() => undefined)
            .finally(() => window.location.reload());
    });
}
