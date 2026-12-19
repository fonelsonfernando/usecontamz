'use strict';

const STORAGE_KEY = 'contamz_demo_entries_v1';
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const core = window.ContaMZ;

const form = document.getElementById('entry-form');
const formCard = document.getElementById('form-card');
const formError = document.getElementById('form-error');
const formEyebrow = document.getElementById('form-eyebrow');
const formTitle = document.getElementById('form-title');
const formSymbol = document.getElementById('form-symbol');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit');

const kindInput = document.getElementById('kind');
const dateInput = document.getElementById('entry-date');
const descriptionInput = document.getElementById('description');
const amountInput = document.getElementById('amount');
const vatInput = document.getElementById('vat');
const paymentInput = document.getElementById('payment');
const previewNetEl = document.getElementById('preview-net');
const previewVatEl = document.getElementById('preview-vat');

const filterSearch = document.getElementById('filter-search');
const filterPeriod = document.getElementById('filter-period');
const filterKind = document.getElementById('filter-kind');
const filterPayment = document.getElementById('filter-payment');
const filterSort = document.getElementById('filter-sort');
const clearFiltersBtn = document.getElementById('clear-filters');
const emptyClearFiltersBtn = document.getElementById('empty-clear-filters');

const exportCsvBtn = document.getElementById('export-csv');
const exportJsonBtn = document.getElementById('export-json');
const importJsonBtn = document.getElementById('import-json');
const importFileInput = document.getElementById('import-file');

const entriesBody = document.getElementById('entries-body');
const entriesCount = document.getElementById('entries-count');
const table = document.getElementById('entries-table');
const emptyState = document.getElementById('empty-state');
const noResultsState = document.getElementById('no-results-state');
const clearAllBtn = document.getElementById('clear-all');

const salesLabel = document.getElementById('sales-label');
const expensesLabel = document.getElementById('expenses-label');
const balanceCard = document.getElementById('balance-card');
const balanceLabel = document.getElementById('balance-label');
const vatLabel = document.getElementById('vat-label');
const salesTotalEl = document.getElementById('sales-total');
const expensesTotalEl = document.getElementById('expenses-total');
const balanceTotalEl = document.getElementById('balance-total');
const vatTotalEl = document.getElementById('vat-total');
const vatExpensesNote = document.getElementById('vat-expenses-note');

const toastEl = document.getElementById('toast');
const toastMsgEl = document.getElementById('toast-message');
const toastUndoBtn = document.getElementById('toast-undo');

const confirmDialog = document.getElementById('confirm-dialog');
const confirmCancelBtn = document.getElementById('confirm-cancel');
const confirmAcceptBtn = document.getElementById('confirm-accept');

let entries = [];
let editingId = null;
let lastDeleted = null;
let toastTimer = null;
let lastFocusedBeforeDialog = null;

function readEntries() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map(item => core.normalizeEntry(item)).filter(Boolean);
  } catch {
    return [];
  }
}

entries = readEntries();

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  render();
}

function hideToast() {
  clearTimeout(toastTimer);
  lastDeleted = null;
  toastUndoBtn.hidden = true;
  toastEl.hidden = true;
}

function showToast(message, undoPayload) {
  clearTimeout(toastTimer);
  lastDeleted = undoPayload || null;
  toastMsgEl.textContent = message;
  toastUndoBtn.hidden = !lastDeleted;
  toastEl.hidden = false;

  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
    lastDeleted = null;
  }, 6000);
}

function updateVatPreview() {
  const { vat, net } = core.computeVatBreakdown(amountInput.value, vatInput.value);
  previewNetEl.textContent = core.formatMoney(net);
  previewVatEl.textContent = core.formatMoney(vat);
}

function clearValidation() {
  formError.hidden = true;
  formError.textContent = '';
  [dateInput, descriptionInput, amountInput].forEach(input => {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
}

function showValidationError(input, message) {
  formError.textContent = message;
  formError.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', 'form-error');
  input.focus();
}

function getFilterState() {
  return {
    query: filterSearch.value,
    period: filterPeriod.value,
    kind: filterKind.value,
    payment: filterPayment.value,
    sortBy: filterSort.value
  };
}

function hasActiveFilters() {
  const state = getFilterState();
  return (
    state.query.trim() !== '' ||
    state.period !== 'all' ||
    state.kind !== 'all' ||
    state.payment !== 'all'
  );
}

function setFormMode(entry) {
  clearValidation();
  if (entry) {
    editingId = entry.id;
    kindInput.value = entry.kind;
    dateInput.value = entry.date;
    descriptionInput.value = entry.description;
    amountInput.value = entry.amount.toFixed(2);
    vatInput.value = String(entry.vatRate);
    paymentInput.value = entry.payment;

    formCard.classList.add('is-editing');
    formEyebrow.textContent = 'EDITAR MOVIMENTO';
    formTitle.textContent = 'Atualizar registo';
    formSymbol.textContent = '✎';
    submitBtn.textContent = 'Guardar alterações →';
    cancelEditBtn.hidden = false;

    updateVatPreview();
    formCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    descriptionInput.focus();
  } else {
    editingId = null;
    form.reset();
    dateInput.value = core.todayIsoDate();

    formCard.classList.remove('is-editing');
    formEyebrow.textContent = 'NOVO MOVIMENTO';
    formTitle.textContent = 'Adicionar registo';
    formSymbol.textContent = '＋';
    submitBtn.textContent = 'Guardar movimento →';
    cancelEditBtn.hidden = true;
    updateVatPreview();
  }
}

function resetFilters() {
  filterSearch.value = '';
  filterPeriod.value = 'all';
  filterKind.value = 'all';
  filterPayment.value = 'all';
  filterSort.value = 'date-desc';
  render();
  showToast('Filtros repostos.');
}

function openConfirmDialog() {
  if (!entries.length) return;
  lastFocusedBeforeDialog = document.activeElement;
  confirmDialog.hidden = false;
  confirmCancelBtn.focus();
}

function closeConfirmDialog() {
  confirmDialog.hidden = true;
  if (lastFocusedBeforeDialog && typeof lastFocusedBeforeDialog.focus === 'function') {
    lastFocusedBeforeDialog.focus();
  }
  lastFocusedBeforeDialog = null;
}

function createCell(text, className) {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function render() {
  const filtered = core.filterAndSortEntries(entries, getFilterState());
  const filtersActive = hasActiveFilters();
  const summary = core.summarizeEntries(filtered);

  entriesBody.innerHTML = '';

  filtered.forEach(item => {
    const tr = document.createElement('tr');
    if (item.id === editingId) {
      tr.classList.add('is-editing');
    }

    const dateTd = createCell(core.formatDate(item.date), 'date-cell');
    const descTd = createCell(item.description);

    const typeTd = document.createElement('td');
    const tag = document.createElement('span');
    tag.className = 'type-tag' + (item.kind === 'despesa' ? ' expense' : '');
    tag.textContent = item.kind === 'venda' ? 'Venda' : 'Despesa';
    typeTd.append(tag);

    const paymentTd = document.createElement('td');
    const paymentBadge = document.createElement('span');
    paymentBadge.className = 'payment-pill';
    paymentBadge.textContent = item.payment;
    paymentTd.append(paymentBadge);

    const amountTd = createCell(core.formatMoney(item.amount), 'num-cell');
    const vatTd = createCell(core.formatMoney(item.vatAmount), 'num-cell');

    const actionTd = document.createElement('td');
    actionTd.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'edit-entry';
    editBtn.type = 'button';
    editBtn.textContent = 'Editar';
    editBtn.setAttribute('aria-label', `Editar ${item.description}`);
    editBtn.addEventListener('click', () => {
      setFormMode(item);
      render();
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'delete-entry';
    delBtn.type = 'button';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', `Eliminar ${item.description}`);
    delBtn.addEventListener('click', () => {
      const idx = entries.findIndex(x => x.id === item.id);
      if (idx === -1) return;
      const removed = entries[idx];
      entries.splice(idx, 1);
      if (editingId === item.id) {
        setFormMode(null);
      }
      save();
      showToast(`Movimento "${removed.description}" eliminado.`, { entry: removed, index: idx });
    });

    actionTd.append(editBtn, delBtn);
    tr.append(dateTd, descTd, typeTd, paymentTd, amountTd, vatTd, actionTd);
    entriesBody.append(tr);
  });

  const suffix = filtersActive ? ' (filtro)' : '';
  salesLabel.textContent = `Total de vendas${suffix}`;
  expensesLabel.textContent = `Total de despesas${suffix}`;
  balanceLabel.textContent = `Saldo (vendas − despesas)${suffix}`;
  vatLabel.textContent = `IVA incluído nas vendas*${suffix}`;

  salesTotalEl.textContent = core.formatMoney(summary.sales);
  expensesTotalEl.textContent = core.formatMoney(summary.expenses);
  balanceTotalEl.textContent = core.formatMoney(summary.balance);
  vatTotalEl.textContent = core.formatMoney(summary.salesVat);

  balanceCard.classList.toggle('is-positive', summary.balance > 0);
  balanceCard.classList.toggle('is-negative', summary.balance < 0);

  if (summary.expensesVat > 0) {
    vatExpensesNote.textContent = `IVA estimado em despesas: ${core.formatMoney(summary.expensesVat)} (informativo)`;
    vatExpensesNote.hidden = false;
  } else {
    vatExpensesNote.textContent = '';
    vatExpensesNote.hidden = true;
  }

  if (filtersActive) {
    entriesCount.textContent = `${filtered.length} de ${entries.length}`;
  } else {
    entriesCount.textContent = `${entries.length} ${entries.length === 1 ? 'movimento' : 'movimentos'}`;
  }

  clearFiltersBtn.hidden = !filtersActive;
  clearAllBtn.disabled = entries.length === 0;
  exportCsvBtn.disabled = filtered.length === 0;
  exportJsonBtn.disabled = entries.length === 0;

  emptyState.hidden = entries.length > 0;
  noResultsState.hidden = !(entries.length > 0 && filtered.length === 0);
  table.hidden = filtered.length === 0;
}

function applyInitialQueryParams() {
  if (typeof window === 'undefined' || !window.location || !window.location.search) return;
  const params = new URLSearchParams(window.location.search);
  const presetAmount = Number(params.get('valor'));
  const presetRate = params.get('taxa');
  if (Number.isFinite(presetAmount) && presetAmount > 0) {
    amountInput.value = presetAmount.toFixed(2);
  }
  if (presetRate === '0' || presetRate === '16') {
    vatInput.value = presetRate;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  clearValidation();

  const kind = kindInput.value === 'despesa' ? 'despesa' : 'venda';
  const date = dateInput.value;
  const description = descriptionInput.value.trim();
  const amount = Number(amountInput.value);
  const rate = Number(vatInput.value) === 16 ? 16 : 0;
  const payment = paymentInput.value;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    showValidationError(dateInput, 'Selecione uma data válida para o movimento.');
    return;
  }
  if (!description) {
    showValidationError(descriptionInput, 'Introduza uma descrição para o movimento.');
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showValidationError(amountInput, 'Introduza um valor total superior a 0,00 MT.');
    return;
  }

  const vatAmount = core.computeVat(amount, rate);

  if (editingId) {
    entries = entries.map(item =>
      item.id === editingId
        ? {
            ...item,
            kind,
            date,
            description,
            amount,
            vatRate: rate,
            vatAmount,
            payment,
            updatedAt: new Date().toISOString()
          }
        : item
    );
    setFormMode(null);
    save();
    showToast(`Movimento "${description}" atualizado.`);
  } else {
    const newEntry = core.normalizeEntry({
      kind,
      date,
      description,
      amount,
      vatRate: rate,
      vatAmount,
      payment
    });
    if (newEntry) {
      entries.unshift(newEntry);
    }
    form.reset();
    dateInput.value = core.todayIsoDate();
    updateVatPreview();
    save();
    showToast(`Movimento "${description}" guardado.`);
    descriptionInput.focus();
  }
});

[dateInput, descriptionInput, amountInput].forEach(input => {
  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') {
      clearValidation();
    }
  });
});

amountInput.addEventListener('input', updateVatPreview);
vatInput.addEventListener('change', updateVatPreview);

cancelEditBtn.addEventListener('click', () => {
  setFormMode(null);
  render();
  showToast('Edição cancelada.');
});

exportCsvBtn.addEventListener('click', () => {
  const filtered = core.filterAndSortEntries(entries, getFilterState());
  if (!filtered.length) return;
  const csv = core.entriesToCsv(filtered);
  const stamp = core.todayIsoDate();
  triggerDownload(`contamz-movimentos-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
  showToast(`${filtered.length} ${filtered.length === 1 ? 'movimento exportado' : 'movimentos exportados'} para CSV.`);
});

exportJsonBtn.addEventListener('click', () => {
  if (!entries.length) return;
  const payload = JSON.stringify(core.createBackupPayload(entries), null, 2);
  const stamp = core.todayIsoDate();
  triggerDownload(`contamz-backup-${stamp}.json`, payload, 'application/json;charset=utf-8');
  showToast('Cópia de segurança JSON exportada.');
});

importJsonBtn.addEventListener('click', () => {
  importFileInput.click();
});

importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files && importFileInput.files[0];
  importFileInput.value = '';
  if (!file) return;

  if (file.size > MAX_IMPORT_BYTES) {
    showToast('O ficheiro excede o tamanho máximo permitido (2 MB).');
    return;
  }

  try {
    const text = await file.text();
    const { entries: imported, skippedCount } = core.parseBackupPayload(text);
    const merged = core.mergeEntries(entries, imported);
    entries = merged.entries;
    save();

    if (merged.addedCount === 0 && merged.duplicateCount > 0) {
      showToast('Todos os movimentos do ficheiro já existem neste navegador.');
      return;
    }

    const parts = [`${merged.addedCount} ${merged.addedCount === 1 ? 'movimento importado' : 'movimentos importados'}`];
    if (merged.duplicateCount > 0) parts.push(`${merged.duplicateCount} duplicados ignorados`);
    if (skippedCount > 0) parts.push(`${skippedCount} inválidos ignorados`);
    showToast(`${parts.join(' · ')}.`);
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Não foi possível importar o ficheiro.');
  }
});

clearAllBtn.addEventListener('click', openConfirmDialog);
confirmCancelBtn.addEventListener('click', closeConfirmDialog);
confirmAcceptBtn.addEventListener('click', () => {
  entries = [];
  setFormMode(null);
  closeConfirmDialog();
  hideToast();
  save();
  showToast('Todos os movimentos foram removidos.');
});

confirmDialog.addEventListener('click', event => {
  if (event.target === confirmDialog) {
    closeConfirmDialog();
  }
});

confirmDialog.addEventListener('keydown', event => {
  if (event.key === 'Tab') {
    if (event.shiftKey && document.activeElement === confirmCancelBtn) {
      event.preventDefault();
      confirmAcceptBtn.focus();
    } else if (!event.shiftKey && document.activeElement === confirmAcceptBtn) {
      event.preventDefault();
      confirmCancelBtn.focus();
    }
  }
});

toastUndoBtn.addEventListener('click', () => {
  if (!lastDeleted) return;
  const { entry, index } = lastDeleted;
  const insertAt = Math.min(Math.max(index, 0), entries.length);
  entries.splice(insertAt, 0, entry);
  lastDeleted = null;
  save();
  showToast(`Movimento "${entry.description}" restaurado.`);
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!confirmDialog.hidden) {
    closeConfirmDialog();
  } else if (editingId) {
    setFormMode(null);
    render();
    showToast('Edição cancelada.');
  }
});

[filterSearch, filterPeriod, filterKind, filterPayment, filterSort].forEach(control => {
  const eventName = control.tagName === 'INPUT' ? 'input' : 'change';
  control.addEventListener(eventName, render);
});

clearFiltersBtn.addEventListener('click', resetFilters);
emptyClearFiltersBtn.addEventListener('click', resetFilters);

dateInput.value = core.todayIsoDate();
applyInitialQueryParams();
updateVatPreview();
render();
