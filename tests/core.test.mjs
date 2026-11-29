// Unit tests for src/cov_core_v1.js (made-up figures only — never real Xero data). Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../src/cov_core_v1.js', import.meta.url), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src + '\nthis.X = { covFetchPlan, covNeedsFetch, covPairCalls, covPnlSide, covSum, covParsePnlRows, covMonthFigures, covParseTimesheets, covHoursIndex, covCsvRows, covAdd, covForecastFy, covWeekEnd, covIso, covFyOf, covStaffIncluded, covDateOf };', ctx);
const X = ctx.X;
const plain = (o) => JSON.parse(JSON.stringify(o));

test('weeks are Monday–Sunday keyed by the Sunday; the current week is partial', () => {
  const p = X.covFetchPlan(new Date(2026, 10, 26));   // Thu 26 Nov 2026
  const last = p.weeks[p.weeks.length - 1];
  assert.equal(last.key, '2026-11-29'); assert.equal(last.start, '2026-11-23'); assert.equal(last.end, '2026-11-26'); assert.equal(last.partial, true);
  assert.equal(p.weeks[0].key, '2025-07-06');   // first Sunday on/after 1 Jul 2025 (last FY)
  assert.equal(p.months[0].key, '2025-07'); assert.equal(p.months[p.months.length - 1].key, '2026-11'); assert.equal(p.months.length, 17);
});

test('adjacent periods share a call; the comparison is the earlier one', () => {
  const p = X.covFetchPlan(new Date(2026, 10, 26));
  const calls = X.covPairCalls(p.weeks.slice(-4));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].cur.key, '2026-11-29'); assert.equal(calls[0].cmp.key, '2026-11-22');
  const gap = X.covPairCalls([p.weeks[0], p.weeks[5]]);
  assert.equal(gap.length, 2); assert.equal(gap[0].cmp, null);
});

test('only Coastal Vintage / Coast Imports and shop-stock accounts are kept', () => {
  const payload = {
    income_accounts: { all_accounts: [{ account_name: 'Income', current_balance: '500000' }, { account_name: 'Income - Coastal Vintage', current_balance: '1000.50' }, { account_name: 'Income - Coast Imports', current_balance: '200', comparison_balance: '50' }] },
    cost_of_sales_accounts: { all_accounts: [{ account_name: 'COGS Payroll Expenses - Wages', current_balance: '9000' }, { account_name: 'Stock Purchases - Coastal Vintage', current_balance: '300' }, { account_name: 'Packaging', current_balance: '20' }, { account_name: 'Less Closing Stock', current_balance: '-50' }] },
    expense_accounts: { all_accounts: [{ account_name: 'Rent Expense', current_balance: '2000' }, { account_name: 'Rent Shop', current_balance: '400' }] },
  };
  const lines = X.covPnlSide(payload, 'current');
  assert.deepEqual(plain(lines.map((l) => l.name)), ['Income - Coastal Vintage', 'Income - Coast Imports', 'Stock Purchases - Coastal Vintage', 'Packaging', 'Less Closing Stock', 'Rent Shop']);
  const s = X.covSum(lines, false);
  assert.equal(s.revenue, 1200.5); assert.equal(s.cov, 1000.5); assert.equal(s.coi, 200); assert.equal(s.cos, 270); assert.equal(s.gp, 930.5);
  assert.equal(s.opex, null); assert.equal(s.net, null); assert.equal(s.opexOwn, 400);
  const cmp = X.covSum(X.covPnlSide(payload, 'comparison'), false); assert.equal(cmp.revenue, 50);
});

test('class-filtered P&L upload: months, sections, net profit; a Design Process file is refused', () => {
  const rows = [['Profit and Loss'], ['Demo Pty Ltd'], ['For the 2 months ended 31 October 2026'], ['Class is Coastal Vintage, Coast Imports'], [],
    ['Account', 'Oct 2026', 'Sep 2026'], ['Trading Income'], ['Income - Coastal Vintage', 1000, 800], ['Income - Coast Imports', '200.00', '0.00'], ['Total Trading Income', 1200, 800],
    ['Cost of Sales'], ['Stock Purchases - Coastal Vintage', 400, 300], ['Total Cost of Sales', 400, 300], ['Gross Profit', 800, 500],
    ['Operating Expenses'], ['Payroll Expenses - Wages', 300, 300], ['Rent Expense', '(50.00)', 100], ['Total Operating Expenses', 250, 400], ['Net Profit', 550, 100]];
  const p = X.covParsePnlRows(rows);
  assert.deepEqual(plain(Object.keys(p.months).sort()), ['2026-09', '2026-10']);
  assert.equal(p.problems.length, 0);
  const s = X.covSum(p.months['2026-10'], true);
  assert.equal(s.revenue, 1200); assert.equal(s.coi, 200); assert.equal(s.gp, 800); assert.equal(s.opex, 250); assert.equal(s.net, 550); assert.equal(s.wages, 300);
  const dp = X.covParsePnlRows(rows.map((r, i) => (i === 3 ? ['Class is Design Process'] : r)));
  assert.ok(dp.problems.some((t) => /Design Process/.test(t)));
});

test('an upload month wins once finished; otherwise Xero', () => {
  const up = { storedAt: new Date(2026, 10, 5).getTime(), months: { '2026-10': [{ sec: 'income', name: 'Income - Coastal Vintage', amount: 100, brand: 'cov' }], '2026-11': [{ sec: 'income', name: 'Income - Coastal Vintage', amount: 5, brand: 'cov' }] } };
  const xm = { '2026-10': { sum: { revenue: 99 } }, '2026-11': { sum: { revenue: 7 }, partial: true } };
  assert.equal(X.covMonthFigures('2026-10', xm, up).src, 'upload');
  assert.equal(X.covMonthFigures('2026-11', xm, up).src, 'xero');
});

test('timesheets: daily and pay-period layouts, leave, Design Process calendars left out', () => {
  const daily = X.covCsvRows('Employee Name,Date,Earnings Rate,Hours,Pay Calendar\nAnna Shop,24/11/2026,Ordinary Hours,7.6,CoV Weekly\nAnna Shop,25/11/2026,Annual Leave,7.6,CoV Weekly\nDan Draft,24/11/2026,Ordinary Hours,8,DP Fortnightly\n"Ben, Jr",2026-11-30,Ordinary Hours,5,Monthly Sally\n');
  const t = X.covParseTimesheets(daily);
  assert.equal(t.layout, 'daily'); assert.equal(t.entries.length, 4); assert.equal(t.entries[3].name, 'Ben, Jr');
  const H = X.covHoursIndex(t.entries, {});
  const wk = H.weeks['2026-11-29'];
  assert.equal(wk.w, 7.6); assert.equal(wk.l, 7.6);
  assert.deepEqual(plain(Object.keys(wk.leave)), ['Annual Leave']);
  assert.equal(H.staff.find((s) => s.name === 'Dan Draft').included, false);
  assert.equal(H.weeks['2026-12-06'].w, 5);
  const H2 = X.covHoursIndex(t.entries, { 'Dan Draft': true });
  assert.equal(H2.weeks['2026-11-29'].w, 15.6);
  const per = X.covParseTimesheets([['Employee', 'Period Start', 'Period End', 'Hours'], ['Cara', '2026-11-23', '2026-11-29', 35]]);
  assert.equal(per.layout, 'period'); assert.equal(per.entries.length, 7);
  assert.equal(Math.round(X.covHoursIndex(per.entries, {}).weeks['2026-11-29'].w * 100) / 100, 35);
});

test('forecast = FY to date + weeks left × 13-week average', () => {
  const keys = [], F = {};
  for (let i = 0; i < 20; i++){ const d = new Date(2026, 6, 5 + 7 * i), k = X.covIso(d); keys.push(k); F[k] = { revenue: 1000 }; }
  const f = X.covForecastFy(F, keys, keys[19]);
  assert.equal(f.ytd, 20000); assert.equal(f.avg13, 1000); assert.equal(f.arr, 52000);
  assert.equal(f.forecast, 20000 + 1000 * f.weeksLeft); assert.ok(f.weeksLeft > 25 && f.weeksLeft < 35);
});

test('covAdd keeps net profit only when every part is exact', () => {
  const a = X.covAdd([{ revenue: 10, gp: 5, net: 2, opex: 3, exact: true }, { revenue: 10, gp: 5, net: null, exact: false }]);
  assert.equal(a.revenue, 20); assert.equal(a.net, null);
  const b = X.covAdd([{ revenue: 10, gp: 5, net: 2, opex: 3, wages: 1, exact: true }]); assert.equal(b.net, 2);
});

test('class P&L file from the script: exact by class, Design Process rows ignored, script wins', () => {
  const ctx2 = {}; vm.createContext(ctx2); vm.runInContext(src + '\nthis.Y = { covParseClassPnl, covPeriodFigures, covCsvRows };', ctx2);
  const Y = ctx2.Y;
  const csv = 'PeriodType,PeriodKey,PeriodStart,PeriodEnd,Class,Section,AccountCode,AccountName,Amount,ExportedAt,ScriptVersion\n'
    + 'Week,2026-11-22,2026-11-16,2026-11-22,Coastal Vintage,Income,4-0100,Income - Coastal Vintage,1000,2026-11-29T07:00:00,6\n'
    + 'Week,2026-11-22,2026-11-16,2026-11-22,Coast Imports,Income,4-0000,Income,300,2026-11-29T07:00:00,6\n'
    + 'Week,2026-11-22,2026-11-16,2026-11-22,Coastal Vintage,Cost of Sales,5-0200,Stock Purchases - Coastal Vintage,400,2026-11-29T07:00:00,6\n'
    + 'Week,2026-11-22,2026-11-16,2026-11-22,Coastal Vintage,Operating Expenses,6-6000,Payroll Expenses - Wages,250,2026-11-29T07:00:00,6\n'
    + 'Week,2026-11-22,2026-11-16,2026-11-22,Design Process,Income,4-0000,Income,99999,2026-11-29T07:00:00,6\n'
    + 'Month,2026-10,2026-10-01,2026-10-31,Coast Imports,Operating Expenses,6-5600,Rent Expense,"1,200.50",2026-11-29T07:00:00,6\n';
  const p = Y.covParseClassPnl(Y.covCsvRows(csv));
  assert.equal(p.problems.length, 0);
  const f = Y.covPeriodFigures('weeks', '2026-11-22', { '2026-11-22': { sum: { revenue: 5 } } }, p, null);
  assert.equal(f.src, 'script'); assert.equal(f.revenue, 1300); assert.equal(f.coi, 300); assert.equal(f.gp, 900); assert.equal(f.opex, 250); assert.equal(f.net, 650); assert.equal(f.wages, 250);
  assert.equal(Y.covPeriodFigures('months', '2026-10', {}, p, null).opex, 1200.5);
  assert.equal(Y.covPeriodFigures('weeks', '2026-11-15', { '2026-11-15': { sum: { revenue: 5 } } }, p, null).src, 'xero');
});
