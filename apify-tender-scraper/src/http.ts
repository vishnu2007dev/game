export interface FetchOptions {
    retries?: number;
    // Some portals return a permanent 500 for one broken record; callers
    // that handle that themselves turn this off to avoid wasted retries.
    retryServerErrors?: boolean;
}

export class HttpError extends Error {
    constructor(public status: number, url: string, body: string) {
        super(`HTTP ${status} from ${url}: ${body}`);
    }
}

// Fetch JSON with retries. The portals are public APIs that rate limit
// (429), wobble (5xx) or drop connections now and then; a failed page
// should not lose a run.
export async function fetchJson<T>(url: string, init: RequestInit = {}, opts: FetchOptions = {}): Promise<T> {
    const { retries = 4, retryServerErrors = true } = opts;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
        let res: Response;
        try {
            res = await fetch(url, {
                ...init,
                headers: { Accept: 'application/json', ...(init.headers ?? {}) },
                signal: AbortSignal.timeout(90_000),
            });
        } catch (err) {
            // Network failure or timeout: always worth another try.
            lastError = err;
            if (attempt < retries) await sleep(1000 * 2 ** attempt);
            continue;
        }
        if (res.ok) return (await res.json()) as T;
        const error = new HttpError(res.status, url, (await res.text()).slice(0, 300));
        const retryable = res.status === 429 || (res.status >= 500 && retryServerErrors);
        if (!retryable || attempt === retries) throw error;
        lastError = error;
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(retryAfter > 0 ? Math.min(retryAfter, 60) * 1000 : 1000 * 2 ** attempt);
    }
    throw lastError;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
