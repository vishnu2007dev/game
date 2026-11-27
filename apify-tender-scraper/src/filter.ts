import type { Options, Tender } from './types.js';

const text = (t: Tender) =>
    [t.title, t.titleOriginal, t.description, t.buyer, t.reference].filter(Boolean).join(' \n ').toLowerCase();

// Whole word match, so "art" does not hit "partner". Phrases work too.
function hasTerm(haystack: string, term: string): boolean {
    const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(haystack);
}

export interface FilterContext {
    // True when the portal already ran the keyword search and the user
    // asked for broad matching: TED's full text search covers every
    // language of a notice, which a local recheck would partly undo.
    keywordsApplied: boolean;
}

export function passes(t: Tender, opts: Options, ctx: FilterContext): boolean {
    if (opts.onlyOpen && t.isOpen === false) return false;
    if (opts.countries.length && t.country && !opts.countries.includes(t.country)) return false;
    if (opts.minValue !== null && (t.value === null || t.value < opts.minValue)) return false;
    if (opts.cpvPrefixes.length) {
        // eTenders publishes no CPV codes; a CPV filter cannot judge those,
        // so it lets them through rather than silently dropping a country.
        if (t.cpvCodes.length && !t.cpvCodes.some((c) => opts.cpvPrefixes.some((p) => c.startsWith(p)))) return false;
    }
    const hay = opts.keywords.length || opts.excludeKeywords.length ? text(t) : '';
    if (opts.keywords.length && !ctx.keywordsApplied && !opts.keywords.some((k) => hasTerm(hay, k))) return false;
    if (opts.excludeKeywords.some((k) => hasTerm(hay, k))) return false;
    return true;
}
