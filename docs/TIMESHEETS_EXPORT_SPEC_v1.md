# COV timesheets export: what the payroll script needs to add (v1)

**Status: specification only — not written into the script, not tested against the real Xero file.**

The COV dashboard's staff hours come from Xero Payroll (Coastal Vintage / Coast Imports staff enter their time there).
The claude.ai Xero connector has no payroll tools, so the hours have to come from a file. The cleanest path is to add one
more file to the existing daily export script (OneDrive › Scripts › DPBB, `xero_daily_export_v5.ps1`), written next to the
others in the SharePoint folder in site **Mark** chosen for the COV files (not Business OA Dashboard › Input Data).

## File

`COV_Timesheets_v1.csv` — one row per person per day per earnings rate. The dashboard finds the file by this exact name
(↻ Read from SharePoint on Inputs) and the columns by name, not position.

| Column | Example | Notes |
|---|---|---|
| `EmployeeName` | `Alex Demo` | First + last name as in Xero Payroll |
| `Date` | `2026-11-24` | ISO date of the day worked |
| `EarningsRate` | `Ordinary Hours` / `Annual Leave` | The pay item name. Any name containing leave / holiday / sick / carer … is counted as **leave**, everything else as **worked** |
| `Hours` | `7.6` | Units for that day |
| `PayCalendar` | `CoV Weekly` | Lets the dashboard leave Design Process staff out (calendars starting "DP" / "Design Process" start unticked) |
| `Status` | `APPROVED` | Rows with DRAFT / REJECTED / DELETED are ignored |
| `ScriptVersion` | `6` | As in the other files |

Keep the last 2 financial years (or everything since 1 July of last FY), rewritten in full each run.

## Where the data is in Xero (Payroll AU API v1)

- `GET https://api.xero.com/payroll.xro/1.0/Timesheets?where=StartDate>=DateTime(2025,07,01)` (paged, 100 per page) → each
  timesheet has `EmployeeID`, `StartDate`, `EndDate`, `Status` and `TimesheetLines[]`; each line has `EarningsRateID` and
  `NumberOfUnits[]` — **one number per day** from `StartDate`. Write one CSV row per non-zero day.
- `GET /PayItems` → `EarningsRates[]` (`EarningsRateID` → `Name`).
- `GET /Employees` (already called) → name and `PayrollCalendarID`; `GET /PayrollCalendars` → calendar name.
- **Leave** taken through leave applications isn't on the timesheet. Either add it from `GET /LeaveApplications`
  (`LeavePeriods[]` with `PayPeriodStartDate` / `PayPeriodEndDate` / `NumberOfUnits` — write `EarningsRate` = the leave
  type name and spread across the period, or use `StartDate`/`EndDate` columns instead of `Date`: the dashboard spreads a
  period's hours evenly over its days), or accept that leave shows only where it's on a timesheet.

## Permissions

Reading timesheets needs the Xero OAuth scope **`payroll.timesheets.read`** (and `payroll.settings.read` for pay items /
calendars, which the script likely already has). If the "DP Bank Balances" app's consent doesn't include it, the script's
`-Setup` must be run once more to re-consent. Check this first — it's the most likely blocker.

## Until then

Upload any timesheet file on Inputs › Staff timesheets: CSV or Excel with an employee column, a date column (or a period
start + end) and an hours column. Xero Payroll's own report exports (e.g. a pay-run or timesheet summary saved as CSV) are
read if they have those columns.
