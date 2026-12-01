# Scout sources research: the session script

Backlog entry: BL-SCOUT-SOURCES (`docs/BACKLOG.md`). The owner runs this
research in Claude Chat, in parallel with the build. Paste everything
below the line into a new chat, then tell it which track to run (the
last section says how). One track per chat keeps each one focused; R3
is one chat per state.

Bring the results back by pasting the CSV blocks (or attaching the
files) into the FORGE session, which files them under
`docs/research/scout-sources/`.

---

You are helping me research where public-sector and enterprise buyers in
the United States publish their open solicitations (bids, RFPs, RFQs,
RFIs), so that my company's software can read those pages itself. Use
web search and open the pages yourself. I need facts I can build on, not
a summary of the market.

## Background

My company makes ForgeAXI, a proposal lifecycle platform for companies
that sell to government and to large enterprises. One part of it, the
Scout, finds opportunities for each customer every night. Today it reads
SAM.gov (federal). We want to add state, local and education buyers
("SLED") and, where possible, enterprise buyers.

We have decided NOT to buy or license data from bid aggregators
(HigherGov, GovSpend, BidPrime, BidNet Direct, GovWin, DemandStar's
paid feed, Periscope's BidSync and similar). They are competitors. We
will read the original sources ourselves: the agency's own page, the
procurement platform the agency uses, or an official government API or
open-data set. So an aggregator is never an acceptable "source" in your
answers, although its public statements about how it collects data are
useful evidence.

We will read sources politely and lawfully: only pages that are public
without signing in, respecting robots.txt and published terms, at a low
request rate. So for every source I need to know what its robots.txt
and terms actually say.

## Rules for this research

1. Open the page before you state a fact about it. If you could not
   open it, say "not opened" and why. Never fill a cell from memory or
   by guessing.
2. Give the URL you took each fact from.
3. Mark every fact "confirmed" (you read it on the page) or
   "unconfirmed" (inferred, or from a third party).
4. Do not create accounts, sign in, submit forms, or accept terms on my
   behalf. Do not try to get past a login, a CAPTCHA or a block. If a
   list needs a sign-in, record that and move on.
5. Do not download in bulk. Looking at a page, its robots.txt, its
   terms and one sample listing is enough.
6. Quote robots.txt lines and terms sentences exactly, in quotation
   marks, and keep each quote short. Do not paraphrase a restriction
   into something softer or harder than it is.
7. If something is a legal question (is this allowed?), report what the
   document says and stop there. Do not give a legal opinion.
8. When you finish a batch, tell me what you could not find or open, so
   I do not mistake a gap for a "no".

## What to record for every source

Give me one CSV block per batch, with exactly these columns, in this
order. Use `;` inside a cell where you need a list, wrap cells that
contain commas in double quotes, and write `unknown` where you could
not find out (never leave a cell empty).

```
source_name,level,state,owner_type,list_url,platform,public_without_login,delivery,data_endpoint,feed_or_export,official_api,api_fee,robots_url,robots_says,terms_url,terms_on_automation,terms_on_reuse,documents_public,update_pattern,volume_hint,notes,confidence,checked_on
```

- `source_name`: the buyer or portal, e.g. "State of Delaware — Bid Solicitation Directory".
- `level`: `state`, `county`, `city`, `school_district`, `higher_ed`, `special_district`, `cooperative`, `enterprise`, `platform`.
- `state`: two-letter code, or `US` for nationwide, or `n/a`.
- `owner_type`: `government` (the agency runs the site itself) or `vendor_platform` (it sits on a commercial platform) or `enterprise`.
- `list_url`: the page that lists open solicitations.
- `platform`: the software behind it if you can tell (Bonfire/Euna, OpenGov, Periscope/BuySpeed, PlanetBids, Public Purchase, Jaggaer, IonWave, Tyler, DemandStar, Bidnet, Ariba, Coupa, custom, unknown). Say how you could tell in `notes`.
- `public_without_login`: `yes`, `no`, or `partly` (say which part in `notes`).
- `delivery`: how the list reaches the browser: `html_table`, `json_xhr`, `pdf`, `rss`, `embedded_frame`, `unknown`.
- `data_endpoint`: the address of a JSON or data request behind the page if it is visible, else `none seen`.
- `feed_or_export`: any RSS/Atom feed, CSV/Excel export or email-alert sign-up, with its URL.
- `official_api`: a documented API or open-data set for solicitations, with the documentation URL, else `none found`.
- `api_fee`: the stated price or `free` or `not stated`.
- `robots_url` and `robots_says`: the robots.txt address and the lines that bear on the listing pages, quoted; or `no robots.txt`.
- `terms_url`, `terms_on_automation`, `terms_on_reuse`: the terms page, and short exact quotes about automated access (robots, scraping, crawlers) and about reusing or redistributing the content; or `silent`.
- `documents_public`: can the solicitation's attached documents be downloaded without signing in? `yes`, `no`, `some`.
- `update_pattern`: what you can tell about how often it changes.
- `volume_hint`: roughly how many open solicitations were listed when you looked.
- `confidence`: `confirmed` or `unconfirmed` for the row as a whole.
- `checked_on`: today's date.

After each CSV block, add at most ten lines of plain notes: anything
surprising, and the list of what you could not open.

## The tracks

Do only the track I name. Work in batches of about ten sources, give me
the CSV for the batch, then continue without waiting unless I stop you.

### R1. The procurement platforms

Goal: the list of software platforms that US state, local and education
agencies use to publish solicitations, because one reader per platform
covers every agency on it.

For each platform (start with Bonfire / Euna Procurement, OpenGov
Procurement (ProcureNow), Periscope S2G / BuySpeed, PlanetBids, Public
Purchase, Jaggaer, IonWave, Tyler Technologies, DemandStar, Bidnet
Direct's agency portals, BidExpress / Infotech, QuestCDN, Negometrix /
Mercell, Vendor Registry, Bidlocker, eCivis, and any others you find):

- one `platform` row with the facts above, taken from the platform's
  own site and from one real agency portal on it;
- how an agency portal is addressed (for example
  `<agency>.bonfirehub.com/portal`), with three real examples;
- whether the open-solicitation list is public without signing in on
  those examples;
- whether there is any public directory of the agencies on the platform,
  or another reliable way to enumerate them (a customer list, a search
  page, a sitemap);
- the platform's terms on automated access and on reuse, quoted;
- any published API, partner or data programme, and its price;
- your best sourced estimate of how many agencies use it, with the
  source.

Finish R1 with a ranking of the platforms by agencies covered and by
how open they are to being read, in a short table.

### R2. The states

Goal: for each of the 50 states, the District of Columbia, Puerto Rico,
Guam, the US Virgin Islands, American Samoa and the Northern Mariana
Islands: the central procurement site where state agencies post open
solicitations.

For each: one row for the central site (some states have two: goods and
services, and construction or transportation; give a row for each), and
one row for any official open-data set or API that lists open
solicitations (look on the state's open-data portal, e.g. Socrata or
CKAN sites, and say clearly whether a data set holds OPEN SOLICITATIONS
or only AWARDED CONTRACTS, which is not what I need).

Work alphabetically, ten states per batch.

### R3. Local government and education, one state per chat

I will name the state. For that state, find where each of these posts
open solicitations, one row each:

- the 15 largest counties by population;
- the 15 largest cities;
- the 15 largest school districts by enrolment;
- every public university system and the 10 largest community colleges;
- the largest transit agencies, airports, ports, water and power
  authorities, and housing authorities (up to 15);
- purchasing cooperatives based in the state.

Tell me how you chose "largest" (the source of the ranking). Where many
buyers share one platform or one regional portal, say so in `notes`:
that is exactly what I am looking for.

### R4. Enterprise (commercial) buyers

Goal: what can be read about private companies' open sourcing events
without a supplier login.

- SAP Ariba / SAP Business Network Discovery: what is public on the
  open web, what needs a supplier account, whether there is an official
  API for public postings (look at `developer.ariba.com` and SAP Help),
  who is allowed to use it, its terms and price.
- The same for Coupa, Jaggaer, Oracle (Fusion sourcing / supplier
  portal), Workday Strategic Sourcing (Scout RFP), GEP, Ivalua and
  Zycus.
- The public supplier or "doing business with us" pages of the 20
  largest US defence and government primes, the 20 largest utilities,
  the 20 largest hospital systems and the 20 largest universities'
  private-side purchasing: do they publish open opportunities publicly,
  and where?

Use the same CSV columns, with `level` = `enterprise`. Be strict about
`public_without_login`: an invitation-only event is `no`.

### R5. How the aggregators collect

Goal: evidence, not speculation, about how GovSpend, HigherGov,
BidPrime, BidNet Direct, DemandStar, GovWin (Deltek), Periscope,
GovTribe, Bid Banana, FindRFP and RFPMart obtain SLED solicitations.

For each, find and quote: what the company itself says (data-source
pages, FAQs, help centres, filings); what its job postings say about
crawling, data entry or public-records work; any reported disputes,
lawsuits or cease-and-desist letters involving scraping of procurement
sites; any state or agency policy about bid-aggregator access; and any
public-records (FOIA) practice. Give a URL for every claim. This track
produces a written report, not a CSV: one section per company, then a
one-page summary of the methods and of what went wrong for anyone.

### R6. Background for the lawyer

Goal: a reading list for a lawyer, not legal advice. Collect, with
links and one-line descriptions: the leading US cases on reading public
websites by software (hiQ v. LinkedIn, Van Buren v. United States,
Meta v. Bright Data, X Corp. v. Bright Data, Ryanair v. Booking, and
any involving government or procurement sites); the federal statute on
copyright in government works and how it does and does not apply to
state and local governments; any state statutes or attorney-general
opinions on automated access to public government sites or on public
bid notices; and how state public-records laws treat bid documents.
State what each source says in a sentence, and do not draw conclusions.

## How to start

Reply with one sentence confirming the track I name and the first batch
you will do, then begin. If I have not named a track, ask me which one.
