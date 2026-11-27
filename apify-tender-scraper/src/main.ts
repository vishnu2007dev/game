import { Actor, log } from 'apify';
import { passes } from './filter.js';
import { fetchTed, tedCountries } from './sources/ted.js';
import { fetchUk } from './sources/uk.js';
import { fetchZa } from './sources/za.js';
import { resolveOptions, type Input, type Options, type SourceId, type Tender } from './types.js';

const SOURCES: Record<SourceId, {
    label: string;
    countries: string[] | null;
    fetch: (o: Options, now: number, log: (m: string) => void) => AsyncGenerator<Tender>;
    serverKeywords: boolean;
}> = {
    'eu-ted': { label: 'EU TED', countries: tedCountries, fetch: fetchTed, serverKeywords: true },
    'uk-fts': { label: 'UK Find a Tender', countries: ['GB'], fetch: fetchUk, serverKeywords: false },
    'za-etenders': { label: 'South Africa eTenders', countries: ['ZA'], fetch: fetchZa, serverKeywords: false },
};

// Monitor memory: tender id to the date it was first delivered. Old
// entries are pruned so the record stays small on daily schedules.
const SEEN_KEY = 'SEEN';
const SEEN_TTL_DAYS = 180;

await Actor.init();

const opts = resolveOptions((await Actor.getInput<Input>()) ?? {});
const now = Date.now();
log.info('Starting', { ...opts });

if (opts.cpvPrefixes.length && opts.sources.includes('za-etenders') && !opts.keywords.length) {
    log.warning('South Africa eTenders publishes no CPV codes, so the CPV filter cannot narrow it. Add keywords to filter those tenders.');
}

const store = opts.onlyNew
    ? await Actor.openKeyValueStore(`tender-monitor-${opts.monitorName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40)}`)
    : null;
const seen: Record<string, string> = (store && (await store.getValue<Record<string, string>>(SEEN_KEY))) || {};
const cutoff = new Date(now - SEEN_TTL_DAYS * 86_400_000).toISOString();
for (const [id, at] of Object.entries(seen)) if (at < cutoff) delete seen[id];
const today = new Date(now).toISOString();

const summary: Record<string, { status: string; delivered: number; error?: string }> = {};
let delivered = 0;
let stop = false;
const pushedIds = new Set<string>();

for (const id of opts.sources) {
    if (stop) break;
    const src = SOURCES[id];
    // Skip a portal that cannot hold any of the requested countries.
    if (opts.countries.length && src.countries && !src.countries.some((c) => opts.countries.includes(c))) {
        summary[id] = { status: 'skipped (country filter)', delivered: 0 };
        continue;
    }
    let count = 0;
    try {
        for await (const t of src.fetch(opts, now, (m) => log.info(m))) {
            if (!passes(t, opts, { keywordsApplied: src.serverKeywords && opts.broadKeywordSearch })) continue;
            if (pushedIds.has(t.id) || seen[t.id]) continue;
            const charge = await Actor.pushData({ ...t, scrapedAt: today }, 'tender');
            pushedIds.add(t.id);
            if (store) seen[t.id] = today;
            count++;
            delivered++;
            if (charge?.eventChargeLimitReached) {
                log.warning('Reached the maximum cost you set for this run. Stopping.');
                stop = true;
            }
            if (delivered >= opts.maxItems) {
                log.info(`Reached maxItems (${opts.maxItems}).`);
                stop = true;
            }
            if (stop) break;
        }
        summary[id] = { status: 'ok', delivered: count };
    } catch (err) {
        // One portal being down should not cost the user the others.
        const message = err instanceof Error ? err.message : String(err);
        log.exception(err as Error, `${src.label} failed`);
        summary[id] = { status: 'failed', delivered: count, error: message };
    }
    if (store) await store.setValue(SEEN_KEY, seen);
    log.info(`${src.label}: ${count} tenders delivered`);
}

await Actor.setValue('OUTPUT', { delivered, sources: summary, onlyNew: opts.onlyNew, finishedAt: new Date().toISOString() });

const attempted = Object.values(summary).filter((s) => !s.status.startsWith('skipped'));
if (attempted.length && attempted.every((s) => s.status === 'failed')) {
    await Actor.fail('Every selected source failed. See the log for details.');
} else {
    await Actor.exit(`Done: ${delivered} tenders delivered.`);
}
