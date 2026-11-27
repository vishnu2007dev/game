# Market analysis: a government tender Actor on the Apify Store

Research date: 27 November 2026. Numbers come from the Apify Store API
(`api.apify.com/v2/store`), which reports lifetime users and users in the
last 30 days for every public Actor.

## The short version

- The tender niche is **crowded and small**. Over 100 tender or
  procurement Actors exist, and the most used one has about 180 users
  ever. For comparison, popular e-commerce scrapers have 5,000 to 17,000.
- **Every gap gets filled quickly.** Even narrow portals (South Africa
  eTenders, Netherlands TenderNed, Philippines PhilGEPS) already have 5 to
  10 Actors each, mostly from publishers who push out dozens of Actors.
  Most of those have 2 to 10 users.
- Demand is real but thin: the busiest procurement Actors have 20 to 40
  active users a month.
- So the way to win is **quality and coverage, not being first**: one
  Actor that is clearly more useful than the clones, and an honest
  revenue goal.

## Competitors (lifetime users / users in the last 30 days)

| Actor | Portal | Users | 30 days |
|---|---|---|---|
| jungle_synthesizer/samgov-scraper | SAM.gov (US) | 180 | 8 |
| fortuitous_pirate/sam-gov-scraper | SAM.gov (US) | 159 | 39 |
| parseforge/governmentbids-scraper | BidNet (US states) | 121 | 27 |
| jungle_synthesizer/india-eprocure-tender-scraper | India | 111 | 11 |
| lofomachines/public-tenders-scraper | Global aggregator | 88 | 5 |
| foxlabs/ted-tenders | EU TED | 72 | 21 |
| gallant_illustration/bonfire-procurement-scraper | Bonfire (US/CA) | 62 | 24 |
| memo23/ted-tenders-scraper | EU TED | 58 | 21 |
| dltik/ted-europa-scraper | EU TED | 55 | 12 |
| automation-lab/singapore-gebiz | Singapore | 50 | 25 |
| automation-lab/ungm-tender-notices-scraper | UN | 40 | 22 |
| ciel_labs/uk-government-tenders-contracts-finder | UK | 34 | 17 |
| neverempty/uk-tenders-scraper | UK | 21 | 9 |
| publicmoney, dottti, gtnetworks, agents001, scrapingmonkey, openprocure | South Africa eTenders | 2 to 4 each | 0 to 2 |

There are also at least 8 TED Actors, 30+ SAM.gov Actors, about 10
TenderNed Actors, and several "global" aggregators, none with more than
about 90 users.

## Pricing in the niche

Almost all use pay per result. Typical: **$1 to $5 per 1,000 tenders**,
some with a small start fee. Outliers: BidNet at about $17 per 1,000,
CanadaBuys and CaleProcure at $30 per 1,000.

## What buyers want (from listings, use cases and tender alert services)

1. Every relevant open tender for their trade, without checking several
   portals.
2. Only new ones, every day (alerts), not the same list again.
3. Clean fields they can sort: deadline, value, buyer, country, link.
4. No noise. A keyword search that returns lift maintenance for
   "software" wastes their time.
5. It keeps working. A tender feed that breaks for a week loses the user.

## What was built and why

`public-tender-monitor` reads EU TED, UK Find a Tender and South Africa
eTenders, chosen because:

- All three have **official, documented, free APIs with no key**, so the
  Actor is cheap to keep running (no fragile HTML parsing, no proxies).
- Together they cover 30+ countries in three regions, and **no existing
  Actor combines the UK and South Africa with TED**. Existing
  aggregators are mostly US focused.
- Concrete quality edges found while testing against the live APIs:
  - The South Africa API returns HTTP 500 for any page containing certain
    broken records (22 of about 900 in one week). A normal scraper either
    crashes there or loses the whole page. This Actor narrows the page
    down and skips only the broken records.
  - The UK API's `stages=tender` filter drops most tenders (29 instead of
    489 for one week). This Actor reads the full feed and filters itself.
  - TED's full text search is noisy; this Actor checks the match against
    the title and description by default.
- Monitor mode (only new tenders) is built in, so a scheduled run is a
  daily alert and the user pays only for new tenders.

## Suggested pricing

**$2 per 1,000 tenders ($0.002 each), no start fee.** That is in the
middle of the market, and monitor mode keeps a user's bill small and
predictable, which helps retention.

## Revenue: honest expectations

Apify keeps a share of pay per result revenue (20% at the time of
writing; check the current terms) and the developer pays the compute the
runs use (a typical run here is 1 to 2 minutes, a cent or two).

| Scenario | Monthly tenders billed | Gross | Roughly to you |
|---|---|---|---|
| 1 daily monitor user (about 50 new tenders a day) | 1,500 | $3 | $2 |
| 8 such users | 12,000 | $24 | $18 |
| 30 users, some pulling bulk history | 60,000 | $120 | $90 |

Covering a $20 a month subscription means about **8 to 10 regular
users**. The best Actors in this niche have 20 to 40 active users a
month, so that is reachable but not guaranteed, and it takes time (expect
months, not days) for Store search and ratings to build up.

## How to give it the best chance

1. Publish with the README as the Store page; the title and first lines
   carry the Store search terms (TED, Find a Tender, eTenders, government
   tenders, public procurement, RFP).
2. Run it yourself on a daily schedule, so you notice if a portal changes
   before users do.
3. Answer every issue on the Actor page fast; ratings drive ranking.
4. After 4 to 6 weeks, check which portal people use most and add the
   next one that buyers ask for (likely candidates with official APIs:
   UK Contracts Finder for below threshold UK tenders, and Canada's
   CanadaBuys open data).
