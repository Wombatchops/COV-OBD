/* === COV CORE v1 ===
   Pure functions (no DOM, no state) for the Coastal Vintage + Coast Imports Overall Business Dashboard.
   Pasted into COV_Overall_Business_Dashboard_vN.html by scripts/build_v1.mjs; tested by tests/core.test.mjs.

   Classes: the Xero organisation "DESIGN PROCESS" holds three tracking-category Class options: Design Process,
   Coastal Vintage, Coast Imports. This dashboard counts Coastal Vintage + Coast Imports only (COV here = both).
   Xero's claude.ai connector gives the P&L by account with no class filter, so from Xero live:
     · revenue = the "Income - Coastal Vintage" / "Income - Coast Imports" accounts (exact while sales are coded there)
     · cost of sales = the shop-stock accounts (5-0xxx: Cost of Goods Sold, Opening Stock, Stock Purchases, Freight,
       Packaging, Workshop Exp, Less Closing Stock …) — the same list the DP dashboard leaves out (XP_NOT_DP)
     · operating expenses: only accounts named for the shop (Rent Shop, Shop Fit …). Shared accounts (wages, rent,
       software …) hold both businesses and can't be split by account, so opex / net profit come from an uploaded
       Xero P&L filtered by Class = Coastal Vintage, Coast Imports.
   ===================================================================================================================== */
const COV_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const COV_INCOME_RE = /coastal\s*vintage|coast\s*imports?|\bcov\b|\bcoi\b/i;
const COV_COI_RE = /coast\s*imports?|\bcoi\b/i;
const COV_COS_RE = /coastal\s*vintage|coast\s*imports?|\bcov\b|\bcoi\b|^stock purchases|^opening stock|closing stock|^cost of goods sold$|^packaging$|^workshop exp|give away stock|^stock loss|^shop fit|^rent shop/i;
const COV_OPEX_RE = /coastal\s*vintage|coast\s*imports?|\bcov\b|\bcoi\b|give away stock|^stock loss|^shop fit|^rent shop/i;
const COV_LEAVE_RE = /leave|holiday|sick|carer|annual|personal|lwop|bereave|parental|jury|compassion/i;
const COV_DP_CAL_RE = /^\s*dp\b|design\s*process/i;
const COV_COV_CAL_RE = /\bcov\b|\bcoi\b|coastal\s*vintage|coast\s*imports?|monthly\s*sally/i;

const covR2 = (v) => Math.round((+v || 0) * 100) / 100;
const covPad = (n) => String(n).padStart(2, '0');
const covIso = (d) => `${d.getFullYear()}-${covPad(d.getMonth() + 1)}-${covPad(d.getDate())}`;
const covParseIso = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const covAddDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
// the Sunday that ends the Monday–Sunday week of d
const covWeekEnd = (d) => covAddDays(d, (7 - d.getDay()) % 7);
const covMonthKey = (y, m) => `${y}-${covPad(m + 1)}`;
const covYmOf = (iso) => String(iso).slice(0, 7);
// financial year (1 July) a date / month key falls in → the FY's start year
const covFyOf = (iso) => { const y = +String(iso).slice(0, 4), m = +String(iso).slice(5, 7); return m >= 7 ? y : y - 1; };
const covFyName = (fy) => `FY${String(fy + 1).slice(2)}`;   // FY26/27 → "FY27"
const covFyLong = (fy) => `FY${String(fy).slice(2)}/${String(fy + 1).slice(2)}`;
const covMonthLabel = (ym) => `${COV_MON[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const covMonthEnd = (ym) => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return covIso(new Date(y, m, 0)); };
const covFyMonths = (fy) => { const out = []; for (let k = 0; k < 12; k++){ const m = (6 + k) % 12, y = fy + (k >= 6 ? 1 : 0); out.push(covMonthKey(y, m)); } return out; };

/* ---------- Xero fetch plan ---------- */
// weeks (Mon–Sun, keyed by the Sunday) from the first week ending in last FY up to the week containing today (the
// current week is marked partial and runs Monday → today); months: last FY's 12 + this FY's to the current month
// (partial). Newest first; pairs of adjacent periods share one call (the earlier one rides as the comparison).
function covFetchPlan(today, opts){
  opts = opts || {};
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate()), tIso = covIso(t);
  const fy = covFyOf(tIso), fromFy = fy - 1 - (opts.olderFys || 0);
  const weeks = [];
  let we = covWeekEnd(new Date(fromFy, 6, 1));
  const lastWe = covWeekEnd(t);
  while (we <= lastWe){
    const start = covAddDays(we, -6), partial = we >= t;   // today's week isn't over until Monday
    weeks.push({ kind: 'week', key: covIso(we), start: covIso(start), end: partial ? tIso : covIso(we), partial });
    we = covAddDays(we, 7);
  }
  const months = [];
  for (let f = fromFy; f <= fy; f++) covFyMonths(f).forEach((ym) => {
    if (ym > covYmOf(tIso)) return;
    const partial = ym === covYmOf(tIso), end = partial ? tIso : covMonthEnd(ym);
    months.push({ kind: 'month', key: ym, start: ym + '-01', end, partial });
  });
  return { weeks, months };
}
// which periods need (re)reading: missing, partial, ended in the last `recentDays`, or read before the period ended
function covNeedsFetch(period, cached, now, recentDays){
  if (!cached || opts0(cached)) return true;
  if (period.partial || cached.partial) return true;
  const endT = covParseIso(period.end).getTime() + 86400000;
  if (now - endT < (recentDays == null ? 21 : recentDays) * 86400000) return true;
  return (cached.fetchedAt || 0) < endT;
}
function opts0(c){ return !c || typeof c !== 'object' || !c.sum; }
function covPairCalls(periods){
  const P = periods.slice().sort((a, b) => (a.start < b.start ? 1 : -1)), calls = [];
  for (let i = 0; i < P.length; i++){
    const cur = P[i], nxt = P[i + 1];
    // pair only when the next-older period ends the day before this one starts (adjacent, no overlap)
    if (nxt && covIso(covAddDays(covParseIso(cur.start), -1)) === nxt.end){ calls.push({ cur, cmp: nxt }); i++; }
    else calls.push({ cur, cmp: null });
  }
  return calls;
}

/* ---------- the connector's P&L → COV lines ---------- */
// one side of a get_profit_and_loss payload → the COV accounts only ({ name, amount, sec, brand })
function covPnlSide(p, side){
  const f = side === 'comparison' ? 'comparison_balance' : 'current_balance';
  const list = (k) => ((((p || {})[k]) || {}).all_accounts || []).map((a) => ({ name: String((a && a.account_name) || '').trim(), amount: covR2(parseFloat(a && a[f]) || 0) })).filter((a) => a.name && a.amount);
  const lines = [];
  list('income_accounts').forEach((a) => { if (COV_INCOME_RE.test(a.name)) lines.push({ sec: 'income', name: a.name, amount: a.amount, brand: COV_COI_RE.test(a.name) ? 'coi' : 'cov' }); });
  list('cost_of_sales_accounts').forEach((a) => { if (COV_COS_RE.test(a.name)) lines.push({ sec: 'cos', name: a.name, amount: a.amount }); });
  list('other_income_accounts').forEach((a) => { if (COV_INCOME_RE.test(a.name)) lines.push({ sec: 'otherIncome', name: a.name, amount: a.amount }); });
  list('expense_accounts').forEach((a) => { if (COV_OPEX_RE.test(a.name)) lines.push({ sec: 'opex', name: a.name, amount: a.amount }); });
  return lines;
}
// totals for a list of COV lines. exact = the lines are a class-filtered P&L (opex / net known)
function covSum(lines, exact){
  const s = (f) => covR2(lines.filter(f).reduce((a, x) => a + x.amount, 0));
  const cov = s((x) => x.sec === 'income' && x.brand !== 'coi'), coi = s((x) => x.sec === 'income' && x.brand === 'coi');
  const revenue = covR2(cov + coi), cos = s((x) => x.sec === 'cos'), otherIncome = s((x) => x.sec === 'otherIncome'), opex = s((x) => x.sec === 'opex');
  const wages = s((x) => (x.sec === 'opex' || x.sec === 'cos') && /wages|super|salar/i.test(x.name));
  const gp = covR2(revenue - cos);
  return { revenue, cov, coi, cos, gp, gpPct: revenue ? gp / revenue : null, otherIncome,
    opex: exact ? opex : null, opexOwn: opex, wages: exact ? wages : null,
    net: exact ? covR2(gp + otherIncome - opex) : null, exact: !!exact };
}

/* ---------- uploaded Xero "Profit and Loss" (class-filtered, monthly columns) ---------- */
function covMonthFromLabel(label){
  const t = String(label == null ? '' : label).trim();
  let m = t.match(/^([A-Za-z]{3})[A-Za-z]*\.?[\s-]+(\d{2,4})$/);
  if (m){ const i = COV_MON.findIndex((x) => x.toLowerCase() === m[1].toLowerCase()); let y = +m[2]; if (y < 100) y += 2000; return i < 0 ? null : covMonthKey(y, i); }
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/);   // "31 Oct 2026" (a month-end date heading)
  if (m){ const i = COV_MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()); return i < 0 ? null : covMonthKey(+m[3], i); }
  return null;
}
// rows as arrays → { classLine, months: { 'YYYY-MM': lines[] }, problems: [] }
function covParsePnlRows(rows){
  const cell = (c) => String(c == null ? '' : c).trim();
  const out = { classLine: null, months: {}, problems: [] };
  const hi = (rows || []).findIndex((r) => r && /^account$/i.test(cell(r[0])));
  if (hi < 0){ out.problems.push('No "Account" heading row — is this Xero’s Profit and Loss export?'); return out; }
  const head = rows.slice(0, hi).map((r) => cell((r || [])[0]));
  out.classLine = head.find((t) => /class/i.test(t)) || null;
  const cols = [];
  rows[hi].forEach((c, k) => {
    if (k === 0) return;
    let key = null;
    if (c instanceof Date) key = covMonthKey(c.getFullYear(), c.getMonth());
    else if (typeof c === 'number' && c > 30000 && c < 80000){ const d = new Date(Math.round((c - 25569) * 86400000)); key = covMonthKey(d.getUTCFullYear(), d.getUTCMonth()); }
    else key = covMonthFromLabel(cell(c));
    if (key) cols.push({ c: k, key });
  });
  if (!cols.length){ out.problems.push('No month columns (Jan 2026 …) after "Account".'); return out; }
  cols.forEach((x) => { out.months[x.key] = []; });
  let sec = '';
  for (let i = hi + 1; i < rows.length; i++){
    const r = rows[i] || [], name = cell(r[0]);
    if (!name) continue;
    if (cols.every((x) => r[x.c] == null || cell(r[x.c]) === '')){ sec = name; continue; }
    if (/^total |^gross profit$|^net profit$|^net income$/i.test(name)) continue;
    const key = /trading income|^income$|^revenue$|^sales$/i.test(sec) ? 'income' : /cost of sales|cost of goods|direct cost/i.test(sec) ? 'cos' : /other income/i.test(sec) ? 'otherIncome' : /expense|overhead/i.test(sec) ? 'opex' : null;
    if (!key) continue;
    cols.forEach((x) => {
      const raw = r[x.c], t = cell(raw), neg = /^\(.*\)$|^-/.test(t);
      const v = typeof raw === 'number' ? raw : (parseFloat(t.replace(/[^0-9.]/g, '')) || 0) * (neg ? -1 : 1);
      if (v) out.months[x.key].push({ sec: key, name, amount: covR2(v), brand: key === 'income' ? (COV_COI_RE.test(name) ? 'coi' : 'cov') : undefined });
    });
  }
  if (out.classLine && /design\s*process/i.test(out.classLine) && !/coast/i.test(out.classLine)) out.problems.push('This P&L is filtered to Design Process — export it with Class = Coastal Vintage, Coast Imports.');
  else if (!out.classLine) out.problems.push('No class line in the heading: the report may be the whole organisation. Filter it by Class = Coastal Vintage, Coast Imports before exporting.');
  return out;
}
// month figures: an upload's month wins when the month had ended when the file was read (exact by class); else Xero
function covMonthFigures(ym, xeroMonths, upload){
  const up = upload && upload.months && upload.months[ym], x = xeroMonths && xeroMonths[ym];
  const upOk = up && up.length && upload.storedAt && covParseIso(covMonthEnd(ym)).getTime() + 86400000 <= upload.storedAt && !upload.rejected;
  if (upOk) return Object.assign(covSum(up, true), { src: 'upload', xero: x ? x.sum : null });
  if (x) return Object.assign({}, x.sum, { src: 'xero', partial: !!x.partial });
  return null;
}

/* ---------- timesheets (Xero Payroll) ---------- */
function covCsvRows(text){
  const rows = [], s = String(text || '').replace(/^﻿/, '');
  let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++){
    const c = s[i];
    if (q){ if (c === '"'){ if (s[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ','){ row.push(f); f = ''; } else if (c === '\n' || c === '\r'){ if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f !== '' || row.length){ row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}
function covDateOf(v){
  if (v instanceof Date) return covIso(v);
  const t = String(v == null ? '' : v).trim();
  let m = t.match(/\/Date\((-?\d+)/); if (m){ const d = new Date(+m[1]); return covIso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m){ let y = +m[3]; if (y < 100) y += 2000; return `${y}-${covPad(+m[2])}-${covPad(+m[1])}`; }   // dd/mm/yyyy (Australian)
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})/); if (m){ const i = COV_MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()); if (i >= 0) return `${m[3]}-${covPad(i + 1)}-${covPad(+m[1])}`; }
  if (typeof v === 'number' && v > 30000 && v < 80000){ const d = new Date(Math.round((v - 25569) * 86400000)); return `${d.getUTCFullYear()}-${covPad(d.getUTCMonth() + 1)}-${covPad(d.getUTCDate())}`; }
  return null;
}
// a timesheet table (rows as arrays; header row found by name) → { entries: [{ name, date, hours, type, cal }], problems, layout }
//   daily layout: Employee + Date + Hours (+ EarningsRate / Type / LeaveType, PayCalendar)
//   period layout: Employee + StartDate/PeriodStart + EndDate/PeriodEnd + Hours → spread evenly over the period's days
function covParseTimesheets(rows){
  const out = { entries: [], problems: [], layout: null };
  const norm = (h) => String(h == null ? '' : h).toLowerCase().replace(/[^a-z]/g, '');
  const hi = (rows || []).slice(0, 15).findIndex((r) => {
    const h = (r || []).map(norm);
    return h.some((x) => /employee|^name$|staff|employeename|fullname/.test(x)) && h.some((x) => /hours|units|quantity|numberofunits/.test(x));
  });
  if (hi < 0){ out.problems.push('No heading row with an employee column and an hours column.'); return out; }
  const H = rows[hi].map(norm), find = (re, not) => H.findIndex((x) => re.test(x) && !(not && not.test(x)));
  const cFirst = find(/^firstname$/), cLast = find(/^(last|sur)name$/);
  const cName = find(/^(employeename|employee|name|staff|fullname|staffname)$/) >= 0 ? find(/^(employeename|employee|name|staff|fullname|staffname)$/) : find(/employee|name/, /id$|rate|calendar|leave|type/);
  const cHours = find(/^(hours|totalhours|numberofunits|units|quantity|hoursworked)$/) >= 0 ? find(/^(hours|totalhours|numberofunits|units|quantity|hoursworked)$/) : find(/hours|units/, /rate|per/);
  const cDate = find(/^(date|day|workdate|timesheetdate|entrydate)$/);
  const cStart = find(/^(startdate|periodstart|periodstartdate|from|weekstart|weekstarting)$/);
  const cEnd = find(/^(enddate|periodend|periodenddate|to|weekending|weekend|paymentdate)$/);
  const cType = find(/earningsrate|earningsratename|leavetype|^type$|^category$|^item$|earnings$/);
  const cCal = find(/paycalendar|calendar|employeegroup|group|business|class/);
  const cStatus = find(/^status$/);
  if (cDate < 0 && cStart < 0 && cEnd < 0){ out.problems.push('No date column (Date, or Start / End date of the period).'); return out; }
  out.layout = cDate >= 0 ? 'daily' : 'period';
  for (let i = hi + 1; i < rows.length; i++){
    const r = rows[i] || [];
    let name = cName >= 0 ? String(r[cName] == null ? '' : r[cName]).trim() : '';
    if (cFirst >= 0 && cLast >= 0) name = `${String(r[cFirst] || '').trim()} ${String(r[cLast] || '').trim()}`.trim() || name;
    const hours = parseFloat(String(r[cHours] == null ? '' : r[cHours]).replace(/[^0-9.\-]/g, ''));
    if (!name || !isFinite(hours) || !hours || /^total/i.test(name)) continue;
    if (cStatus >= 0 && /draft|rejected|deleted/i.test(String(r[cStatus] || ''))) continue;
    const type = cType >= 0 ? String(r[cType] == null ? '' : r[cType]).trim() : '';
    const cal = cCal >= 0 ? String(r[cCal] == null ? '' : r[cCal]).trim() : '';
    if (cDate >= 0){
      const date = covDateOf(r[cDate]);
      if (date) out.entries.push({ name, date, hours: covR2(hours), type, cal });
    } else {
      const s = covDateOf(cStart >= 0 ? r[cStart] : null), e = covDateOf(cEnd >= 0 ? r[cEnd] : null);
      const from = covParseIso(s || e), to = covParseIso(e || s);
      if (!from || !to || to < from) continue;
      const days = Math.round((to - from) / 86400000) + 1;
      for (let d = 0; d < days; d++) out.entries.push({ name, date: covIso(covAddDays(from, d)), hours: hours / days, type, cal, spread: days > 1 });
    }
  }
  if (!out.entries.length) out.problems.push('No rows with a name, a date and hours.');
  return out;
}
// which business a person's time counts for: a choice made on Inputs › their pay calendar › counted (their time is in Xero)
function covStaffIncluded(name, cal, choices){
  if (choices && Object.prototype.hasOwnProperty.call(choices, name)) return !!choices[name];
  if (cal && COV_DP_CAL_RE.test(cal) && !COV_COV_CAL_RE.test(cal)) return false;
  return true;
}
const covIsLeave = (type) => COV_LEAVE_RE.test(String(type || ''));
// hours by week (Sunday key) and by calendar month: { t: total, w: worked, l: leave, people: { name: { w, l } }, leave: { kind: { name: h } } }
function covHoursIndex(entries, choices){
  const weeks = {}, months = {}, staff = {};
  const bump = (bag, k, e, leave) => {
    const b = bag[k] || (bag[k] = { t: 0, w: 0, l: 0, people: {}, leave: {} });
    b.t += e.hours; if (leave) b.l += e.hours; else b.w += e.hours;
    const p = b.people[e.name] || (b.people[e.name] = { w: 0, l: 0 }); if (leave) p.l += e.hours; else p.w += e.hours;
    if (leave){ const kind = covLeaveKind(e.type), L = b.leave[kind] || (b.leave[kind] = {}); L[e.name] = (L[e.name] || 0) + e.hours; }
  };
  (entries || []).forEach((e) => {
    const s = staff[e.name] || (staff[e.name] = { name: e.name, cal: e.cal || '', hours: 0, first: e.date, last: e.date });
    s.hours += e.hours; if (e.date < s.first) s.first = e.date; if (e.date > s.last) s.last = e.date; if (!s.cal && e.cal) s.cal = e.cal;
  });
  Object.values(staff).forEach((s) => { s.included = covStaffIncluded(s.name, s.cal, choices); });
  (entries || []).forEach((e) => {
    if (!staff[e.name].included) return;
    const leave = covIsLeave(e.type), d = covParseIso(e.date);
    bump(weeks, covIso(covWeekEnd(d)), e, leave); bump(months, covYmOf(e.date), e, leave);
  });
  return { weeks, months, staff: Object.values(staff).sort((a, b) => a.name.localeCompare(b.name)) };
}
function covLeaveKind(type){
  const t = String(type || '').toLowerCase();
  if (/annual|holiday(?!.*public)/.test(t) && !/public/.test(t)) return 'Annual Leave';
  if (/public/.test(t)) return 'Public Holiday';
  if (/sick|personal|carer/.test(t)) return 'Personal Leave';
  if (/lwop|without pay|unpaid/.test(t)) return 'Leave Without Pay';
  if (/long service/.test(t)) return 'Long Service Leave';
  if (/bereave|compassion/.test(t)) return 'Compassionate Leave';
  if (/parental|maternity|paternity/.test(t)) return 'Parental Leave';
  return 'Other Leave';
}

/* ---------- aggregates ---------- */
// a list of week (or month) figure objects → summed figures (null-aware for opex / net)
function covAdd(list){
  const L = (list || []).filter(Boolean);
  if (!L.length) return null;
  const s = (k) => covR2(L.reduce((a, x) => a + (+x[k] || 0), 0));
  const allExact = L.every((x) => x.exact);
  const o = { revenue: s('revenue'), cov: s('cov'), coi: s('coi'), cos: s('cos'), gp: s('gp'), otherIncome: s('otherIncome'), opexOwn: s('opexOwn'), n: L.length, exact: allExact };
  o.gpPct = o.revenue ? o.gp / o.revenue : null;
  o.opex = allExact ? s('opex') : null; o.net = allExact ? s('net') : null; o.wages = allExact ? s('wages') : null;
  o.partial = L.some((x) => x.partial);
  return o;
}
// the FY forecast: FY to date + the weeks left × the average of the last 13 finished weeks (an estimate, shown as such)
function covForecastFy(weekFigs, weekKeys, selKey){
  const fy = covFyOf(selKey), upTo = weekKeys.filter((k) => k <= selKey);
  const inFy = upTo.filter((k) => covFyOf(k) === fy);
  const ytd = inFy.reduce((a, k) => a + ((weekFigs[k] || {}).revenue || 0), 0);
  const last13 = upTo.slice(-13).map((k) => (weekFigs[k] || {}).revenue || 0);
  const avg = last13.length ? last13.reduce((a, b) => a + b, 0) / last13.length : 0;
  const fyEnd = covParseIso(`${fy + 1}-06-30`), sel = covParseIso(selKey);
  const weeksLeft = Math.max(0, Math.round((fyEnd - sel) / 86400000 / 7));
  return { ytd: covR2(ytd), avg13: covR2(avg), weeksLeft, forecast: covR2(ytd + avg * weeksLeft), arr: covR2(avg * 52), n13: last13.length };
}
/* === END COV CORE v1 === */

/* === COV CLASS PNL v1 ===
   The daily export script's COV_PnL_v1.csv (Xero API Reports/ProfitAndLoss filtered by the Class tracking option, one
   report per class per week and per month — see docs/COV_PNL_EXPORT_SPEC_v1.md). Exact by class: operating expenses and
   net profit included. Columns found by name:
     PeriodType (Week | Month), PeriodKey (week: the Sunday, YYYY-MM-DD; month: YYYY-MM), PeriodStart, PeriodEnd,
     Class (Coastal Vintage | Coast Imports), Section (Income | Cost of Sales | Other Income | Operating Expenses),
     AccountName, Amount, ExportedAt
   Rows of any other class are ignored. → { weeks: { key: lines[] }, months: { key: lines[] }, meta: { key: { start, end } },
   exportedAt, classes, problems } */
function covParseClassPnl(rows){
  const out = { weeks: {}, months: {}, meta: {}, exportedAt: null, classes: [], problems: [] };
  const norm = (h) => String(h == null ? '' : h).toLowerCase().replace(/[^a-z]/g, '');
  const H = ((rows || [])[0] || []).map(norm), c = (n) => H.indexOf(n);
  const ix = { type: c('periodtype'), key: c('periodkey'), start: c('periodstart'), end: c('periodend'), cls: c('class'), sec: c('section'), name: c('accountname'), amt: c('amount'), at: c('exportedat') };
  const miss = ['type', 'key', 'cls', 'sec', 'name', 'amt'].filter((k) => ix[k] < 0);
  if (miss.length){ out.problems.push('Missing column(s): ' + miss.join(', ')); return out; }
  const classes = new Set();
  for (let i = 1; i < rows.length; i++){
    const r = rows[i] || [], cls = String(r[ix.cls] || '').trim();
    if (!/coastal\s*vintage|coast\s*imports?/i.test(cls)) continue;
    const type = /^w/i.test(String(r[ix.type] || '')) ? 'weeks' : 'months', key = String(r[ix.key] || '').trim();
    const secT = String(r[ix.sec] || ''), sec = /other income/i.test(secT) ? 'otherIncome' : /income|revenue|sales$/i.test(secT) && !/cost/i.test(secT) ? 'income' : /cost of (sales|goods)|direct/i.test(secT) ? 'cos' : /expense|overhead/i.test(secT) ? 'opex' : null;
    const amount = parseFloat(String(r[ix.amt] == null ? '' : r[ix.amt]).replace(/[^0-9.\-]/g, ''));
    if (!key || !sec || !isFinite(amount)) continue;
    classes.add(cls);
    const brand = /coast\s*imports?/i.test(cls) ? 'coi' : 'cov';
    (out[type][key] || (out[type][key] = [])).push({ sec, name: String(r[ix.name] || '').trim(), amount: covR2(amount), brand: sec === 'income' ? brand : undefined, cls: brand });
    if (!out.meta[type + key]) out.meta[type + key] = { start: ix.start >= 0 ? covDateOf(r[ix.start]) : null, end: ix.end >= 0 ? covDateOf(r[ix.end]) : null };
    if (ix.at >= 0 && r[ix.at] && (!out.exportedAt || String(r[ix.at]) > out.exportedAt)) out.exportedAt = String(r[ix.at]);
  }
  // a period both classes answered with nothing still counts once it's listed (an empty week = $0, not unknown)
  out.classes = [...classes];
  if (!Object.keys(out.weeks).length && !Object.keys(out.months).length) out.problems.push('No Coastal Vintage / Coast Imports rows.');
  return out;
}
// one period's figures: the script's class file (exact) › an uploaded class P&L (months, exact) › Xero by account
function covPeriodFigures(kind, key, xeroBag, classPnl, upload){
  const lines = classPnl && classPnl[kind] && classPnl[kind][key];
  const x = xeroBag && xeroBag[key];
  if (lines){
    const m = classPnl.meta[kind + key] || {}, endT = m.end ? covParseIso(m.end).getTime() + 86400000 : null;
    const partial = !!(x && x.partial) || (endT != null && classPnl.exportedAtT != null && classPnl.exportedAtT < endT);
    return Object.assign(covSum(lines, true), { src: 'script', partial, xero: x ? x.sum : null });
  }
  if (kind === 'months') return covMonthFigures(key, xeroBag, upload);
  return x && x.sum ? Object.assign({}, x.sum, { src: 'xero', partial: !!x.partial }) : null;
}
/* === END COV CLASS PNL v1 === */
