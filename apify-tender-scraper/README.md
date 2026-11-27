# Public Tender Monitor: EU, UK and South Africa Government Tenders

Get open government tenders from three official procurement portals in **one clean, identical format**:

| Portal | Coverage |
|---|---|
| **TED** (Tenders Electronic Daily) | All EU member states plus EEA and other participating countries: 30+ countries |
| **UK Find a Tender** | UK public sector tenders |
| **South Africa eTenders** | National, provincial and municipal tenders and RFQs |

Filter by keyword, country, CPV code, value and deadline. Switch on **monitor mode** and schedule the Actor daily: each run returns only the tenders you have not seen before, so you get a feed of fresh leads and pay only for new ones.

## Who it is for

- **Suppliers and contractors** who want every relevant open tender in one sheet instead of checking three portals.
- **Bid writers and consultancies** who track opportunities for several clients (one monitor per client).
- **Lead generation and sales teams** selling to the public sector.
- **Tender alert services and CRMs** that need a reliable feed through the Apify API.

## Why this Actor

- **One schema for three regions.** Every record has the same fields (title, buyer, country, deadline, days left, value, currency, CPV codes, link), so a European, British and South African tender land in the same spreadsheet columns.
- **Monitor mode built in.** It remembers what it already gave you, per monitor name, and skips it next time.
- **Official APIs only.** Data comes from the portals' own public APIs, not from screen scraping, so a site redesign does not break it.
- **Survives eTenders' broken records.** The South Africa API returns a server error for any page that contains certain records. This Actor narrows the page down and skips only those records instead of failing or silently losing the rest of the page.
- **Precise keyword matching for TED.** TED's own text search matches words anywhere in a notice, including boilerplate, so "software" also returns lift maintenance contracts. By default this Actor also requires the keyword in the title (which includes the English CPV category name) or the description. A "broad" switch keeps TED's looser search if you want every possible match.
- **English titles for EU tenders**, with the original language title alongside.
- **Closed tenders filtered out** by default, with days left to the deadline on every record.

## Input examples

New IT tenders across all three regions, last 7 days:

```json
{
    "keywords": ["software", "cloud", "cyber security"],
    "publishedWithinDays": 7
}
```

Construction tenders in Ireland and the UK worth at least 1,000,000, as a daily monitor:

```json
{
    "countries": ["IE", "GB"],
    "cpvPrefixes": ["45"],
    "minValue": 1000000,
    "onlyNew": true,
    "monitorName": "construction-ie-uk",
    "publishedWithinDays": 3
}
```

South African cleaning and security RFQs, excluding hygiene supplies:

```json
{
    "sources": ["za-etenders"],
    "keywords": ["cleaning", "security services"],
    "excludeKeywords": ["sanitary"]
}
```

## Output

One record per tender:

```json
{
    "id": "uk-fts:ocds-h6vhtk-07bafd",
    "source": "uk-fts",
    "sourceId": "112479-2026",
    "reference": "C485290",
    "country": "GB",
    "region": "UKG",
    "title": "Community Health Improvement and Lifestyle Service",
    "titleOriginal": null,
    "description": "NHS Coventry and Warwickshire Integrated Care Board are inviting suitably qualified and experienced suppliers...",
    "buyer": "NHS Coventry and Warwickshire Integrated Care Board",
    "category": "services",
    "procedure": "Open procedure",
    "cpvCodes": ["98334000"],
    "value": 3750888,
    "currency": "GBP",
    "publishedAt": "2026-11-27T10:55:59Z",
    "deadline": "2026-12-14T17:00:00Z",
    "daysLeft": 17,
    "isOpen": true,
    "url": "https://www.find-tender.service.gov.uk/Notice/112479-2026",
    "documents": [],
    "scrapedAt": "2026-11-27T11:03:02.453Z"
}
```

Download it as JSON, CSV, Excel or HTML, or pull it through the Apify API. The run's `OUTPUT` record shows how many tenders each portal delivered and whether any portal failed.

## Field notes

- `value` is the buyer's estimate in the tender's own currency. Many tenders do not publish one; those have `null`.
- `deadline` is a full timestamp for the UK and South Africa. TED gives a date only, which is treated as the end of that day.
- For multi-lot TED tenders, `deadline` is the earliest lot deadline.
- South Africa eTenders publishes no CPV codes, so a CPV filter does not narrow South African tenders. Use keywords for those.
- South African times are passed on as the portal publishes them.

## Scheduling a daily feed

1. Set your filters, switch on **Monitor mode**, give the monitor a name.
2. Set "Published in the last N days" to 3, so a missed day is still covered.
3. Create a schedule (Actor page, Schedules) to run it every morning.
4. Connect the dataset to Google Sheets, Slack, email, Zapier or Make with Apify integrations.

## Pricing

Pay per result: you pay only for tenders delivered to your dataset, with no charge for starting a run. In monitor mode, repeats are never delivered, so you never pay twice for the same tender. You can cap the cost of any run with the maximum cost setting.

## FAQ

**Is this legal?** Yes. All three portals publish this data through public APIs as open government data (TED and UK under open licences, South Africa under the ODC Public Domain Dedication).

**How fresh is the data?** Each run reads the portals live. TED publishes new notices every working day; the UK and South Africa publish continuously.

**Can you add another country?** Open an issue on the Actor page with the portal you need.
