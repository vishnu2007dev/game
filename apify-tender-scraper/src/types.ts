export type SourceId = 'eu-ted' | 'uk-fts' | 'za-etenders';

export const ALL_SOURCES: SourceId[] = ['eu-ted', 'uk-fts', 'za-etenders'];
const RUN_ORDER: SourceId[] = ['uk-fts', 'za-etenders', 'eu-ted'];

// One record per tender, the same shape for every source so buyers can
// merge feeds without writing per-portal code.
export interface Tender {
    id: string;
    source: SourceId;
    sourceId: string;
    reference: string | null;
    country: string | null;
    region: string | null;
    title: string;
    titleOriginal: string | null;
    description: string | null;
    buyer: string | null;
    category: 'goods' | 'services' | 'works' | null;
    procedure: string | null;
    cpvCodes: string[];
    value: number | null;
    currency: string | null;
    publishedAt: string | null;
    deadline: string | null;
    daysLeft: number | null;
    isOpen: boolean | null;
    url: string;
    documents: { title: string; url: string }[];
}

export interface Input {
    sources?: SourceId[];
    keywords?: string[];
    broadKeywordSearch?: boolean;
    excludeKeywords?: string[];
    countries?: string[];
    cpvPrefixes?: string[];
    publishedWithinDays?: number;
    onlyOpen?: boolean;
    minValue?: number;
    maxItems?: number;
    onlyNew?: boolean;
    monitorName?: string;
}

export interface Options {
    sources: SourceId[];
    keywords: string[];
    broadKeywordSearch: boolean;
    excludeKeywords: string[];
    countries: string[];
    cpvPrefixes: string[];
    publishedWithinDays: number;
    onlyOpen: boolean;
    minValue: number | null;
    maxItems: number;
    onlyNew: boolean;
    monitorName: string;
}

const clean = (list: string[] | undefined) =>
    (list ?? []).map((s) => s.trim()).filter(Boolean);

export function resolveOptions(input: Input): Options {
    // Fixed order, smallest feeds first, so maxItems cannot be used up by
    // TED before the UK and South Africa get a turn.
    const wanted = input.sources?.length ? input.sources : ALL_SOURCES;
    const sources = RUN_ORDER.filter((s) => wanted.includes(s));
    return {
        sources: sources.length ? sources : ALL_SOURCES,
        keywords: clean(input.keywords),
        broadKeywordSearch: input.broadKeywordSearch ?? false,
        excludeKeywords: clean(input.excludeKeywords),
        countries: clean(input.countries).map((c) => c.toUpperCase()),
        // "72000000-8": the digit after the dash is a check digit, not part of the code.
        cpvPrefixes: clean(input.cpvPrefixes).map((c) => c.split('-')[0].replace(/\D/g, '')).filter(Boolean),
        publishedWithinDays: Math.min(Math.max(Math.round(input.publishedWithinDays ?? 7), 1), 90),
        onlyOpen: input.onlyOpen ?? true,
        minValue: input.minValue && input.minValue > 0 ? input.minValue : null,
        maxItems: Math.max(Math.round(input.maxItems ?? 500), 1),
        onlyNew: input.onlyNew ?? false,
        monitorName: (input.monitorName ?? 'default').trim() || 'default',
    };
}
