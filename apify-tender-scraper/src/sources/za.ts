import { fetchJson, HttpError } from '../http.js';
import type { Options, Tender } from '../types.js';
import { blank, isoDaysAgo, mapCategory, timing } from '../util.js';

const API = 'https://ocds-api.etenders.gov.za/api/OCDSReleases';
// Page sizes above 100 make later pages fail with HTTP 500.
const PAGE = 100;

export interface ZaRelease {
    ocid: string;
    date?: string;
    buyer?: { name?: string };
    tender?: {
        id?: string;
        title?: string;
        description?: string;
        status?: string;
        mainProcurementCategory?: string;
        additionalProcurementCategories?: string[];
        value?: { amount?: number; currency?: string };
        tenderPeriod?: { startDate?: string; endDate?: string };
        procuringEntity?: { name?: string };
        procurementMethodDetails?: string;
        documents?: { title?: string; url?: string }[];
    };
    awards?: unknown[];
}

export function normalizeZa(r: ZaRelease, now: number): Tender | null {
    const t = r.tender;
    if (!t?.id) return null;
    // Awarded procurements are history, not leads.
    if (r.awards?.length) return null;
    // eTenders puts the reference number ("RFQ 54960") in the title and
    // the real subject in the description, so swap them for readability.
    const subject = blank(t.description);
    const ref = blank(t.title);
    const deadline = t.tenderPeriod?.endDate ?? null;
    const amount = t.value?.amount && t.value.amount > 0 ? t.value.amount : null;
    return {
        id: `za-etenders:${r.ocid}`,
        source: 'za-etenders',
        sourceId: t.id,
        reference: ref,
        country: 'ZA',
        region: null,
        title: subject ?? ref ?? t.id,
        titleOriginal: null,
        description: subject,
        buyer: blank(r.buyer?.name) ?? blank(t.procuringEntity?.name),
        category: mapCategory(blank(t.mainProcurementCategory) ?? t.additionalProcurementCategories?.[0]),
        procedure: blank(t.procurementMethodDetails),
        cpvCodes: [],
        value: amount,
        currency: amount ? t.value?.currency ?? 'ZAR' : null,
        publishedAt: t.tenderPeriod?.startDate ?? r.date ?? null,
        deadline,
        ...timing(deadline, now),
        url: `https://www.etenders.gov.za/Home/opportunities?id=${t.id}`,
        documents: (t.documents ?? []).filter((d) => d.url).map((d) => ({ title: d.title ?? d.url!, url: d.url! })),
    };
}

interface Package { releases?: ZaRelease[]; links?: { next?: string } }

export async function* fetchZa(opts: Options, now: number, log: (m: string) => void): AsyncGenerator<Tender> {
    const from = isoDaysAgo(opts.publishedWithinDays, now);
    const to = isoDaysAgo(-1, now);
    const url = (page: number, size: number) => `${API}?PageNumber=${page}&PageSize=${size}&dateFrom=${from}&dateTo=${to}`;
    const stats = { skipped: 0 };
    const seen = new Set<string>();
    let total = 0;
    for (let start = 0; ; start += PAGE) {
        const block = await readBlock(url, start, PAGE, stats);
        total += block.releases.length;
        for (const r of block.releases) {
            // The registry notes a few duplicate releases; skip repeats.
            if (seen.has(r.ocid)) continue;
            seen.add(r.ocid);
            const t = normalizeZa(r, now);
            if (t) yield t;
        }
        if (block.ended) break;
    }
    log(`South Africa eTenders: ${total} releases read` + (stats.skipped ? `, ${stats.skipped} broken records skipped` : ''));
}

const SPLIT: Record<number, number> = { [PAGE]: 10, 10: 1 };
const CONCURRENCY = 5;

// Some eTenders records crash the API: any page that contains one
// returns HTTP 500, every time. Instead of failing the run, narrow the
// page down (100, then 10, then 1) and skip only the broken records.
export async function readBlock(
    url: (page: number, size: number) => string,
    start: number,
    size: number,
    stats: { skipped: number },
    get: typeof fetchJson = fetchJson,
): Promise<{ releases: ZaRelease[]; ended: boolean }> {
    try {
        // The 500s are permanent, so they are not retried; dropped
        // connections still are.
        const pkg = await get<Package>(url(start / size + 1, size), {}, { retries: 3, retryServerErrors: false });
        const releases = pkg.releases ?? [];
        return { releases, ended: releases.length < size };
    } catch (err) {
        if (!(err instanceof HttpError && err.status === 500)) throw err;
        const sub = SPLIT[size];
        if (!sub) {
            stats.skipped++;
            return { releases: [], ended: false };
        }
        const starts = Array.from({ length: size / sub }, (_, i) => start + i * sub);
        // A few at a time: the portal drops connections under more load.
        const parts: { releases: ZaRelease[]; ended: boolean }[] = [];
        for (let i = 0; i < starts.length; i += CONCURRENCY) {
            parts.push(...(await Promise.all(starts.slice(i, i + CONCURRENCY).map((s) => readBlock(url, s, sub, stats, get)))));
        }
        const releases: ZaRelease[] = [];
        for (const part of parts) {
            releases.push(...part.releases);
            if (part.ended) return { releases, ended: true };
        }
        return { releases, ended: false };
    }
}
