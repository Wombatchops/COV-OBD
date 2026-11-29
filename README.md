# COV-OBD — Coastal Vintage + Coast Imports Overall Business Dashboard

One self-contained page with the **Weekly** and **Monthly** dashboards (plus **Inputs**) for Coastal Vintage and Coast
Imports combined. Built from the setout of the Design Process Overall Business Dashboard (Wombatchops/Overall-Business-Dashboard,
release 83 — Dashboards v10), with the Coastal Vintage logo and the coastalvintage.com.au palette
(blue `#18478a`, deep teal `#103a3a`, cream `#f4f1e9`, terracotta `#c25b41`; Libre Baskerville + Instrument Sans).

**Design Process is left out of every figure.** The Xero organisation "DESIGN PROCESS" holds three Class options
(Design Process, Coastal Vintage, Coast Imports); this dashboard uses Coastal Vintage + Coast Imports only.

| File | What |
|---|---|
| `COV_Overall_Business_Dashboard_v2.html` | **The dashboard** (built; open it, or publish it as the claude.ai artifact) |
| `src/app_v1.html` | Page source (HTML/CSS/JS) — edit this, then build |
| `src/cov_core_v1.js` | Pure logic: account filter, Xero fetch plan, P&L and timesheet parsers, hours, forecast |
| `scripts/build_v1.mjs` | `node scripts/build_v1.mjs` → inlines the core and the logo into the built page |
| `tests/core.test.mjs` | Unit tests (`node --test tests/*.test.mjs`) — made-up figures only |
| `tests/e2e_v1.py` | Browser test with a mock Xero connector and made-up files (`python3 tests/e2e_v1.py`) |
| `docs/COV_PNL_EXPORT_SPEC_v1.md` | The class-filtered P&L the daily script writes (exact opex / net profit) |
| `docs/TIMESHEETS_EXPORT_SPEC_v1.md` | What the daily payroll script must add so staff hours load from SharePoint |
| `assets/` | Logo (original + white / blue cut-outs) |

## Where each figure comes from

| Figure | Source | Exact? |
|---|---|---|
| Revenue (Coastal Vintage / Coast Imports) | Xero live P&L, accounts `Income - Coastal Vintage` (4-0100), `Income - Coast Imports` (4-0150) | Yes, while sales are coded to those accounts |
| Cost of sales, gross profit | Xero live, shop-stock accounts 5-0000…5-0600 (COGS, Opening Stock, Stock Purchases, Freight, Packaging, Workshop Exp, Less Closing Stock) | Yes, same condition |
| Operating expenses, net profit, net margin, wages % | **v3:** `COV_PnL_v1.csv` from the daily script (Xero API P&L filtered by Class, weekly + monthly; docs/COV_PNL_EXPORT_SPEC_v1.md), read from the SharePoint folder in site Mark; fallback: an uploaded class-filtered P&L (monthly) | Yes — Xero's connector has no class filter and shared accounts (wages, rent, software …) can't be split by account |
| Staff hours, leave, revenue per hour | Xero Payroll timesheets: `COV_Timesheets_v1.csv` from SharePoint (needs the script change in docs/) or an uploaded timesheet CSV / Excel | As entered in Xero |
| Weekly | One Xero P&L per Monday–Sunday week (named by the Sunday), this FY and last FY | |
| Monthly | Calendar months; an uploaded class P&L wins for months finished when it was uploaded; Inputs shows the upload vs Xero-by-account revenue difference per month | |

The first ↻ Fetch from Xero reads ~47 reports (this FY + last FY, weeks and months, two periods per call); later fetches
re-read only the current and last three weeks / recent months.

## Known gaps

1. **Opex / net profit need the class file** (`COV_PnL_v1.csv` from the daily script — script change pending) or the monthly
   upload. The banner says when the latest month has neither, or the file is 3+ days old.
2. **Staff hours need a file.** The payroll script doesn't yet write timesheets — see `docs/TIMESHEETS_EXPORT_SPEC_v1.md`
   (likely needs the `payroll.timesheets.read` scope re-consented). Until then, upload a timesheet export.
3. Revenue is by account. If a Coastal Vintage sale is coded to the generic `Income` account (or a Design Process invoice to
   a COV account) the weekly figures are off; the Inputs reconciliation against the class upload shows it month by month.
4. Settings, notes and the Xero copy are kept per browser (Copy / Paste settings on Inputs to move them). No shared
   database yet (the DP dashboard's shared-settings pattern can be added in v2).
5. Not yet checked against a real Coastal Vintage P&L export or real timesheets — first real use should compare one month
   against Xero's own Profit and Loss (Class = Coastal Vintage, Coast Imports).

## claude.ai artifact

Live page: https://claude.ai/artifact/DDGvqiwxahNGzTaYSwn4W4 (private to the owner until shared).


Published with the `mcp` capability: connector **Xero** → `get_connected_organisations`, `get_profit_and_loss`;
connector **Microsoft 365** → `sharepoint_search`, `read_resource`. A republish that passes capabilities must restate both.

## Release routine

1. Edit `src/`, bump `APP_VERSION` and add a `VERSIONS` line in `src/app_v1.html` (the built file is `_v<APP_VERSION>`;
   move the old built file to `archive/`).
2. `node scripts/build_v1.mjs`, `node --test tests/*.test.mjs`, `python3 tests/e2e_v1.py` — all must pass.
3. Commit, push, republish the artifact to the same URL.
4. Never commit real Xero or payroll data (`.cache/` is ignored).
