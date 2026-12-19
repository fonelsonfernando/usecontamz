'use strict';

(function initContaMZCore(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ContaMZ = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function createContaMZCore() {
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const ALLOWED_PAYMENTS = ['Numerário', 'M-Pesa', 'e-Mola', 'mKesh', 'Banco'];

  const moneyFormatter = new Intl.NumberFormat('pt-MZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  /**
   * Formats a numeric amount in Mozambican Meticais (MT).
   */
  function formatMoney(value) {
    const num = Number(value);
    const safe = Number.isFinite(num) && Math.abs(num) >= 0.005 ? num : 0;
    return `${moneyFormatter.format(safe)} MT`;
  }

  /**
   * Returns local date as YYYY-MM-DD.
   */
  function todayIsoDate(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Converts YYYY-MM-DD into DD/MM/YYYY for display.
   */
  function formatDate(isoDate) {
    if (typeof isoDate !== 'string' || !ISO_DATE_RE.test(isoDate)) {
      return '—';
    }
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
  }

  /**
   * Extracts included VAT from a gross amount (16% or 0% exempt).
   */
  function computeVat(amount, rate) {
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return 0;
    const safeRate = Number(rate) === 16 ? 16 : 0;
    return safeRate === 0 ? 0 : (num * safeRate) / (100 + safeRate);
  }

  /**
   * Computes gross amount, VAT portion, and net amount.
   */
  function computeVatBreakdown(amount, rate) {
    const num = Number(amount);
    const safeAmount = Number.isFinite(num) && num > 0 ? num : 0;
    const safeRate = Number(rate) === 16 ? 16 : 0;
    const vat = computeVat(safeAmount, safeRate);
    return {
      amount: safeAmount,
      rate: safeRate,
      vat,
      net: safeAmount - vat
    };
  }

  function generateEntryId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /**
   * Validates and normalizes a raw movement entry object.
   */
  function normalizeEntry(raw, now = new Date()) {
    if (!raw || typeof raw !== 'object') return null;

    const amount = Number(raw.amount);
    const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 80) : '';
    if (!description || !Number.isFinite(amount) || amount <= 0) return null;

    const kind = raw.kind === 'despesa' ? 'despesa' : 'venda';
    const rawRate = raw.vatRate !== undefined ? Number(raw.vatRate) : (Number(raw.vatAmount) > 0 ? 16 : 0);
    const safeRate = rawRate === 16 ? 16 : 0;
    const parsedVat = Number(raw.vatAmount);
    const vatAmount = Number.isFinite(parsedVat) && parsedVat >= 0
      ? (safeRate === 0 ? 0 : parsedVat)
      : computeVat(amount, safeRate);

    let date = todayIsoDate(now);
    if (typeof raw.date === 'string' && ISO_DATE_RE.test(raw.date)) {
      date = raw.date;
    } else if (typeof raw.createdAt === 'string' && ISO_DATE_RE.test(raw.createdAt.slice(0, 10))) {
      date = raw.createdAt.slice(0, 10);
    }

    const rawPayment = typeof raw.payment === 'string' ? raw.payment.trim().slice(0, 40) : '';
    const payment = ALLOWED_PAYMENTS.includes(rawPayment)
      ? rawPayment
      : (rawPayment || 'Numerário');

    return {
      id: String(raw.id || generateEntryId()),
      kind,
      date,
      description,
      amount,
      vatRate: safeRate,
      vatAmount,
      payment,
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now.toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : undefined
    };
  }

  /**
   * Resolves preset period filters to inclusive ISO date bounds.
   */
  function getPeriodRange(period, now = new Date()) {
    if (!period || period === 'all') return null;

    const today = todayIsoDate(now);
    const year = now.getFullYear();
    const monthIndex = now.getMonth();

    if (period === 'today') {
      return { from: today, to: today };
    }

    if (period === '7d') {
      const start = new Date(year, monthIndex, now.getDate() - 6);
      return { from: todayIsoDate(start), to: today };
    }

    if (period === 'month') {
      const start = new Date(year, monthIndex, 1);
      const end = new Date(year, monthIndex + 1, 0);
      return { from: todayIsoDate(start), to: todayIsoDate(end) };
    }

    if (period === 'prev-month') {
      const start = new Date(year, monthIndex - 1, 1);
      const end = new Date(year, monthIndex, 0);
      return { from: todayIsoDate(start), to: todayIsoDate(end) };
    }

    return null;
  }

  /**
   * Filters and sorts movement entries according to UI filter state.
   */
  function filterAndSortEntries(entries, filters = {}, now = new Date()) {
    const query = typeof filters.query === 'string' ? filters.query.trim().toLowerCase() : '';
    const kind = filters.kind || 'all';
    const payment = filters.payment || 'all';
    const period = filters.period || 'all';
    const sortBy = filters.sortBy || 'date-desc';
    const range = getPeriodRange(period, now);

    const filtered = entries.filter(item => {
      if (kind !== 'all' && item.kind !== kind) return false;
      if (payment !== 'all' && item.payment !== payment) return false;
      if (range && (item.date < range.from || item.date > range.to)) return false;
      if (query && !item.description.toLowerCase().includes(query)) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'date-asc') {
        return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
      }
      if (sortBy === 'amount-desc') {
        return b.amount - a.amount || b.date.localeCompare(a.date);
      }
      if (sortBy === 'amount-asc') {
        return a.amount - b.amount || b.date.localeCompare(a.date);
      }
      return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
    });

    return filtered;
  }

  /**
   * Summarizes sales, expenses, net balance, and estimated VAT totals.
   */
  function summarizeEntries(entries) {
    let sales = 0;
    let expenses = 0;
    let salesVat = 0;
    let expensesVat = 0;

    entries.forEach(item => {
      if (item.kind === 'venda') {
        sales += item.amount;
        salesVat += item.vatAmount;
      } else {
        expenses += item.amount;
        expensesVat += item.vatAmount;
      }
    });

    return {
      sales,
      expenses,
      balance: sales - expenses,
      salesVat,
      expensesVat,
      count: entries.length
    };
  }

  /**
   * Escapes a CSV cell using RFC 4180 quoting and neutralizes spreadsheet formula injection.
   */
  function escapeCsvCell(value, options = {}) {
    let str = value === null || value === undefined ? '' : String(value);
    if (!options.numeric && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Serializes movement entries into a UTF-8 BOM CSV string.
   */
  function entriesToCsv(entries) {
    const header = [
      'Data',
      'Descrição',
      'Tipo',
      'Meio de Pagamento',
      'Valor Total (MT)',
      'Taxa IVA (%)',
      'IVA Estimado (MT)',
      'Valor Sem IVA (MT)'
    ].map(col => escapeCsvCell(col)).join(',');

    const rows = entries.map(item => {
      const net = item.amount - item.vatAmount;
      return [
        escapeCsvCell(item.date),
        escapeCsvCell(item.description),
        escapeCsvCell(item.kind === 'venda' ? 'Venda' : 'Despesa'),
        escapeCsvCell(item.payment),
        escapeCsvCell(item.amount.toFixed(2), { numeric: true }),
        escapeCsvCell(String(item.vatRate), { numeric: true }),
        escapeCsvCell(item.vatAmount.toFixed(2), { numeric: true }),
        escapeCsvCell(net.toFixed(2), { numeric: true })
      ].join(',');
    });

    return `\uFEFF${[header, ...rows].join('\r\n')}`;
  }

  /**
   * Builds a versioned JSON backup object.
   */
  function createBackupPayload(entries, now = new Date()) {
    return {
      app: 'ContaMZ',
      version: 1,
      exportedAt: now.toISOString(),
      entries
    };
  }

  /**
   * Parses and validates an imported JSON backup string.
   */
  function parseBackupPayload(rawText, now = new Date()) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('O ficheiro selecionado não é um JSON válido.');
    }

    const list = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === 'object' && Array.isArray(parsed.entries) ? parsed.entries : null);

    if (!list) {
      throw new Error('Estrutura de cópia de segurança inválida.');
    }

    const normalized = [];
    let skippedCount = 0;

    list.forEach(item => {
      const clean = normalizeEntry(item, now);
      if (clean) {
        normalized.push(clean);
      } else {
        skippedCount += 1;
      }
    });

    return { entries: normalized, skippedCount };
  }

  /**
   * Merges incoming entries into existing ones without duplicating IDs.
   */
  function mergeEntries(existing, incoming) {
    const knownIds = new Set(existing.map(item => item.id));
    const added = [];
    let duplicateCount = 0;

    incoming.forEach(item => {
      if (knownIds.has(item.id)) {
        duplicateCount += 1;
        return;
      }
      knownIds.add(item.id);
      added.push(item);
    });

    return {
      entries: [...added, ...existing],
      addedCount: added.length,
      duplicateCount
    };
  }

  return {
    ALLOWED_PAYMENTS,
    formatMoney,
    todayIsoDate,
    formatDate,
    computeVat,
    computeVatBreakdown,
    normalizeEntry,
    getPeriodRange,
    filterAndSortEntries,
    summarizeEntries,
    escapeCsvCell,
    entriesToCsv,
    createBackupPayload,
    parseBackupPayload,
    mergeEntries
  };
});
