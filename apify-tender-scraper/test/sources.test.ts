import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/http.js';
import { buildTedQuery, normalizeTed, type TedNotice } from '../src/sources/ted.js';
import { normalizeUk, type OcdsRelease } from '../src/sources/uk.js';
import { normalizeZa, readBlock, type ZaRelease } from '../src/sources/za.js';
import { resolveOptions } from '../src/types.js';

const NOW = Date.parse('2026-11-27T12:00:00Z');

describe('TED', () => {
    it('builds a query with dates, countries and quoted keywords', () => {
        const q = buildTedQuery(resolveOptions({ countries: ['de', 'IE'], keywords: ['cloud hosting', 'a"b'], publishedWithinDays: 7 }), NOW);
        expect(q).toContain('publication-date>=20261120');
        expect(q).toContain('buyer-country IN (DEU IRL)');
        expect(q).toContain('(FT~("cloud hosting") OR FT~("a b"))');
    });

    it('normalizes a notice: English title, earliest lot deadline, alpha-2 country', () => {
        const n: TedNotice = {
            'publication-number': '807279-2026',
            'notice-title': { eng: 'Sweden - IT services - Datacenter', swe: 'Sverige - IT-tjanster - Datacenter' },
            'title-proc': { swe: 'Upphandling Datacenter' },
            'description-proc': { swe: 'PTS star infor en planerad livscykelhantering.' },
            'buyer-name': { swe: ['Post- och Telestyrelsen'] },
            'buyer-country': ['SWE'],
            'deadline-receipt-tender-date-lot': ['2026-12-20+01:00', '2026-12-07Z'],
            'estimated-value-lot': ['40000000'],
            'estimated-value-cur-lot': ['SEK'],
            'classification-cpv': ['72000000', '72000000', '48000000'],
            'contract-nature': ['services', 'supplies'],
            'publication-date': '2026-11-20+01:00',
        };
        const t = normalizeTed(n, NOW);
        expect(t).toMatchObject({
            id: 'eu-ted:807279-2026',
            country: 'SE',
            title: 'Sweden - IT services - Datacenter',
            titleOriginal: 'Upphandling Datacenter',
            buyer: 'Post- och Telestyrelsen',
            category: 'services',
            cpvCodes: ['72000000', '48000000'],
            value: 40000000,
            currency: 'SEK',
            publishedAt: '2026-11-20',
            deadline: '2026-12-07',
            daysLeft: 10,
            isOpen: true,
            url: 'https://ted.europa.eu/en/notice/-/detail/807279-2026',
        });
    });

    it('leaves value and deadline empty when TED has none', () => {
        const t = normalizeTed({ 'publication-number': '1-2026' }, NOW);
        expect(t).toMatchObject({ value: null, currency: null, deadline: null, isOpen: null, title: '1-2026' });
    });
});

const ukRelease = (over: Partial<OcdsRelease> = {}): OcdsRelease => ({
    ocid: 'ocds-h6vhtk-07bafd',
    id: '112479-2026',
    date: '2026-11-27T10:55:59Z',
    tag: ['tenderUpdate'],
    buyer: { id: 'B1', name: 'NHS Coventry and Warwickshire ICB' },
    parties: [{ id: 'B1', roles: ['buyer'], address: { region: 'UKG' } }],
    tender: {
        id: 'C485290',
        title: 'Community Health Improvement and Lifestyle Service',
        description: 'Integrated weight management pathway.',
        status: 'active',
        value: { amount: 3750888, currency: 'GBP' },
        tenderPeriod: { endDate: '2026-12-14T17:00:00Z' },
        mainProcurementCategory: 'services',
        procurementMethodDetails: 'Open procedure',
        items: [{ additionalClassifications: [{ scheme: 'CPV', id: '98334000' }, { scheme: 'CPV', id: '98334000' }] }],
    },
    ...over,
});

describe('UK Find a Tender', () => {
    it('normalizes an open tender', () => {
        expect(normalizeUk(ukRelease(), NOW)).toMatchObject({
            id: 'uk-fts:ocds-h6vhtk-07bafd',
            sourceId: '112479-2026',
            reference: 'C485290',
            country: 'GB',
            region: 'UKG',
            cpvCodes: ['98334000'],
            value: 3750888,
            currency: 'GBP',
            isOpen: true,
            daysLeft: 17,
            url: 'https://www.find-tender.service.gov.uk/Notice/112479-2026',
        });
    });

    it('drops awards, planning notices and cancelled tenders', () => {
        expect(normalizeUk(ukRelease({ tag: ['award', 'contract'] }), NOW)).toBeNull();
        expect(normalizeUk(ukRelease({ tag: ['planning'] }), NOW)).toBeNull();
        expect(normalizeUk(ukRelease({ tender: { ...ukRelease().tender, status: 'cancelled' } }), NOW)).toBeNull();
    });
});

describe('South Africa eTenders', () => {
    const za: ZaRelease = {
        ocid: 'ocds-9t57fa-180100',
        date: '2026-11-27T00:00:00Z',
        buyer: { name: 'Airports Company of South Africa' },
        tender: {
            id: '180100',
            title: 'RFQ 54960',
            description: 'Assessment of irregular expenditure',
            mainProcurementCategory: '',
            additionalProcurementCategories: ['consultingServices'],
            value: { amount: 0, currency: 'ZAR' },
            tenderPeriod: { startDate: '2026-11-27T00:00:00Z', endDate: '2026-12-04T12:00:00Z' },
            procurementMethodDetails: 'Request for Quotation',
            documents: [{ title: 'RFQ.pdf', url: 'https://www.etenders.gov.za/home/Download?blobName=x.pdf' }],
        },
    };

    it('uses the description as the title and keeps the reference', () => {
        expect(normalizeZa(za, NOW)).toMatchObject({
            title: 'Assessment of irregular expenditure',
            reference: 'RFQ 54960',
            category: 'services',
            value: null,
            currency: null,
            isOpen: true,
            documents: [{ title: 'RFQ.pdf', url: 'https://www.etenders.gov.za/home/Download?blobName=x.pdf' }],
        });
    });

    it('drops awarded procurements', () => {
        expect(normalizeZa({ ...za, awards: [{}] }, NOW)).toBeNull();
    });

    it('skips only the broken records when the API returns 500 for a page', async () => {
        // 230 records; records 35, 36 and 150 crash the API like the real portal.
        const records = Array.from({ length: 230 }, (_, i) => ({ ocid: `r${i}` }) as ZaRelease);
        const broken = new Set([35, 36, 150]);
        const get = (async (u: string) => {
            const q = new URL(u).searchParams;
            const size = Number(q.get('PageSize'));
            const from = (Number(q.get('PageNumber')) - 1) * size;
            const slice = records.slice(from, from + size);
            if (slice.some((_, i) => broken.has(from + i))) throw new HttpError(500, u, '');
            return { releases: slice };
        }) as never;
        const url = (p: number, s: number) => `https://x/api?PageNumber=${p}&PageSize=${s}`;
        const stats = { skipped: 0 };
        const out: string[] = [];
        for (let start = 0; ; start += 100) {
            const b = await readBlock(url, start, 100, stats, get);
            out.push(...b.releases.map((r) => r.ocid));
            if (b.ended) break;
        }
        expect(stats.skipped).toBe(3);
        expect(out).toHaveLength(227);
        expect(out).not.toContain('r35');
        expect(out).toContain('r229');
    });

    it('still fails on errors that are not the broken record case', async () => {
        const get = (async (u: string) => { throw new HttpError(404, u, ''); }) as never;
        await expect(readBlock(() => 'https://x', 0, 100, { skipped: 0 }, get)).rejects.toThrow('HTTP 404');
    });
});
