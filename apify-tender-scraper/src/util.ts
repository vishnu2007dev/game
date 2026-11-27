import type { Tender } from './types.js';

const DAY = 86_400_000;

// A deadline given as a bare date means "by the end of that day".
export function deadlineTime(deadline: string | null): number | null {
    if (!deadline) return null;
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(deadline);
    const t = Date.parse(dateOnly ? `${deadline}T23:59:59Z` : deadline);
    return Number.isNaN(t) ? null : t;
}

export function timing(deadline: string | null, now: number): Pick<Tender, 'daysLeft' | 'isOpen'> {
    const t = deadlineTime(deadline);
    if (t === null) return { daysLeft: null, isOpen: null };
    return { daysLeft: Math.floor((t - now) / DAY), isOpen: t > now };
}

// TED dates come as "2026-11-20+01:00" or "2026-12-07Z": keep the date.
export function datePart(s: string | null | undefined): string | null {
    const m = s?.match(/^\d{4}-\d{2}-\d{2}/);
    return m ? m[0] : null;
}

export function mapCategory(raw: string | null | undefined): Tender['category'] {
    switch ((raw ?? '').toLowerCase()) {
        case 'goods':
        case 'supplies':
            return 'goods';
        case 'services':
        case 'consultingservices':
            return 'services';
        case 'works':
            return 'works';
        default:
            return null;
    }
}

export const uniq = <T>(list: T[]) => [...new Set(list)];

export function isoDaysAgo(days: number, now: number): string {
    return new Date(now - days * DAY).toISOString().slice(0, 10);
}

export const blank = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);
