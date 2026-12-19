'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const core = require('../contamz-site/contamz-core.js');

const SITE_DIR = path.join(__dirname, '..', 'contamz-site');

test('computeVat and computeVatBreakdown calculate included 16% VAT and exempt 0%', () => {
  const breakdown16 = core.computeVatBreakdown(1000, 16);
  assert.equal(breakdown16.rate, 16);
  assert.ok(Math.abs(breakdown16.vat - 137.93103448275863) < 1e-9);
  assert.ok(Math.abs(breakdown16.net - 862.0689655172414) < 1e-9);

  const breakdown0 = core.computeVatBreakdown(1000, 0);
  assert.equal(breakdown0.rate, 0);
  assert.equal(breakdown0.vat, 0);
  assert.equal(breakdown0.net, 1000);

  assert.equal(core.computeVat(-50, 16), 0);
  assert.equal(core.computeVat('abc', 16), 0);
});

test('formatMoney avoids -0,00 MT and formats pt-MZ currency', () => {
  assert.match(core.formatMoney(-0.001), /^0[.,]00 MT$/);
  assert.match(core.formatMoney(1250.5), /1[\s.\u00a0]?250,50 MT/);
});

test('formatDate formats valid ISO dates and rejects invalid ones', () => {
  assert.equal(core.formatDate('2026-12-13'), '13/12/2026');
  assert.equal(core.formatDate('13/12/2026'), '—');
  assert.equal(core.formatDate(null), '—');
});

test('normalizeEntry validates required fields and normalizes defaults', () => {
  const now = new Date(2026, 11, 13, 10, 0, 0);
  assert.equal(core.normalizeEntry(null, now), null);
  assert.equal(core.normalizeEntry({ description: '   ', amount: 100 }, now), null);
  assert.equal(core.normalizeEntry({ description: 'Venda', amount: 0 }, now), null);

  const valid = core.normalizeEntry(
    {
      id: 'e1',
      kind: 'despesa',
      date: '2026-12-10',
      description: '  Compra de papel A4  ',
      amount: 580,
      vatRate: 16,
      payment: 'M-Pesa'
    },
    now
  );

  assert.equal(valid.id, 'e1');
  assert.equal(valid.kind, 'despesa');
  assert.equal(valid.date, '2026-12-10');
  assert.equal(valid.description, 'Compra de papel A4');
  assert.equal(valid.vatRate, 16);
  assert.ok(Math.abs(valid.vatAmount - 80) < 1e-9);
  assert.equal(valid.payment, 'M-Pesa');

  const fallbackDate = core.normalizeEntry(
    { description: 'Serviço', amount: 100, vatRate: 0, createdAt: '2026-11-05T12:00:00Z' },
    now
  );
  assert.equal(fallbackDate.date, '2026-11-05');
  assert.equal(fallbackDate.vatAmount, 0);
  assert.equal(fallbackDate.payment, 'Numerário');
});

test('getPeriodRange resolves today, 7d, month, and prev-month', () => {
  const ref = new Date(2026, 11, 13, 12, 0, 0); // 2026-12-13
  assert.deepEqual(core.getPeriodRange('today', ref), { from: '2026-12-13', to: '2026-12-13' });
  assert.deepEqual(core.getPeriodRange('7d', ref), { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(core.getPeriodRange('month', ref), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(core.getPeriodRange('prev-month', ref), { from: '2026-11-01', to: '2026-11-30' });
  assert.equal(core.getPeriodRange('all', ref), null);
});

test('filterAndSortEntries filters by period, kind, payment, query and sorts properly', () => {
  const ref = new Date(2026, 11, 13, 12, 0, 0);
  const sample = [
    core.normalizeEntry({ id: '1', kind: 'venda', date: '2026-12-13', description: 'Venda pão', amount: 200, vatRate: 0, payment: 'Numerário', createdAt: '2026-12-13T08:00:00Z' }),
    core.normalizeEntry({ id: '2', kind: 'despesa', date: '2026-12-08', description: 'Energia EDM', amount: 1500, vatRate: 16, payment: 'M-Pesa', createdAt: '2026-12-08T09:00:00Z' }),
    core.normalizeEntry({ id: '3', kind: 'venda', date: '2026-11-20', description: 'Venda arroz', amount: 800, vatRate: 16, payment: 'M-Pesa', createdAt: '2026-11-20T10:00:00Z' })
  ];

  const decMpesa = core.filterAndSortEntries(
    sample,
    { period: 'month', payment: 'M-Pesa' },
    ref
  );
  assert.deepEqual(decMpesa.map(x => x.id), ['2']);

  const searchRes = core.filterAndSortEntries(
    sample,
    { query: 'VENDA', sortBy: 'amount-desc' },
    ref
  );
  assert.deepEqual(searchRes.map(x => x.id), ['3', '1']);
});

test('summarizeEntries computes sales, expenses, balance, and VAT totals', () => {
  const sample = [
    core.normalizeEntry({ id: '1', kind: 'venda', date: '2026-12-13', description: 'Venda A', amount: 1160, vatRate: 16 }),
    core.normalizeEntry({ id: '2', kind: 'despesa', date: '2026-12-13', description: 'Despesa B', amount: 580, vatRate: 16 })
  ];

  const summary = core.summarizeEntries(sample);
  assert.equal(summary.sales, 1160);
  assert.equal(summary.expenses, 580);
  assert.equal(summary.balance, 580);
  assert.ok(Math.abs(summary.salesVat - 160) < 1e-9);
  assert.ok(Math.abs(summary.expensesVat - 80) < 1e-9);
  assert.equal(summary.count, 2);
});

test('entriesToCsv adds UTF-8 BOM, escapes quotes/commas, and blocks formula injection', () => {
  const sample = [
    core.normalizeEntry({
      id: '1',
      kind: 'venda',
      date: '2026-12-13',
      description: '=CMD("calc"), "teste"',
      amount: 116,
      vatRate: 16,
      payment: 'e-Mola'
    })
  ];

  const csv = core.entriesToCsv(sample);
  assert.ok(csv.startsWith('\uFEFFData,Descrição,'));
  assert.ok(csv.includes('"\'=CMD(""calc""), ""teste"""'));
  assert.ok(csv.includes(',116.00,16,16.00,100.00'));
});

test('backup export, parse, and merge deduplicate by id and reject invalid JSON', () => {
  const existing = [
    core.normalizeEntry({ id: 'a1', kind: 'venda', date: '2026-12-10', description: 'Existente', amount: 300, vatRate: 0 })
  ];
  const payload = core.createBackupPayload(
    [
      existing[0],
      core.normalizeEntry({ id: 'a2', kind: 'despesa', date: '2026-12-11', description: 'Nova', amount: 150, vatRate: 0 }),
      { id: 'bad', description: '', amount: -10 }
    ],
    new Date('2026-12-13T10:00:00Z')
  );

  const parsed = core.parseBackupPayload(JSON.stringify(payload));
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.skippedCount, 1);

  const merged = core.mergeEntries(existing, parsed.entries);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.duplicateCount, 1);
  assert.deepEqual(merged.entries.map(x => x.id), ['a2', 'a1']);

  assert.throws(() => core.parseBackupPayload('{invalid'), /JSON válido/);
  assert.throws(() => core.parseBackupPayload('{"foo":1}'), /inválida/);
});

test('PWA assets, HTML script order, and DOM element IDs are consistent', () => {
  const css = fs.readFileSync(path.join(SITE_DIR, 'styles.css'), 'utf8');
  assert.equal(css.includes('fonts.googleapis.com'), false);

  const swSource = fs.readFileSync(path.join(SITE_DIR, 'sw.js'), 'utf8');
  const shellMatch = swSource.match(/APP_SHELL\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(shellMatch, 'APP_SHELL array must exist in sw.js');
  const shellItems = [...shellMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

  shellItems.forEach(item => {
    if (item === './') return;
    const rel = item.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(SITE_DIR, rel)), `Missing APP_SHELL file: ${rel}`);
  });

  const indexHtml = fs.readFileSync(path.join(SITE_DIR, 'index.html'), 'utf8');
  const appHtml = fs.readFileSync(path.join(SITE_DIR, 'app.html'), 'utf8');
  assert.ok(indexHtml.indexOf('contamz-core.js') < indexHtml.indexOf('pwa.js'));
  assert.ok(appHtml.indexOf('contamz-core.js') < appHtml.indexOf('app.js'));

  const appJs = fs.readFileSync(path.join(SITE_DIR, 'app.js'), 'utf8');
  const appIds = [...appJs.matchAll(/document\.getElementById\('([^']+)'\)/g)].map(m => m[1]);
  appIds.forEach(id => {
    assert.ok(
      appHtml.includes(`id="${id}"`),
      `app.html is missing id="${id}" referenced in app.js`
    );
  });

  const pwaJs = fs.readFileSync(path.join(SITE_DIR, 'pwa.js'), 'utf8');
  const pwaIds = [...pwaJs.matchAll(/document\.getElementById\('([^']+)'\)/g)].map(m => m[1]);
  pwaIds.forEach(id => {
    assert.ok(
      indexHtml.includes(`id="${id}"`),
      `index.html is missing id="${id}" referenced in pwa.js`
    );
  });
});
