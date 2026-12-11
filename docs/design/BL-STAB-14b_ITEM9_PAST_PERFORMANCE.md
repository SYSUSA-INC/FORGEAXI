# BL-STAB-14b item 9 — one past-performance list (short design)

Session FORGE AXI 76, 2026-12-10. For the owner's decision; nothing is
built until it is approved (BL-STAB-14, owner 2026-12-10: "item 9 a
short design first").

## What is there today

The company's past performance lives in two places that never meet.

| | **Settings → Past performance** | **Knowledge base, kind Past performance** |
|---|---|---|
| Where it is kept | `organization.past_performance`, one JSON list | `knowledge_entry` rows of kind `past_performance` |
| What a record holds | customer, contract, value, start, end, description | title, free-text body, tags; a USAspending import also keeps award id, amount, agency, sub-agency, dates, NAICS, PSC, award type, link |
| How records get in | typed by hand in Settings | typed by hand, approved from document extraction, or **imported from USAspending** |
| Audit | `settings.update` (no detail) | `knowledge_entry.create` / `.update` / `.archive`…, `knowledge_artifact.usaspending_import` |

Who reads what:

| Reader | Settings list | Knowledge entries |
|---|---|---|
| Drafting a section | yes (first 3) | yes (search) |
| Company model | yes | yes |
| Capability matrix **Suggest answers** | yes | yes |
| Compliance evidence dock | yes | yes |
| Scout fit (the "proven" cards on a find) | **yes, only this** | no (it reads capability entries only) |
| PWin | no | no |

So a contract imported from USAspending never counts for Scout fit, a
contract typed in Settings never shows in the Knowledge base, and when
both hold the same contract, drafting and Suggest answers can cite it
twice under two references.

## Options

**A. One list: the Knowledge base (recommended).** Past performance is a
knowledge entry. Settings' panel becomes a read-only list with **Add
or import in the Knowledge base**. A one-time data migration copies each
Settings record into a knowledge entry (title "customer · contract",
body the description; customer, contract, value and dates kept in the
entry's details, marked as from Settings, so an older `pp:<id>`
citation still resolves). Every reader above reads the entries; Scout
fit gains the USAspending imports. The Knowledge base's form for a
past-performance entry gets the same fields Settings had (customer,
contract, value, start, end). The Settings column is kept, unread.
*Cost:* one data migration; two PRs (readers and copy; then the
screens). No outside service, no AI cost change.

**B. One list: Settings.** The USAspending import and the Knowledge base
write past performance into the Settings list instead. *Cost:* similar
work, but Settings' list has no search, tags, quality score, reuse
count or archive, so the imported detail (NAICS, PSC, award id) and
the Knowledge base's ranking are lost.

**C. Keep both; every reader reads both.** Scout fit also reads the
entries; nothing is copied. *Cost:* one small PR, but two places to
type the same contract remain and duplicates stay.

## Recommendation

A. The Knowledge base is where the import, the search and the
ranking already are; Settings only adds a second place to type.
