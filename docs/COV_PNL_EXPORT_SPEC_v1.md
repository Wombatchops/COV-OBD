# COV class P&L export: what the daily script adds (v1)

**Status: dashboard side done (v3); script side pending the current `xero_daily_export_v5.ps1`.**

The claude.ai Xero connector's Profit and Loss has no Class filter, so the dashboard can't split shared accounts (wages,
rent, software …) between Design Process and Coastal Vintage / Coast Imports. The Xero **Accounting API** report can:

```
GET https://api.xero.com/api.xro/2.0/Reports/ProfitAndLoss
    ?fromDate=2026-11-16&toDate=2026-11-22
    &trackingCategoryID=b74ba78a-9f89-426a-9a01-88fc7e6c8b14      (Class)
    &trackingOptionID=44eb7266-c80c-4223-9def-9bc5c12c1922        (Coastal Vintage)
headers: Authorization: Bearer <token>, xero-tenant-id: <tenant>, Accept: application/json
```

Coast Imports' option ID is `4c209b17-6314-4d81-8e1f-118af734ec91`. (Design Process `302d4055-…` is never requested.)
The IDs come from the connected organisation's tracking categories (read 29 Nov 2026); the script should look them up by
name each run (`GET /api.xro/2.0/TrackingCategories`) rather than hard-code them.

## Calls per run

- **Weeks** (Monday–Sunday): every week from the first week ending in last FY to the current week (to today) — about 75
  weeks × 2 classes. To stay well inside Xero's limits (60 calls a minute, 5,000 a day), re-read only weeks that ended in
  the last 8 weeks, plus any week missing from the existing file; keep the rest from the previous file.
- **Months**: last FY and this FY to the current month, × 2 classes. `periods=11&timeframe=MONTH` with `fromDate`/`toDate`
  = the latest month returns 12 monthly columns in one call, so 2 calls per class per FY.
- Pause ~1.1 s between calls; on HTTP 429 wait `Retry-After` and retry.
- Scope: `accounting.reports.read` (reports) and `accounting.settings.read` (tracking categories) — the bank-balances app
  likely has the first already (it reads reports); confirm the second, else re-run `-Setup` once.

## File: `COV_PnL_v1.csv`

Saved to the SharePoint folder in site **Mark** the owner chose (29 Nov 2026), via its locally synced path — **not** the
Business OA Dashboard › Input Data folder. One row per period × class × account with a non-zero amount:

| Column | Example |
|---|---|
| `PeriodType` | `Week` or `Month` |
| `PeriodKey` | week: the Sunday `2026-11-22`; month: `2026-11` |
| `PeriodStart`, `PeriodEnd` | `2026-11-16`, `2026-11-22` (the current period ends today) |
| `Class` | `Coastal Vintage` / `Coast Imports` |
| `Section` | `Income`, `Cost of Sales`, `Other Income`, `Operating Expenses` (Xero's report section titles; "Less Operating Expenses" → Operating Expenses) |
| `AccountCode`, `AccountName` | `6-6000`, `Payroll Expenses - Wages` |
| `Amount` | `1234.56` (as the report shows it; expenses positive) |
| `ExportedAt` | `2026-11-30T07:00:00` (local time of the run) |
| `ScriptVersion` | `6` |

Totals / Gross Profit / Net Profit rows are not written (the dashboard adds them up). Write to a temp file and rename, so
the dashboard never reads a half-written file. `COV_Timesheets_v1.csv` (docs/TIMESHEETS_EXPORT_SPEC_v1.md) goes to the
same folder.

## Dashboard (v3)

Inputs › Class P&L file › ↻ Read from SharePoint reads both COV files (a file in a folder whose address contains
`/sites/Mark/` is chosen first; editable on Inputs). Weeks and months in this file replace Xero's by-account figures and
show operating expenses, net profit and net margin. Inputs shows its revenue against Xero by account, month by month.
