# End-to-end check of the built page with a MADE-UP Xero (mock claude.use('mcp')) and a made-up timesheet file.
# Run: python3 tests/e2e_v1.py   (needs playwright + Chrome). Screenshots go to .cache/ (git-ignored).
import json, math, os, sys, random
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = 'file://' + os.path.join(ROOT, 'COV_Overall_Business_Dashboard_v3.html')
OUT = os.path.join(ROOT, '.cache'); os.makedirs(OUT, exist_ok=True)

MOCK = r"""
(() => {
  const seed = (s) => { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) % 100003; return x / 100003; };
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000 + 1;
  const side = (start, end) => {
    const n = days(start, end), r = seed(start), season = 1 + 0.35 * Math.sin((+start.slice(5, 7)) / 12 * 6.28);
    const cov = Math.round(1500 * n * season * (0.8 + 0.4 * r)), coi = Math.round(220 * n * (0.5 + r));
    return { cov, coi, dp: 18000 * n, stock: Math.round((cov + coi) * (0.38 + 0.1 * r)), freight: Math.round(40 * n), wages: 9000 * n };
  };
  const acc = (name, a, b) => ({ account_name: name, current_balance: String(a), comparison_balance: String(b == null ? 0 : b) });
  window.__calls = 0;
  window.claude = { use: async (n) => n === 'mcp' ? { callTool: async (server, tool, input) => {
    window.__calls++;
    if (tool === 'get_connected_organisations') return { payload: { organisations: [{ organisation_id: '00000000-0000-0000-0000-000000000001', name: 'DEMO ORG' }] } };
    const c = side(input.start_date, input.end_date), p = input.comparison_start_date ? side(input.comparison_start_date, input.comparison_end_date) : {};
    return { payload: {
      income_accounts: { all_accounts: [acc('Income', c.dp, p.dp), acc('Income - Coastal Vintage', c.cov, p.cov), acc('Income - Coast Imports', c.coi, p.coi)] },
      cost_of_sales_accounts: { all_accounts: [acc('COGS Payroll Expenses - Wages', c.wages, p.wages), acc('Stock Purchases - Coastal Vintage', c.stock, p.stock), acc('Freight - Coastal Vintage', c.freight, p.freight)] },
      other_income_accounts: { all_accounts: [] },
      expense_accounts: { all_accounts: [acc('Rent Expense', 5000, 5000)] }, current_pnl: {} } };
  } } : n === 'permissions' ? { state: async () => 'prompt' } : null };
})();
"""

def timesheet_csv():
    import datetime as dt
    rows = ['Employee Name,Date,Earnings Rate,Hours,Pay Calendar']
    d = dt.date(2025, 7, 1)
    people = [('Alex Demo', 'CoV Weekly'), ('Sam Sample', 'CoV Weekly'), ('Pat Example', 'Monthly Sally'), ('Drew Drafter', 'DP Fortnightly')]
    random.seed(4)
    while d <= dt.date(2026, 11, 28):
        if d.weekday() < 6:
            for n, cal in people:
                if random.random() < 0.8:
                    kind = 'Annual Leave' if random.random() < 0.05 else 'Ordinary Hours'
                    rows.append(f'{n},{d.strftime("%d/%m/%Y")},{kind},{random.choice([4,6,7.6,8])},{cal}')
        d += dt.timedelta(days=1)
    p = os.path.join(OUT, 'demo_timesheets.csv'); open(p, 'w').write('\n'.join(rows)); return p

def class_csv():
    import datetime as dt
    rows = ['PeriodType,PeriodKey,PeriodStart,PeriodEnd,Class,Section,AccountCode,AccountName,Amount,ExportedAt,ScriptVersion']
    at = '2026-11-29T07:00:00'
    we = dt.date(2026, 7, 5)
    while we <= dt.date(2026, 11, 22):
        st = we - dt.timedelta(days=6)
        for cls, inc in (('Coastal Vintage', 11000), ('Coast Imports', 1500)):
            rows.append(f'Week,{we},{st},{we},{cls},Income,4-0100,Income - {cls},{inc},{at},6')
            rows.append(f'Week,{we},{st},{we},{cls},Cost of Sales,5-0200,Stock Purchases,{inc*0.4:.2f},{at},6')
            rows.append(f'Week,{we},{st},{we},{cls},Operating Expenses,6-6000,Payroll Expenses - Wages,{inc*0.3:.2f},{at},6')
        rows.append(f'Week,{we},{st},{we},Design Process,Income,4-0000,Income,999999,{at},6')
        we += dt.timedelta(days=7)
    p = os.path.join(OUT, 'COV_PnL_v1.csv'); open(p, 'w').write('\n'.join(rows)); return p

def pnl_csv():
    rows = ['Profit and Loss', 'Demo Org', 'For the 4 months ended 31 October 2026', 'Class is Coastal Vintage, Coast Imports', '',
            'Account,Jul 2026,Aug 2026,Sep 2026,Oct 2026', 'Trading Income', 'Income - Coastal Vintage,40000,42000,45000,50000', 'Income - Coast Imports,5000,6000,6500,7000',
            'Total Trading Income,45000,48000,51500,57000', 'Cost of Sales', 'Stock Purchases - Coastal Vintage,18000,19000,20000,22000', 'Total Cost of Sales,18000,19000,20000,22000',
            'Gross Profit,27000,29000,31500,35000', 'Operating Expenses', 'Payroll Expenses - Wages,12000,12000,12500,13000', 'Rent Expense,4000,4000,4000,4000',
            'Total Operating Expenses,16000,16000,16500,17000', 'Net Profit,11000,13000,15000,18000']
    p = os.path.join(OUT, 'demo_pnl.csv'); open(p, 'w').write('\n'.join(rows)); return p

fails = []
def check(cond, what):
    print(('PASS ' if cond else 'FAIL ') + what)
    if not cond: fails.append(what)

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1440, 'height': 1000})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(MOCK)
    pg.goto(PAGE)
    pg.wait_for_selector('#xfetch:not([style*="none"])', timeout=15000)
    check(pg.is_visible('header.top img'), 'logo shows')
    pg.evaluate("document.querySelector('[data-tab=inputs]').click()")
    pg.click('[data-xfetch]')
    pg.wait_for_function("!document.querySelector('#busy').classList.contains('show') && window.__calls > 10", timeout=120000)
    calls = pg.evaluate('window.__calls')
    check(30 < calls < 60, f'first fetch made {calls} calls')
    st = pg.evaluate("JSON.parse(localStorage.getItem('covObd_v1'))")
    check(len(st['xero']['weeks']) > 60 and len(st['xero']['months']) >= 16, f"weeks {len(st['xero']['weeks'])}, months {len(st['xero']['months'])}")
    check(all(l['name'] != 'Income' for w in st['xero']['weeks'].values() for l in w['lines']), 'Design Process income never stored')
    # second fetch: only recent periods
    before = calls
    pg.click('[data-xfetch]')
    pg.wait_for_function(f"!document.querySelector('#busy').classList.contains('show') && window.__calls > {before}", timeout=60000)
    check(pg.evaluate('window.__calls') - before < 8, f"refetch made {pg.evaluate('window.__calls') - before} calls")
    with pg.expect_file_chooser() as fc: pg.click('[data-pick="ts"]')
    fc.value.set_files(timesheet_csv()); pg.wait_for_timeout(1500)
    check('lines' in pg.inner_text('.itile:nth-child(4) .st').lower(), 'timesheets loaded')
    check(not pg.is_checked('[data-staff="Drew Drafter"]'), 'DP calendar person unticked')
    with pg.expect_file_chooser() as fc: pg.click('[data-pick="pnl"]')
    fc.value.set_files(pnl_csv()); pg.wait_for_timeout(1500)
    check('4 months' in pg.inner_text('.itile:nth-child(3) .st').lower(), 'class P&L upload read')
    with pg.expect_file_chooser() as fc: pg.click('[data-pick="cp"]')
    fc.value.set_files(class_csv()); pg.wait_for_timeout(1500)
    check('weeks' in pg.inner_text('.itile:nth-child(2) .st').lower(), 'class P&L script file read')
    pg.fill('[data-t="gpPct"]', '55'); pg.press('[data-t="gpPct"]', 'Tab')
    pg.screenshot(path=os.path.join(OUT, 'inputs.png'), full_page=True)
    pg.click('[data-tab=weekly]'); pg.wait_for_timeout(800)
    txt = pg.inner_text('#app')
    check('Week ending' in txt and 'Revenue / hour worked' in txt, 'weekly tiles render')
    check(pg.locator('#ch-rev .chart-box svg rect').count() > 20, 'weekly revenue chart has bars')
    pg.click('#wl'); pg.wait_for_timeout(400)
    txt = pg.inner_text('#app')
    check('OPERATING RESULT' in txt.upper() and '$3,750' in txt, 'weekly operating result from class file (net $3,750)')
    check('999' not in txt.replace('$9,99', ''), 'Design Process class rows ignored')
    check(pg.locator('#ch-rev .lg svg line[stroke-dasharray]').count() >= 1, 'dashed line drawn dashed in legend')
    check(pg.locator('#ch-rev .lg svg line:not([stroke-dasharray])').count() >= 1, 'solid line drawn solid in legend')
    pg.screenshot(path=os.path.join(OUT, 'weekly.png'), full_page=True)
    pg.click('#wp'); pg.wait_for_timeout(300); check('Week ending' in pg.inner_text('#app'), 'previous week')
    pg.click('[data-tab=monthly]'); pg.wait_for_timeout(800)
    txt = pg.inner_text('#app')
    check('Monthly Dashboard' in txt and 'month by month' in txt, 'monthly renders')
    pg.select_option('#msel', '2026-10'); pg.wait_for_timeout(500)
    txt = pg.inner_text('#app')
    check('$18,000' in txt, 'Oct net profit from upload shown')
    pg.screenshot(path=os.path.join(OUT, 'monthly.png'), full_page=True)
    pg.click('[data-note-add]'); pg.fill('#nt', 'Demo note'); pg.click('#ns'); pg.wait_for_timeout(300)
    check('Demo note' in pg.inner_text('#app'), 'note added')
    pg.set_viewport_size({'width': 420, 'height': 900}); pg.wait_for_timeout(500)
    sw = pg.evaluate('document.documentElement.scrollWidth')
    check(sw <= 440, f'narrow width ok ({sw})')
    pg.screenshot(path=os.path.join(OUT, 'monthly_narrow.png'), full_page=False)
    check(not errs, 'no page errors ' + '; '.join(errs))
    b.close()
print('FAILED: ' + str(len(fails)) if fails else 'ALL PASSED')
sys.exit(1 if fails else 0)
