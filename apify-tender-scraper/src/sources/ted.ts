import { fetchJson } from '../http.js';
import type { Options, Tender } from '../types.js';
import { blank, datePart, isoDaysAgo, mapCategory, timing, uniq } from '../util.js';

const API = 'https://api.ted.europa.eu/v3/notices/search';
const PAGE = 250;

// Contract notices and prior information notices used as a call for
// competition: the notice types a supplier can still bid on.
const OPEN_NOTICE_TYPES = ['cn-standard', 'cn-social', 'cn-desg', 'pin-cfc-standard', 'pin-cfc-social'];

const FIELDS = [
    'publication-number', 'notice-title', 'title-proc', 'description-proc', 'buyer-name',
    'buyer-country', 'place-of-performance-country-lot', 'deadline-receipt-tender-date-lot',
    'estimated-value-lot', 'estimated-value-cur-lot', 'total-value', 'classification-cpv',
    'notice-type', 'publication-date', 'contract-nature', 'procedure-type',
];

// TED speaks ISO 3166 alpha-3; the Actor input and output use alpha-2.
const A3_TO_A2: Record<string, string> = {
    AUT: 'AT', BEL: 'BE', BGR: 'BG', HRV: 'HR', CYP: 'CY', CZE: 'CZ', DNK: 'DK', EST: 'EE',
    FIN: 'FI', FRA: 'FR', DEU: 'DE', GRC: 'GR', HUN: 'HU', IRL: 'IE', ITA: 'IT', LVA: 'LV',
    LTU: 'LT', LUX: 'LU', MLT: 'MT', NLD: 'NL', POL: 'PL', PRT: 'PT', ROU: 'RO', SVK: 'SK',
    SVN: 'SI', ESP: 'ES', SWE: 'SE', NOR: 'NO', ISL: 'IS', LIE: 'LI', CHE: 'CH', GBR: 'GB',
    MKD: 'MK', MNE: 'ME', SRB: 'RS', ALB: 'AL', BIH: 'BA', MDA: 'MD', UKR: 'UA', GEO: 'GE',
    ARM: 'AM', TUR: 'TR', XKX: 'XK',
};
const A2_TO_A3 = Object.fromEntries(Object.entries(A3_TO_A2).map(([a3, a2]) => [a2, a3]));

export const tedCountries = Object.values(A3_TO_A2);

type Multi = Record<string, string | string[]> | undefined;

export interface TedNotice {
    'publication-number': string;
    'notice-title'?: Multi;
    'title-proc'?: Multi;
    'description-proc'?: Multi;
    'buyer-name'?: Multi;
    'buyer-country'?: string[];
    'place-of-performance-country-lot'?: string[];
    'deadline-receipt-tender-date-lot'?: string[];
    'estimated-value-lot'?: string[];
    'estimated-value-cur-lot'?: string[];
    'total-value'?: number;
    'classification-cpv'?: string[];
    'notice-type'?: string;
    'publication-date'?: string;
    'contract-nature'?: string[];
    'procedure-type'?: string | string[];
}

// Pick English where TED has it, else the first language present.
function pick(field: Multi): string | null {
    if (!field) return null;
    const v = field.eng ?? Object.values(field)[0];
    return blank(Array.isArray(v) ? v[0] : v);
}

function original(field: Multi): string | null {
    if (!field) return null;
    const langs = Object.keys(field).filter((k) => k !== 'eng');
    const v = field[langs[0] ?? 'eng'];
    return blank(Array.isArray(v) ? v[0] : v);
}

const quote = (kw: string) => `"${kw.replace(/["()\\]/g, ' ').trim()}"`;

export function buildTedQuery(opts: Options, now: number): string {
    const parts = [
        `publication-date>=${isoDaysAgo(opts.publishedWithinDays, now).replace(/-/g, '')}`,
        `notice-type IN (${OPEN_NOTICE_TYPES.join(' ')})`,
    ];
    const countries = opts.countries.map((c) => A2_TO_A3[c]).filter(Boolean);
    if (countries.length) parts.push(`buyer-country IN (${countries.join(' ')})`);
    // TED's own full text search covers every language version of a
    // notice, which a local match on the English title would miss.
    if (opts.keywords.length) parts.push(`(${opts.keywords.map((k) => `FT~(${quote(k)})`).join(' OR ')})`);
    return parts.join(' AND ');
}

export function normalizeTed(n: TedNotice, now: number): Tender {
    const pub = n['publication-number'];
    const deadlines = (n['deadline-receipt-tender-date-lot'] ?? []).map(datePart).filter((d): d is string => !!d).sort();
    // With several lots, report the earliest deadline: the one a bidder must not miss.
    const deadline = deadlines[0] ?? null;
    const lotValues = (n['estimated-value-lot'] ?? []).map(Number).filter((v) => v > 0);
    const value = n['total-value'] && n['total-value'] > 0 ? n['total-value'] : lotValues.length ? lotValues.reduce((a, b) => a + b, 0) : null;
    const a3 = n['buyer-country']?.[0] ?? n['place-of-performance-country-lot']?.[0];
    const proc = n['procedure-type'];
    return {
        id: `eu-ted:${pub}`,
        source: 'eu-ted',
        sourceId: pub,
        reference: null,
        country: a3 ? A3_TO_A2[a3] ?? a3 : null,
        region: null,
        title: pick(n['notice-title']) ?? original(n['title-proc']) ?? pub,
        titleOriginal: original(n['title-proc']),
        description: pick(n['description-proc']),
        buyer: pick(n['buyer-name']),
        category: mapCategory(n['contract-nature']?.[0]),
        procedure: blank(Array.isArray(proc) ? proc[0] : proc),
        cpvCodes: uniq(n['classification-cpv'] ?? []),
        value,
        currency: value ? n['estimated-value-cur-lot']?.[0] ?? null : null,
        publishedAt: datePart(n['publication-date']),
        deadline,
        ...timing(deadline, now),
        url: `https://ted.europa.eu/en/notice/-/detail/${pub}`,
        documents: [],
    };
}

interface TedResponse {
    notices: TedNotice[];
    totalNoticeCount?: number;
    iterationNextToken?: string | null;
}

export async function* fetchTed(opts: Options, now: number, log: (m: string) => void): AsyncGenerator<Tender> {
    const query = buildTedQuery(opts, now);
    log(`TED query: ${query}`);
    let token: string | null | undefined;
    let first = true;
    do {
        const body: Record<string, unknown> = { query, fields: FIELDS, limit: PAGE, paginationMode: 'ITERATION' };
        if (token) body.iterationNextToken = token;
        const res = await fetchJson<TedResponse>(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (first && res.totalNoticeCount !== undefined) log(`TED: ${res.totalNoticeCount} matching notices`);
        first = false;
        for (const n of res.notices ?? []) yield normalizeTed(n, now);
        token = res.notices?.length ? res.iterationNextToken : null;
    } while (token);
}
