import { describe, expect, it } from 'vitest';
import { passes } from '../src/filter.js';
import { resolveOptions, type Input, type Tender } from '../src/types.js';

const tender = (over: Partial<Tender> = {}): Tender => ({
    id: 'uk-fts:1',
    source: 'uk-fts',
    sourceId: '1',
    reference: null,
    country: 'GB',
    region: null,
    title: 'Cloud hosting and managed software support',
    titleOriginal: null,
    description: 'Partner for data centre services.',
    buyer: 'Department for Example',
    category: 'services',
    procedure: 'Open procedure',
    cpvCodes: ['72000000'],
    value: 100000,
    currency: 'GBP',
    publishedAt: '2026-11-25',
    deadline: '2026-12-20',
    daysLeft: 23,
    isOpen: true,
    url: 'https://example.test',
    documents: [],
    ...over,
});

const check = (input: Input, t = tender(), keywordsApplied = false) => passes(t, resolveOptions(input), { keywordsApplied });

describe('filters', () => {
    it('matches whole words and phrases, case insensitive', () => {
        expect(check({ keywords: ['CLOUD HOSTING'] })).toBe(true);
        expect(check({ keywords: ['art'] })).toBe(false); // not "partner"
        expect(check({ keywords: ['catering', 'software'] })).toBe(true);
    });

    it('trusts the portal keyword search when told to', () => {
        expect(check({ keywords: ['catering'] }, tender(), true)).toBe(true);
    });

    it('applies exclusions even when keywords were matched upstream', () => {
        expect(check({ keywords: ['cloud'], excludeKeywords: ['data centre'] }, tender(), true)).toBe(false);
    });

    it('drops closed tenders only when onlyOpen is on, keeps unknown deadlines', () => {
        expect(check({}, tender({ isOpen: false }))).toBe(false);
        expect(check({ onlyOpen: false }, tender({ isOpen: false }))).toBe(true);
        expect(check({}, tender({ isOpen: null, deadline: null }))).toBe(true);
    });

    it('filters by country, minimum value and CPV prefix', () => {
        expect(check({ countries: ['de'] })).toBe(false);
        expect(check({ minValue: 200000 })).toBe(false);
        expect(check({ minValue: 200000 }, tender({ value: null }))).toBe(false);
        expect(check({ cpvPrefixes: ['72'] })).toBe(true);
        expect(check({ cpvPrefixes: ['45'] })).toBe(false);
        // No CPV codes published (South Africa): let it through.
        expect(check({ cpvPrefixes: ['45'] }, tender({ cpvCodes: [] }))).toBe(true);
    });
});

describe('options', () => {
    it('runs the small feeds first and clamps numbers', () => {
        const o = resolveOptions({ sources: ['eu-ted', 'za-etenders'], publishedWithinDays: 500, maxItems: 0, cpvPrefixes: ['72000000-8'] });
        expect(o.sources).toEqual(['za-etenders', 'eu-ted']);
        expect(o.publishedWithinDays).toBe(90);
        expect(o.maxItems).toBe(1);
        expect(o.cpvPrefixes).toEqual(['72000000']);
    });
});
