import { fetchJson } from '../http.js';
import type { Options, Tender } from '../types.js';
import { blank, isoDaysAgo, mapCategory, timing, uniq } from '../util.js';

const API = 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages';

interface Classification { scheme?: string; id?: string }
interface Value { amount?: number; currency?: string }

export interface OcdsRelease {
    ocid: string;
    id: string;
    date?: string;
    tag?: string[];
    buyer?: { id?: string; name?: string };
    parties?: { id?: string; roles?: string[]; address?: { region?: string; countryName?: string } }[];
    tender?: {
        id?: string;
        title?: string;
        description?: string;
        status?: string;
        value?: Value;
        tenderPeriod?: { endDate?: string };
        classification?: Classification;
        items?: { additionalClassifications?: Classification[] }[];
        mainProcurementCategory?: string;
        procurementMethodDetails?: string;
        documents?: { title?: string; url?: string }[];
    };
}

const CLOSED_STATUSES = new Set(['cancelled', 'unsuccessful', 'complete', 'withdrawn']);

// Returns null for releases that are not a live tender (cancellations,
// awards, planning notices): those are not leads.
export function normalizeUk(r: OcdsRelease, now: number): Tender | null {
    const t = r.tender;
    const tags = r.tag ?? [];
    if (!t || !tags.some((x) => x === 'tender' || x === 'tenderUpdate')) return null;
    if (t.status && CLOSED_STATUSES.has(t.status)) return null;
    const cpv = [t.classification, ...(t.items ?? []).flatMap((i) => i.additionalClassifications ?? [])]
        .filter((c): c is Classification => !!c && (c.scheme ?? 'CPV').toUpperCase() === 'CPV' && !!c.id)
        .map((c) => c.id as string);
    const buyerParty = r.parties?.find((p) => p.id === r.buyer?.id) ?? r.parties?.find((p) => p.roles?.includes('buyer'));
    const deadline = t.tenderPeriod?.endDate ?? null;
    const amount = t.value?.amount && t.value.amount > 0 ? t.value.amount : null;
    return {
        id: `uk-fts:${r.ocid}`,
        source: 'uk-fts',
        sourceId: r.id,
        reference: blank(t.id),
        country: 'GB',
        region: blank(buyerParty?.address?.region),
        title: blank(t.title) ?? r.id,
        titleOriginal: null,
        description: blank(t.description),
        buyer: blank(r.buyer?.name),
        category: mapCategory(t.mainProcurementCategory),
        procedure: blank(t.procurementMethodDetails),
        cpvCodes: uniq(cpv),
        value: amount,
        currency: amount ? t.value?.currency ?? 'GBP' : null,
        publishedAt: r.date ?? null,
        deadline,
        ...timing(deadline, now),
        url: `https://www.find-tender.service.gov.uk/Notice/${r.id}`,
        documents: (t.documents ?? []).filter((d) => d.url).map((d) => ({ title: d.title ?? d.url!, url: d.url! })),
    };
}

interface Package { releases?: OcdsRelease[]; links?: { next?: string } }

export async function* fetchUk(opts: Options, now: number, log: (m: string) => void): AsyncGenerator<Tender> {
    const from = `${isoDaysAgo(opts.publishedWithinDays, now)}T00:00:00`;
    // No stages=tender filter: on the live API it drops most tender
    // releases, so read every release and keep tenders here.
    let url: string | undefined = `${API}?limit=100&updatedFrom=${from}`;
    // The feed lists every update to a notice. Keep only the newest release
    // per procurement, so a tender shows once with its current details.
    const latest = new Map<string, OcdsRelease>();
    let pages = 0;
    while (url) {
        const pkg: Package = await fetchJson<Package>(url);
        for (const r of pkg.releases ?? []) {
            const prev = latest.get(r.ocid);
            if (!prev || (r.date ?? '') >= (prev.date ?? '')) latest.set(r.ocid, r);
        }
        url = pkg.releases?.length ? pkg.links?.next : undefined;
        pages++;
    }
    log(`UK Find a Tender: ${latest.size} procurements from ${pages} pages`);
    for (const r of latest.values()) {
        const t = normalizeUk(r, now);
        if (t) yield t;
    }
}
