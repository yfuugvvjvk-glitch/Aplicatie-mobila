import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { jsPDF } from 'jspdf';
import { extractBudgetEntries } from './budgetUtils';

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const escapeCsv = (value) => {
  const text = String(value ?? '');
  return /[",;\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const escapeXml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

// jsPDF folosește fonturi standard (WinAnsi) care nu conțin „ș” și „ț”.
// Pentru PDF normalizăm diacriticele, ca textul să rămână lizibil.
const foldDiacritics = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

// Emoji-urile și pictogramele nu există în fonturile standard PDF și apar ca
// simboluri corupte. Le eliminăm doar din textul PDF, nu și din HTML/CSV.
const stripPictographs = (value) => String(value ?? '')
  .replace(/[\u2190-\u21FF\u2300-\u23FF\u25A0-\u27BF\u2B00-\u2BFF\uFE0F]/g, '')
  .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

// Titlu fără sufixe de serie/apariție — același task logic nu se dublează.
const normalizeTitle = (title) => String(title || '')
  .replace(/[\s·\-–—]+(?:seria|serie|exemplul|nr\.?|apariția|repetarea|varianta|instanța|instanta)\s*\d*\s*$/gi, '')
  .replace(/\s+\d+\s*$/, '')
  .replace(/\s*\(\s*\d+\s*\)\s*$/, '')
  .trim();

const logicalTaskKey = (task) => `${task.categoryId || ''}::${String(normalizeTitle(task.title)).toLowerCase()}`;

// Construiește liniile de calendar (cronologice) și de progres (task logic)
function buildCalendarRows(tasks) {
  return tasks
    .map((task) => ({
      id: task.id,
      title: task.title,
      category: task.categoryName || task.categoryId || '',
      start: task.startsAt || task.dueDate || '',
      end: task.endsAt || task.dueDate || '',
      completed: !!task.completed,
      recurrence: task.taskRecurrence && task.taskRecurrence !== 'none' ? task.taskRecurrence : '',
    }))
    .filter((row) => row.start)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
}

function buildProgressRows(tasks) {
  const groups = new Map();
  tasks.forEach((task) => {
    const key = logicalTaskKey(task);
    if (!groups.has(key)) {
      groups.set(key, {
        title: normalizeTitle(task.title),
        category: task.categoryName || task.categoryId || '',
        occurrences: 0,
        completed: 0,
      });
    }
    const group = groups.get(key);
    group.occurrences += 1;
    if (task.completed) group.completed += 1;
  });
  return [...groups.values()].map((row) => ({
    ...row,
    rate: row.occurrences ? Math.round((row.completed / row.occurrences) * 100) : 0,
  }));
}

// Task-uri care ies din contul curent: partajate, atribuite sau trimise.
function buildSharedRows(tasks) {
  return tasks
    .filter((task) => (
      (task.sharedWithUserIds || []).length > 0
      || (task.assignedMemberIds || []).length > 0
      || (task.targetDepartmentIds || []).length > 0
      || (task.visibility && task.visibility !== 'personal')
      || String(task.categoryId) === '10'
    ))
    .map((task) => ({
      title: task.title,
      category: task.categoryName || task.categoryId || '',
      visibility: task.visibility || 'personal',
      assigned: (task.assignedMemberIds || []).length,
      shared: (task.sharedWithUserIds || []).length,
      completed: !!task.completed,
    }));
}

function buildModifiedRows(tasks) {
  return tasks
    .filter((task) => task.updatedAt && task.createdAt && new Date(task.updatedAt) > new Date(task.createdAt))
    .map((task) => ({
      title: task.title,
      category: task.categoryName || task.categoryId || '',
      createdAt: task.createdAt || '',
      updatedAt: task.updatedAt || '',
      completed: !!task.completed,
    }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

// Subtask-urile fiecărui task, aplatizate pentru raport (nume, status, detaliu).
function buildSubTaskRows(tasks) {
  const rows = [];
  tasks.forEach((task) => {
    (task.subTasks || []).forEach((sub) => {
      if (typeof sub === 'string') {
        rows.push({
          taskTitle: task.title,
          category: task.categoryName || task.categoryId || '',
          title: sub,
          completed: false,
          detail: '',
        });
        return;
      }
      const dd = sub.domainDetails || {};
      const amount = Number(dd.amount || dd.incomeAmount || dd.expenseAmount || 0);
      const detail = amount > 0
        ? `${amount.toFixed(2)} lei`
        : dd.doza || dd.dose || dd.ora || dd.time || dd.date || '';
      rows.push({
        taskTitle: task.title,
        category: task.categoryName || task.categoryId || '',
        title: sub.title || sub.name || '',
        completed: !!sub.completed,
        detail: String(detail || ''),
      });
    });
  });
  return rows;
}

// Detalii extinse pentru fiecare task — folosite de toate rapoartele.
function buildTaskDetailRows(tasks) {
  const now = Date.now();
  return tasks.map((task) => {
    const dueDate = task.dueDate ? new Date(task.dueDate) : null;
    const validDue = dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null;
    const daysLeft = validDue ? Math.ceil((validDue.getTime() - now) / 86400000) : null;
    const subTasks = task.subTasks || [];
    const subDone = subTasks.filter((sub) => sub && sub.completed).length;
    return {
      id: task.id,
      title: task.title || '(fără titlu)',
      description: task.description || '',
      category: task.categoryName || task.categoryId || '',
      priority: task.priority || '',
      status: task.completed ? 'Finalizat' : (task.status || 'Activ'),
      completed: !!task.completed,
      start: task.startsAt || '',
      end: task.endsAt || '',
      dueDate: task.dueDate || '',
      recurrence: task.taskRecurrence && task.taskRecurrence !== 'none' ? task.taskRecurrence : 'fără',
      reminder: task.hasReminder || task.dailyReminderEnabled ? 'Da' : 'Nu',
      subTotal: subTasks.length,
      subDone,
      daysLeft,
      overdue: !task.completed && validDue ? validDue.getTime() < now : false,
    };
  });
}

// Statistici agregate pe fiecare zi (după data de început sau scadență).
function buildDayStats(tasks) {
  const now = Date.now();
  const map = new Map();
  tasks.forEach((task) => {
    const raw = task.startsAt || task.dueDate;
    if (!raw) return;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    if (!map.has(key)) map.set(key, { key, total: 0, completed: 0, overdue: 0 });
    const row = map.get(key);
    row.total += 1;
    if (task.completed) row.completed += 1;
    else if (date.getTime() < now) row.overdue += 1;
  });
  return [...map.values()]
    .sort((a, b) => (a.key < b.key ? 1 : -1))
    .map((row) => ({
      ...row,
      date: row.key,
      active: row.total - row.completed,
      rate: row.total ? Math.round((row.completed / row.total) * 100) : 0,
    }));
}

// Task-uri restante cu termenul depășit, cu numărul de zile de întârziere.
function buildOverdueRows(tasks) {
  const now = Date.now();
  return tasks
    .filter((task) => {
      if (task.completed || !task.dueDate) return false;
      const due = new Date(task.dueDate);
      return !Number.isNaN(due.getTime()) && due.getTime() < now;
    })
    .map((task) => {
      const due = new Date(task.dueDate);
      return {
        title: task.title || '(fără titlu)',
        category: task.categoryName || task.categoryId || '',
        priority: task.priority || '',
        dueDate: task.dueDate,
        daysLate: Math.max(1, Math.floor((now - due.getTime()) / 86400000)),
      };
    })
    .sort((a, b) => b.daysLate - a.daysLate);
}

export function buildExportSummary(tasks, categories = []) {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.completed).length;
  const now = new Date();
  const overdue = tasks.filter((task) => (
    !task.completed
    && task.dueDate
    && new Date(task.dueDate) < now
  )).length;
  const categoryRows = categories.map((category) => {
    const items = tasks.filter((task) => task.categoryId === category.id);
    const done = items.filter((task) => task.completed).length;
    return {
      id: category.id,
      name: category.name,
      icon: category.icon || '',
      total: items.length,
      completed: done,
      active: items.length - done,
      rate: items.length ? Math.round((done / items.length) * 100) : 0,
    };
  });

  let budget = { incomes: 0, expenses: 0, balance: 0 };
  let budgetEntries = { incomes: [], expenses: [] };
  try {
    const entries = extractBudgetEntries(tasks, categories);
    budgetEntries = entries;
    const totalOf = (items) => items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const incomes = totalOf(entries.incomes);
    const expenses = totalOf(entries.expenses);
    budget = { incomes, expenses, balance: incomes - expenses };
  } catch {
    // Categoria Buget poate lipsi dintr-un cont nou.
  }

  return {
    total,
    completed,
    active: total - completed,
    overdue,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    categoryRows,
    budget,
    budgetEntries,
    calendarRows: buildCalendarRows(tasks),
    progressRows: buildProgressRows(tasks),
    modifiedRows: buildModifiedRows(tasks),
    sharedRows: buildSharedRows(tasks),
    subTaskRows: buildSubTaskRows(tasks),
    totalSubTasks: tasks.reduce((sum, task) => sum + (task.subTasks || []).length, 0),
    detailRows: buildTaskDetailRows(tasks),
    dayStats: buildDayStats(tasks),
    overdueRows: buildOverdueRows(tasks),
  };
}

// Bară de progres orizontală, randată ca tabel (compatibil cu Word/HTML).
const htmlProgressBar = (rate, color = '#4A6CF7') => {
  const value = Math.max(0, Math.min(100, Math.round(Number(rate) || 0)));
  const rest = 100 - value;
  const filled = value > 0
    ? `<td style="background:${color};height:12px;width:${value}%;padding:0;border:none"></td>`
    : '';
  const empty = rest > 0
    ? `<td style="background:#E4EAFF;height:12px;width:${rest}%;padding:0;border:none"></td>`
    : '';
  return `<table style="border-collapse:collapse;width:100%;margin:0"><tr>${filled}${empty}</tr></table>`;
};

const KPI_CARDS = [
  { key: 'total', label: 'Total task-uri', color: '#4A6CF7', bg: '#EDF1FF' },
  { key: 'completed', label: 'Finalizate', color: '#1E7A4B', bg: '#E8F6EF' },
  { key: 'active', label: 'Active', color: '#B7791F', bg: '#FFF6E5' },
  { key: 'overdue', label: 'Depășite', color: '#C0392B', bg: '#FDECEA' },
  { key: 'completionRate', label: 'Rată finalizare', color: '#5B3FA6', bg: '#F1ECFF' },
];

const htmlKpiRow = (summary) => `<table style="border-collapse:separate;border-spacing:8px 0;width:100%"><tr>${
  KPI_CARDS.map((card) => {
    const raw = card.key === 'completionRate' ? `${summary.completionRate}%` : summary[card.key];
    return `<td style="border:1.5px solid ${card.color};background:${card.bg};border-radius:10px;padding:12px;text-align:center;width:20%">`
      + `<span style="display:block;font-size:22px;font-weight:bold;color:${card.color}">${raw}</span>`
      + `<span style="display:block;font-size:11px;color:#5A6A90;margin-top:4px">${escapeHtml(card.label)}</span>`
      + '</td>';
  }).join('')
}</tr></table>`;

const daysLeftLabel = (row) => {
  if (row.completed) return '—';
  if (row.daysLeft === null || row.daysLeft === undefined) return 'fără termen';
  if (row.daysLeft < 0) return `${Math.abs(row.daysLeft)} zile întârziere`;
  if (row.daysLeft === 0) return 'azi';
  return `${row.daysLeft} zile rămase`;
};

export function buildTaskHtml(tasks, title = 'Raport TaskManager', categories = []) {
  const summary = buildExportSummary(tasks, categories);
  const generatedAt = new Date().toLocaleString('ro-RO');
  const fmt = (value) => (value ? new Date(value).toLocaleString('ro-RO') : '');
  const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('ro-RO') : '');

  const categoryRows = summary.categoryRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.icon)} ${escapeHtml(row.name)}</td>
      <td class="num">${row.total}</td>
      <td class="num done">${row.completed}</td>
      <td class="num">${row.active}</td>
      <td style="width:180px">${htmlProgressBar(row.rate)}
        <span class="bar-label">${row.rate}%</span></td>
    </tr>
  `).join('');

  const detailRows = summary.detailRows.map((row) => `
    <tr class="${row.overdue ? 'row-overdue' : ''}">
      <td><b>${escapeHtml(row.title)}</b>${row.description ? `<br><span class="muted">${escapeHtml(row.description)}</span>` : ''}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${escapeHtml(row.priority)}</td>
      <td class="${row.completed ? 'done' : ''}">${escapeHtml(row.status)}</td>
      <td>${escapeHtml(fmt(row.start))}${row.end ? `<br>${escapeHtml(fmt(row.end))}` : ''}</td>
      <td>${escapeHtml(fmtDate(row.dueDate))}</td>
      <td class="num">${row.subDone}/${row.subTotal}</td>
      <td>${escapeHtml(row.reminder)}</td>
      <td class="${row.overdue ? 'late' : ''}">${escapeHtml(daysLeftLabel(row))}</td>
    </tr>
  `).join('');

  const calendarRows = summary.calendarRows.map((row) => `
    <tr>
      <td>${escapeHtml(fmt(row.start))}</td>
      <td>${escapeHtml(fmt(row.end))}</td>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td class="${row.completed ? 'done' : ''}">${row.completed ? 'Finalizat' : 'Activ'}</td>
      <td>${escapeHtml(row.recurrence)}</td>
    </tr>
  `).join('');

  const progressRows = summary.progressRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td class="num">${row.occurrences}</td>
      <td class="num done">${row.completed}</td>
      <td style="width:180px">${htmlProgressBar(row.rate)}
        <span class="bar-label">${row.rate}%</span></td>
    </tr>
  `).join('');

  const dayStatRows = summary.dayStats.map((row) => `
    <tr>
      <td>${escapeHtml(row.date)}</td>
      <td class="num">${row.total}</td>
      <td class="num done">${row.completed}</td>
      <td class="num">${row.active}</td>
      <td class="num late">${row.overdue}</td>
      <td style="width:180px">${htmlProgressBar(row.rate)}
        <span class="bar-label">${row.rate}%</span></td>
    </tr>
  `).join('');

  const overdueRows = summary.overdueRows.map((row) => `
    <tr class="row-overdue">
      <td><b>${escapeHtml(row.title)}</b></td>
      <td>${escapeHtml(row.category)}</td>
      <td>${escapeHtml(row.priority)}</td>
      <td>${escapeHtml(fmtDate(row.dueDate))}</td>
      <td class="late">${row.daysLate} zile</td>
    </tr>
  `).join('');

  const modifiedRows = summary.modifiedRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${escapeHtml(fmt(row.createdAt))}</td>
      <td>${escapeHtml(fmt(row.updatedAt))}</td>
    </tr>
  `).join('');

  const sharedRows = summary.sharedRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${escapeHtml(row.visibility)}</td>
      <td class="num">${row.assigned}</td>
      <td class="num">${row.shared}</td>
      <td class="${row.completed ? 'done' : ''}">${row.completed ? 'Finalizat' : 'Activ'}</td>
    </tr>
  `).join('');

  const subTaskRows = summary.subTaskRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.taskTitle)}</td>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td class="${row.completed ? 'done' : ''}">${row.completed ? 'Finalizat' : 'Activ'}</td>
      <td>${escapeHtml(row.detail)}</td>
    </tr>
  `).join('');

  const allBudgetEntries = [
    ...summary.budgetEntries.incomes.map((entry) => ({ ...entry, kind: 'Venit' })),
    ...summary.budgetEntries.expenses.map((entry) => ({ ...entry, kind: 'Cheltuială' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  const budgetRows = allBudgetEntries.map((entry) => `
    <tr>
      <td class="${entry.kind === 'Venit' ? 'done' : 'late'}">${escapeHtml(entry.kind)}</td>
      <td>${escapeHtml(entry.label)}</td>
      <td>${escapeHtml(entry.taskTitle)}</td>
      <td>${escapeHtml(fmt(entry.date))}</td>
      <td class="num ${entry.kind === 'Venit' ? 'done' : 'late'}">${entry.kind === 'Venit' ? '+' : '-'}${Number(entry.amount).toFixed(2)} lei</td>
    </tr>
  `).join('');

  return `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
    <style>@page{size:A4;margin:1.4cm}body{font-family:Arial,Helvetica,sans-serif;color:#2C3E6B;padding:20px;font-size:12px}
    h1{font-size:28px;margin:0 0 4px;letter-spacing:.3px}
    h2{font-size:16px;margin-top:26px;border-bottom:2px solid #4A6CF7;padding-bottom:5px;color:#2C3E6B}
    table.grid{border-collapse:collapse;width:100%;margin-top:8px}table.grid th,table.grid td{border:1px solid #CBD6F1;padding:6px 8px;text-align:left;font-size:11px;vertical-align:top}
    table.grid th{background:#E4EAFF;color:#2C3E6B;font-weight:bold}
    table.grid tr:nth-child(even) td{background:#FAFBFF}
    .num{text-align:right;white-space:nowrap}
    .done{color:#1E7A4B;font-weight:bold}
    .late{color:#C0392B;font-weight:bold}
    .row-overdue td{background:#FDECEA}
    .bar-label{font-size:10px;color:#5A6A90;margin-left:4px}
    .muted{color:#7B8AB8;font-size:11px;font-weight:normal}
    .cover{border:2px solid #4A6CF7;border-radius:16px;padding:26px;text-align:center;background:#F7F9FF}
    .cover .cover-sub{color:#5A6A90;font-size:12px;margin:6px 0 18px}
    .progress-wrap{width:70%;margin:14px auto 4px}
    .brk{page-break-before:always}
    @media print{body{padding:0}.brk{page-break-before:always}}</style></head><body>
    <div class="cover">
      <h1>${escapeHtml(title)}</h1>
      <p class="cover-sub">Raport complet de activitate · generat la ${escapeHtml(generatedAt)}</p>
      ${htmlKpiRow(summary)}
      <div class="progress-wrap">
        <p class="muted" style="text-align:left">Rată generală de finalizare</p>
        ${htmlProgressBar(summary.completionRate, '#4A6CF7')}
      </div>
      <p class="muted">${summary.total} task-uri · ${summary.totalSubTasks} subtask-uri · ${summary.categoryRows.length} categorii · ${summary.overdue} termene depășite</p>
      <p class="muted">Buget: venituri <b>${summary.budget.incomes.toFixed(2)} lei</b> · cheltuieli <b>${summary.budget.expenses.toFixed(2)} lei</b> · economie <b>${summary.budget.balance.toFixed(2)} lei</b></p>
    </div>

    <h2>1. Sumar pe categorii (${summary.categoryRows.length})</h2>
    <table class="grid"><thead><tr><th>Categorie</th><th class="num">Total</th><th class="num">Finalizate</th><th class="num">Active</th><th>Progres</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="5">Nicio categorie definită.</td></tr>'}</tbody></table>

    <h2 class="brk">2. Task-uri (detaliat) (${summary.detailRows.length})</h2>
    <table class="grid"><thead><tr><th>Titlu / descriere</th><th>Categorie</th><th>Prioritate</th><th>Status</th><th>Interval</th><th>Scadență</th><th class="num">Subtask-uri</th><th>Reminder</th><th>Termen</th></tr></thead>
    <tbody>${detailRows || '<tr><td colspan="9">Niciun task.</td></tr>'}</tbody></table>

    <h2>3. Subtask-uri (${summary.totalSubTasks})</h2>
    <table class="grid"><thead><tr><th>Task</th><th>Subtask / activitate</th><th>Categorie</th><th>Status</th><th>Detaliu</th></tr></thead>
    <tbody>${subTaskRows || '<tr><td colspan="5">Niciun subtask înregistrat.</td></tr>'}</tbody></table>

    <h2 class="brk">4. Calendar (programare task-uri) (${summary.calendarRows.length})</h2>
    <table class="grid"><thead><tr><th>Început</th><th>Sfârșit</th><th>Titlu</th><th>Categorie</th><th>Status</th><th>Recurență</th></tr></thead>
    <tbody>${calendarRows || '<tr><td colspan="6">Nicio activitate programată.</td></tr>'}</tbody></table>

    <h2>5. Progres pe task (fără serii duplicate) (${summary.progressRows.length})</h2>
    <table class="grid"><thead><tr><th>Task</th><th>Categorie</th><th class="num">Apariții</th><th class="num">Finalizate</th><th>Progres</th></tr></thead>
    <tbody>${progressRows || '<tr><td colspan="5">Niciun task.</td></tr>'}</tbody></table>

    <h2 class="brk">6. Statistici pe zile (${summary.dayStats.length})</h2>
    <table class="grid"><thead><tr><th>Data</th><th class="num">Total</th><th class="num">Finalizate</th><th class="num">Active</th><th class="num">Depășite</th><th>Progres</th></tr></thead>
    <tbody>${dayStatRows || '<tr><td colspan="6">Nicio activitate datată.</td></tr>'}</tbody></table>

    <h2>7. Termene depășite (${summary.overdueRows.length})</h2>
    <table class="grid"><thead><tr><th>Task</th><th>Categorie</th><th>Prioritate</th><th>Scadență</th><th>Întârziere</th></tr></thead>
    <tbody>${overdueRows || '<tr><td colspan="5">Niciun termen depășit. Totul este la zi.</td></tr>'}</tbody></table>

    <h2>8. Modificări (task-uri actualizate după creare) (${summary.modifiedRows.length})</h2>
    <table class="grid"><thead><tr><th>Task</th><th>Categorie</th><th>Creat</th><th>Ultima modificare</th></tr></thead>
    <tbody>${modifiedRows || '<tr><td colspan="4">Nicio modificare înregistrată.</td></tr>'}</tbody></table>

    <h2>9. Buget</h2>
    <p>Venituri: <b class="done">${summary.budget.incomes.toFixed(2)} lei</b> · Cheltuieli: <b class="late">${summary.budget.expenses.toFixed(2)} lei</b> · Economie: <b>${summary.budget.balance.toFixed(2)} lei</b></p>
    <table class="grid"><thead><tr><th>Tip</th><th>Descriere</th><th>Task</th><th>Data</th><th class="num">Sumă</th></tr></thead>
    <tbody>${budgetRows || '<tr><td colspan="5">Nicio înregistrare bugetară.</td></tr>'}</tbody></table>

    <h2 class="brk">10. Sincronizare între conturi (${summary.sharedRows.length})</h2>
    <table class="grid"><thead><tr><th>Task</th><th>Categorie</th><th>Vizibilitate</th><th class="num">Membri atribuiți</th><th class="num">Conturi partajate</th><th>Status</th></tr></thead>
    <tbody>${sharedRows || '<tr><td colspan="6">Niciun task partajat.</td></tr>'}</tbody></table>
    </body></html>`;
}

export function buildTaskCsv(tasks, categories = []) {
  const summary = buildExportSummary(tasks, categories);
  const headers = ['Titlu', 'Descriere', 'Prioritate', 'Status', 'Categorie', 'Început', 'Sfârșit'];
  const rows = tasks.map((task) => [
    task.title,
    task.description,
    task.priority,
    task.status || (task.completed ? 'completed' : 'pending'),
    task.categoryName || task.categoryId || '',
    task.startsAt || '',
    task.endsAt || '',
  ]);
  const summaryLines = [
    ['SUMAR GENERAL'],
    ['Total task-uri', summary.total],
    ['Finalizate', summary.completed],
    ['Active', summary.active],
    ['Depășite', summary.overdue],
    ['Rată finalizare (%)', summary.completionRate],
    ['Venituri (lei)', summary.budget.incomes.toFixed(2)],
    ['Cheltuieli (lei)', summary.budget.expenses.toFixed(2)],
    ['Economie (lei)', summary.budget.balance.toFixed(2)],
    [],
    ['CATEGORII'],
    ['Categorie', 'Total', 'Finalizate', 'Active', 'Progres (%)'],
    ...summary.categoryRows.map((row) => [
      `${row.icon} ${row.name}`.trim(),
      row.total,
      row.completed,
      row.active,
      row.rate,
    ]),
    [],
    ['CALENDAR'],
    ['Început', 'Titlu', 'Categorie', 'Status', 'Recurență'],
    ...summary.calendarRows.map((row) => [
      row.start,
      row.title,
      row.category,
      row.completed ? 'Finalizat' : 'Activ',
      row.recurrence,
    ]),
    [],
    ['PROGRES PE TASK'],
    ['Task', 'Categorie', 'Apariții', 'Finalizate', 'Progres (%)'],
    ...summary.progressRows.map((row) => [
      row.title,
      row.category,
      row.occurrences,
      row.completed,
      row.rate,
    ]),
    [],
    ['MODIFICARI'],
    ['Task', 'Categorie', 'Creat', 'Ultima modificare'],
    ...summary.modifiedRows.map((row) => [
      row.title,
      row.category,
      row.createdAt,
      row.updatedAt,
    ]),
    [],
    ['STATISTICI PE ZILE'],
    ['Data', 'Total', 'Finalizate', 'Active', 'Depasite', 'Progres (%)'],
    ...summary.dayStats.map((row) => [
      row.date,
      row.total,
      row.completed,
      row.active,
      row.overdue,
      row.rate,
    ]),
    [],
    ['TERMENE DEPASITE'],
    ['Task', 'Categorie', 'Prioritate', 'Scadenta', 'Zile intarziere'],
    ...summary.overdueRows.map((row) => [
      row.title,
      row.category,
      row.priority,
      row.dueDate || '',
      row.daysLate,
    ]),
    [],
    ['BUGET - INREGISTRARI'],
    ['Tip', 'Descriere', 'Task', 'Data', 'Suma (lei)'],
    ...[
      ...summary.budgetEntries.incomes.map((entry) => ({ ...entry, kind: 'Venit' })),
      ...summary.budgetEntries.expenses.map((entry) => ({ ...entry, kind: 'Cheltuiala' })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date)).map((entry) => [
      entry.kind,
      entry.label,
      entry.taskTitle,
      entry.date || '',
      entry.amount.toFixed(2),
    ]),
    [],
    ['SINCRONIZARE / PARTAJARE'],
    ['Task', 'Categorie', 'Vizibilitate', 'Membri atribuiti', 'Conturi partajate', 'Status'],
    ...summary.sharedRows.map((row) => [
      row.title,
      row.category,
      row.visibility,
      row.assigned,
      row.shared,
      row.completed ? 'Finalizat' : 'Activ',
    ]),
    [],
    ['SUBTASK-URI'],
    ['Task', 'Subtask', 'Categorie', 'Status', 'Detaliu'],
    ...summary.subTaskRows.map((row) => [
      row.taskTitle,
      row.title,
      row.category,
      row.completed ? 'Finalizat' : 'Activ',
      row.detail,
    ]),
    [],
    ['TASK-URI'],
  ];
  return [...summaryLines, headers, ...rows]
    .map((row) => row.map(escapeCsv).join(','))
    .join('\n');
}

// Bară de progres „desenată" cu caractere, pentru celulele din Excel.
const excelTextBar = (rate) => {
  const filled = Math.round(Math.max(0, Math.min(100, Number(rate) || 0)) / 10);
  return `${'\u2588'.repeat(filled)}${'\u2591'.repeat(10 - filled)}`;
};

// Export Excel real (format XML SpreadsheetML, extensia .xls) cu mai multe foi,
// antete colorate, lățimi de coloane, înghețare de rânduri și bare de progres.
export function buildTaskExcel(tasks, title = 'Raport TaskManager', categories = []) {
  const summary = buildExportSummary(tasks, categories);
  const generatedAt = new Date().toLocaleString('ro-RO');
  const fmt = (value) => (value ? new Date(value).toLocaleString('ro-RO') : '');
  const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('ro-RO') : '');

  const BORDERS = '<Borders>'
    + '<Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD6F1"/>'
    + '<Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD6F1"/>'
    + '<Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD6F1"/>'
    + '<Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD6F1"/>'
    + '</Borders>';

  const styles = `<Styles>
    <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="11" ss:Color="#2C3E6B"/></Style>
    <Style ss:ID="title"><Font ss:FontName="Calibri" ss:Size="18" ss:Bold="1" ss:Color="#2C3E6B"/></Style>
    <Style ss:ID="muted"><Font ss:FontName="Calibri" ss:Size="10" ss:Italic="1" ss:Color="#7B8AB8"/></Style>
    <Style ss:ID="section"><Font ss:FontName="Calibri" ss:Size="12" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#4A6CF7" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="header"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#4A6CF7" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1"/>${BORDERS}</Style>
    <Style ss:ID="label"><Font ss:Bold="1" ss:Color="#2C3E6B"/><Interior ss:Color="#EDF1FF" ss:Pattern="Solid"/><Alignment ss:Vertical="Center"/>${BORDERS}</Style>
    <Style ss:ID="cell"><Alignment ss:Vertical="Top" ss:WrapText="1"/>${BORDERS}</Style>
    <Style ss:ID="number"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/>${BORDERS}</Style>
    <Style ss:ID="good"><Font ss:Bold="1" ss:Color="#1E7A4B"/><Interior ss:Color="#E8F6EF" ss:Pattern="Solid"/><Alignment ss:Horizontal="Right"/></Style>
    <Style ss:ID="bad"><Font ss:Bold="1" ss:Color="#C0392B"/><Interior ss:Color="#FDECEA" ss:Pattern="Solid"/><Alignment ss:Horizontal="Right"/></Style>
    <Style ss:ID="bar"><Font ss:FontName="Consolas" ss:Size="11" ss:Color="#4A6CF7"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/>${BORDERS}</Style>
  </Styles>`;

  const renderCell = (cell, column) => {
    const isObject = cell && typeof cell === 'object';
    const styleId = (isObject && cell.s) || column?.style || '';
    const type = (isObject && cell.t) || column?.type || 'String';
    const value = isObject && 'v' in cell ? cell.v : cell;
    const attrs = styleId ? ` ss:StyleID="${styleId}"` : '';
    if (value === null || value === undefined || value === '') return `<Cell${attrs}/>`;
    const numeric = type === 'Number' && Number.isFinite(Number(value));
    const dataType = numeric ? 'Number' : 'String';
    return `<Cell${attrs}><Data ss:Type="${dataType}">${numeric ? Number(value) : escapeXml(value)}</Data></Cell>`;
  };

  const rowXml = (cells, height) => `<Row${height ? ` ss:Height="${height}"` : ''}>`
    + cells.map((cell) => renderCell(cell, null)).join('')
    + '</Row>';

  const worksheet = (name, tableXml) => `<Worksheet ss:Name="${escapeXml(name)}">${tableXml}`
    + '<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">'
    + '<FreezePanes/><FrozenNoSplit/><SplitHorizontal>1</SplitHorizontal><TopRowBottomPane>1</TopRowBottomPane>'
    + '<ActivePane>2</ActivePane><Panes><Pane><Number>3</Number></Pane><Pane><Number>2</Number></Pane></Panes>'
    + '</WorksheetOptions></Worksheet>';

  // Foaie cu antet de tabel + rânduri de date.
  const dataSheet = (name, columns, rows) => {
    const cols = columns.map((column) => `<Column ss:AutoFitWidth="0" ss:Width="${column.width || 120}"/>`).join('');
    const header = `<Row ss:Height="26">${columns.map((column) => renderCell({ v: column.label, s: 'header' }, column)).join('')}</Row>`;
    const body = rows.length
      ? rows.map((row) => `<Row>${row.map((cell, index) => renderCell(cell, columns[index])).join('')}</Row>`).join('')
      : `<Row>${renderCell({ v: '(fără înregistrări)', s: 'muted' }, columns[0])}</Row>`;
    return worksheet(name, `<Table ss:DefaultRowHeight="17">${cols}${header}${body}</Table>`);
  };

  // ---- Foaia 1: Sumar -------------------------------------------------------
  const sumarRows = [
    rowXml([{ v: title, s: 'title' }], 30),
    rowXml([{ v: `Raport complet de activitate · generat la ${generatedAt}`, s: 'muted' }], 20),
    rowXml([{ v: '' }], 8),
    rowXml([{ v: 'INDICATORI CHEIE', s: 'section' }, { v: '', s: 'section' }], 22),
    ...KPI_CARDS.map((card) => rowXml([
      { v: card.label, s: 'label' },
      { v: card.key === 'completionRate' ? `${summary.completionRate} %` : summary[card.key], t: card.key === 'completionRate' ? 'String' : 'Number', s: 'number' },
    ])),
    rowXml([{ v: '' }], 8),
    rowXml([{ v: 'BUGET (lei)', s: 'section' }, { v: '', s: 'section' }], 22),
    rowXml([{ v: 'Venituri', s: 'label' }, { v: summary.budget.incomes, t: 'Number', s: 'good' }]),
    rowXml([{ v: 'Cheltuieli', s: 'label' }, { v: summary.budget.expenses, t: 'Number', s: 'bad' }]),
    rowXml([{ v: 'Economie', s: 'label' }, { v: summary.budget.balance, t: 'Number', s: 'number' }]),
    rowXml([{ v: '' }], 8),
    rowXml([{ v: 'VOLUM DE DATE', s: 'section' }, { v: '', s: 'section' }], 22),
    rowXml([{ v: 'Categorii', s: 'label' }, { v: summary.categoryRows.length, t: 'Number', s: 'number' }]),
    rowXml([{ v: 'Subtask-uri', s: 'label' }, { v: summary.totalSubTasks, t: 'Number', s: 'number' }]),
    rowXml([{ v: 'Activități în calendar', s: 'label' }, { v: summary.calendarRows.length, t: 'Number', s: 'number' }]),
    rowXml([{ v: 'Zile cu activitate', s: 'label' }, { v: summary.dayStats.length, t: 'Number', s: 'number' }]),
    rowXml([{ v: 'Termene depășite', s: 'label' }, { v: summary.overdueRows.length, t: 'Number', s: 'bad' }]),
  ].join('');
  const sumarSheet = worksheet('Sumar', `<Table ss:DefaultRowHeight="18"><Column ss:Width="260"/><Column ss:Width="220"/>${sumarRows}</Table>`);

  // ---- Foaia 2: Categorii ---------------------------------------------------
  const categorieSheet = dataSheet('Categorii', [
    { label: 'Categorie', width: 220, style: 'cell' },
    { label: 'Total', width: 70, type: 'Number', style: 'number' },
    { label: 'Finalizate', width: 90, type: 'Number', style: 'number' },
    { label: 'Active', width: 70, type: 'Number', style: 'number' },
    { label: 'Progres (%)', width: 90, type: 'Number', style: 'number' },
    { label: 'Bară vizuală', width: 140, style: 'bar' },
  ], summary.categoryRows.map((row) => [
    `${row.icon} ${row.name}`.trim(),
    row.total,
    row.completed,
    row.active,
    row.rate,
    excelTextBar(row.rate),
  ]));

  // ---- Foaia 3: Task-uri ----------------------------------------------------
  const taskSheet = dataSheet('Task-uri', [
    { label: 'Titlu', width: 220, style: 'cell' },
    { label: 'Categorie', width: 130, style: 'cell' },
    { label: 'Prioritate', width: 90, style: 'cell' },
    { label: 'Status', width: 90, style: 'cell' },
    { label: 'Început', width: 140, style: 'cell' },
    { label: 'Sfârșit', width: 140, style: 'cell' },
    { label: 'Scadență', width: 100, style: 'cell' },
    { label: 'Recurență', width: 100, style: 'cell' },
    { label: 'Subtask-uri', width: 100, style: 'cell' },
    { label: 'Reminder', width: 80, style: 'cell' },
    { label: 'Termen', width: 140, style: 'cell' },
    { label: 'Descriere', width: 320, style: 'cell' },
  ], summary.detailRows.map((row) => [
    row.title,
    row.category,
    row.priority,
    row.status,
    fmt(row.start),
    fmt(row.end),
    fmtDate(row.dueDate),
    row.recurrence,
    `${row.subDone}/${row.subTotal}`,
    row.reminder,
    daysLeftLabel(row),
    row.description,
  ]));

  // ---- Foaia 4: Subtask-uri -------------------------------------------------
  const subTaskSheet = dataSheet('Subtask-uri', [
    { label: 'Task', width: 200, style: 'cell' },
    { label: 'Subtask / activitate', width: 240, style: 'cell' },
    { label: 'Categorie', width: 140, style: 'cell' },
    { label: 'Status', width: 90, style: 'cell' },
    { label: 'Detaliu', width: 140, style: 'cell' },
  ], summary.subTaskRows.map((row) => [
    row.taskTitle,
    row.title,
    row.category,
    row.completed ? 'Finalizat' : 'Activ',
    row.detail,
  ]));

  // ---- Foaia 5: Calendar ----------------------------------------------------
  const calendarSheet = dataSheet('Calendar', [
    { label: 'Început', width: 150, style: 'cell' },
    { label: 'Sfârșit', width: 150, style: 'cell' },
    { label: 'Titlu', width: 220, style: 'cell' },
    { label: 'Categorie', width: 140, style: 'cell' },
    { label: 'Status', width: 90, style: 'cell' },
    { label: 'Recurență', width: 100, style: 'cell' },
  ], summary.calendarRows.map((row) => [
    fmt(row.start),
    fmt(row.end),
    row.title,
    row.category,
    row.completed ? 'Finalizat' : 'Activ',
    row.recurrence,
  ]));

  // ---- Foaia 6: Progres -----------------------------------------------------
  const progressSheet = dataSheet('Progres', [
    { label: 'Task', width: 240, style: 'cell' },
    { label: 'Categorie', width: 160, style: 'cell' },
    { label: 'Apariții', width: 80, type: 'Number', style: 'number' },
    { label: 'Finalizate', width: 90, type: 'Number', style: 'number' },
    { label: 'Progres (%)', width: 90, type: 'Number', style: 'number' },
    { label: 'Bară vizuală', width: 140, style: 'bar' },
  ], summary.progressRows.map((row) => [
    row.title,
    row.category,
    row.occurrences,
    row.completed,
    row.rate,
    excelTextBar(row.rate),
  ]));

  // ---- Foaia 7: Statistici pe zile -----------------------------------------
  const daySheet = dataSheet('Statistici pe zile', [
    { label: 'Data', width: 120, style: 'cell' },
    { label: 'Total', width: 70, type: 'Number', style: 'number' },
    { label: 'Finalizate', width: 90, type: 'Number', style: 'number' },
    { label: 'Active', width: 70, type: 'Number', style: 'number' },
    { label: 'Depășite', width: 80, type: 'Number', style: 'number' },
    { label: 'Progres (%)', width: 90, type: 'Number', style: 'number' },
    { label: 'Bară vizuală', width: 140, style: 'bar' },
  ], summary.dayStats.map((row) => [
    row.date,
    row.total,
    row.completed,
    row.active,
    row.overdue,
    row.rate,
    excelTextBar(row.rate),
  ]));

  // ---- Foaia 8: Termene depășite --------------------------------------------
  const overdueSheet = dataSheet('Termene depășite', [
    { label: 'Task', width: 240, style: 'cell' },
    { label: 'Categorie', width: 150, style: 'cell' },
    { label: 'Prioritate', width: 100, style: 'cell' },
    { label: 'Scadență', width: 120, style: 'cell' },
    { label: 'Zile întârziere', width: 120, type: 'Number', style: 'bad' },
  ], summary.overdueRows.map((row) => [
    row.title,
    row.category,
    row.priority,
    fmtDate(row.dueDate),
    row.daysLate,
  ]));

  // ---- Foaia 9: Modificări --------------------------------------------------
  const modifiedSheet = dataSheet('Modificări', [
    { label: 'Task', width: 240, style: 'cell' },
    { label: 'Categorie', width: 160, style: 'cell' },
    { label: 'Creat', width: 150, style: 'cell' },
    { label: 'Ultima modificare', width: 150, style: 'cell' },
  ], summary.modifiedRows.map((row) => [
    row.title,
    row.category,
    fmt(row.createdAt),
    fmt(row.updatedAt),
  ]));

  // ---- Foaia 10: Buget ------------------------------------------------------
  const allBudgetEntries = [
    ...summary.budgetEntries.incomes.map((entry) => ({ ...entry, kind: 'Venit' })),
    ...summary.budgetEntries.expenses.map((entry) => ({ ...entry, kind: 'Cheltuială' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  const budgetSheet = dataSheet('Buget', [
    { label: 'Tip', width: 100, style: 'cell' },
    { label: 'Descriere', width: 200, style: 'cell' },
    { label: 'Task', width: 180, style: 'cell' },
    { label: 'Data', width: 130, style: 'cell' },
    { label: 'Sumă (lei)', width: 100, type: 'Number', style: 'number' },
  ], allBudgetEntries.map((entry) => [
    entry.kind,
    entry.label,
    entry.taskTitle,
    fmt(entry.date),
    Number(entry.amount),
  ]));

  // ---- Foaia 11: Partajare --------------------------------------------------
  const sharedSheet = dataSheet('Partajare', [
    { label: 'Task', width: 220, style: 'cell' },
    { label: 'Categorie', width: 150, style: 'cell' },
    { label: 'Vizibilitate', width: 120, style: 'cell' },
    { label: 'Membri atribuiți', width: 110, type: 'Number', style: 'number' },
    { label: 'Conturi partajate', width: 110, type: 'Number', style: 'number' },
    { label: 'Status', width: 90, style: 'cell' },
  ], summary.sharedRows.map((row) => [
    row.title,
    row.category,
    row.visibility,
    row.assigned,
    row.shared,
    row.completed ? 'Finalizat' : 'Activ',
  ]));

  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<?mso-application progid="Excel.Sheet"?>\n'
    + '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"'
    + ' xmlns:o="urn:schemas-microsoft-com:office:office"'
    + ' xmlns:x="urn:schemas-microsoft-com:office:excel"'
    + ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"'
    + ' xmlns:html="http://www.w3.org/TR/REC-html40">'
    + styles
    + sumarSheet
    + categorieSheet
    + taskSheet
    + subTaskSheet
    + calendarSheet
    + progressSheet
    + daySheet
    + overdueSheet
    + modifiedSheet
    + budgetSheet
    + sharedSheet
    + '</Workbook>';
}

export function buildTaskJson(tasks, categories = []) {
  const summary = buildExportSummary(tasks, categories);
  return JSON.stringify({
    exportType: 'TaskManager',
    generatedAt: new Date().toISOString(),
    summary,
    categories,
    calendar: summary.calendarRows,
    progress: summary.progressRows,
    modifications: summary.modifiedRows,
    tasks,
  }, null, 2);
}

export async function downloadTextFile(filename, text, mimeType) {
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.position = 'fixed';
    anchor.style.left = '-10000px';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 10000);
    return true;
  }

  const { File, Paths } = require('expo-file-system');
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(text);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Partajarea fișierelor nu este disponibilă pe acest dispozitiv.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle: `Descarcă ${filename}`,
    UTI: filename.endsWith('.pdf') ? 'com.adobe.pdf' : undefined,
  });
  return true;
}

// Desenează un tabel cu chenare într-un document jsPDF și întoarce poziția Y finală.
function drawPdfTable(pdf, columns, rows, startY) {
  const left = 40;
  const top = 46;
  const bottom = pdf.internal.pageSize.getHeight() - 46;
  const fontSize = 8.5;
  const lineHeight = fontSize + 2.5;
  const headerBg = [228, 234, 255];
  const lineColor = [203, 214, 241];
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  let y = startY;

  const drawHeader = () => {
    pdf.setFillColor(...headerBg);
    pdf.rect(left, y, totalWidth, lineHeight + 4, 'F');
    pdf.setDrawColor(...lineColor);
    pdf.setLineWidth(0.4);
    let cursor = left;
    columns.forEach((column) => {
      pdf.rect(cursor, y, column.width, lineHeight + 4);
      cursor += column.width;
    });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(44, 62, 107);
    cursor = left;
    columns.forEach((column) => {
      const align = column.align === 'right' ? 'right' : 'left';
      const tx = align === 'right' ? cursor + column.width - 3 : cursor + 3;
      pdf.text(column.label, tx, y + fontSize + 1, { align });
      cursor += column.width;
    });
    y += lineHeight + 4;
  };

  const drawRow = (cells) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(fontSize);
    const wrapped = cells.map((cell, index) => pdf.splitTextToSize(
      String(cell ?? '').replace(/\s+/g, ' ').trim() || '-',
      columns[index].width - 6,
    ));
    const rowHeight = Math.max(1, ...wrapped.map((lines) => lines.length)) * lineHeight + 3;
    if (y + rowHeight > bottom) {
      pdf.addPage();
      y = top;
      drawHeader();
    }
    pdf.setDrawColor(...lineColor);
    let cursor = left;
    columns.forEach((column) => {
      pdf.rect(cursor, y, column.width, rowHeight);
      cursor += column.width;
    });
    pdf.setTextColor(60, 70, 100);
    cursor = left;
    wrapped.forEach((lines, index) => {
      const align = columns[index].align === 'right' ? 'right' : 'left';
      lines.forEach((line, lineIndex) => {
        const tx = align === 'right' ? cursor + columns[index].width - 3 : cursor + 3;
        pdf.text(line, tx, y + fontSize + lineIndex * lineHeight, { align });
      });
      cursor += columns[index].width;
    });
    y += rowHeight;
  };

  if (!rows.length) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(120, 130, 160);
    pdf.text('(fara inregistrari)', left + 3, y + fontSize);
    return y + lineHeight;
  }

  drawHeader();
  rows.forEach(drawRow);
  return y;
}

// Carduri KPI colorate în PDF (chenar colorat + valoare mare + etichetă).
function drawPdfKpiCards(pdf, items, y, transform) {
  const left = 40;
  const gap = 10;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const boxWidth = (pageWidth - 80 - gap * (items.length - 1)) / items.length;
  const boxHeight = 54;
  items.forEach((item, index) => {
    const x = left + index * (boxWidth + gap);
    pdf.setFillColor(...item.bg);
    pdf.setDrawColor(...item.border);
    pdf.setLineWidth(0.8);
    pdf.roundedRect(x, y, boxWidth, boxHeight, 5, 5, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.setTextColor(...item.color);
    pdf.text(transform(String(item.value)), x + boxWidth / 2, y + 24, { align: 'center' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(90, 100, 130);
    pdf.text(transform(String(item.label)), x + boxWidth / 2, y + 40, { align: 'center' });
  });
  return y + boxHeight;
}

// Bară de progres desenată direct în PDF.
function drawPdfBar(pdf, y, rate, { x = 40, width = 200, color = [74, 108, 247] } = {}) {
  const height = 10;
  pdf.setFillColor(228, 234, 255);
  pdf.roundedRect(x, y, width, height, 3, 3, 'F');
  const value = Math.max(0, Math.min(100, Number(rate) || 0));
  if (value > 0) {
    pdf.setFillColor(...color);
    pdf.roundedRect(x, y, (width * value) / 100, height, 3, 3, 'F');
  }
  return y + height;
}

export function downloadTaskPdf(tasks, title = 'Raport TaskManager', categories = []) {
  if (Platform.OS !== 'web') return false;
  const summary = buildExportSummary(tasks, categories);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const text = (value) => stripPictographs(foldDiacritics(value));
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  let y = 46;

  const heading = (label) => {
    if (y > pageHeight - 90) {
      pdf.addPage();
      y = 46;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.setTextColor(44, 62, 107);
    pdf.text(text(label), 40, y);
    y += 7;
    pdf.setDrawColor(74, 108, 247);
    pdf.setLineWidth(1);
    pdf.line(40, y, pageWidth - 40, y);
    y += 14;
  };

  // Copertă / antet general
  pdf.setFillColor(247, 249, 255);
  pdf.setDrawColor(74, 108, 247);
  pdf.setLineWidth(1.4);
  pdf.roundedRect(30, y - 26, pageWidth - 60, 150, 12, 12, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  pdf.setTextColor(44, 62, 107);
  pdf.text(text(title), pageWidth / 2, y, { align: 'center' });
  y += 20;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(90, 100, 130);
  pdf.text(
    text(`Raport complet de activitate · generat la ${new Date().toLocaleString('ro-RO')}`),
    pageWidth / 2,
    y,
    { align: 'center' },
  );
  y += 16;
  y = drawPdfKpiCards(pdf, [
    { label: 'Total', value: summary.total, color: [74, 108, 247], border: [74, 108, 247], bg: [237, 241, 255] },
    { label: 'Finalizate', value: summary.completed, color: [30, 122, 75], border: [30, 122, 75], bg: [232, 246, 239] },
    { label: 'Active', value: summary.active, color: [183, 121, 31], border: [183, 121, 31], bg: [255, 246, 229] },
    { label: 'Depasite', value: summary.overdue, color: [192, 57, 43], border: [192, 57, 43], bg: [253, 236, 234] },
    { label: 'Progres', value: `${summary.completionRate}%`, color: [91, 63, 166], border: [91, 63, 166], bg: [241, 236, 255] },
  ], y, text);
  y += 14;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(90, 100, 130);
  pdf.text(text('Rata generala de finalizare'), 40, y);
  drawPdfBar(pdf, y + 6, summary.completionRate);
  y += 26;
  pdf.text(
    text(`${summary.total} task-uri · ${summary.totalSubTasks} subtask-uri · ${summary.categoryRows.length} categorii · ${summary.overdueRows.length} termene depasite`),
    40,
    y,
  );
  y += 13;
  pdf.text(
    text(`Buget: venituri ${summary.budget.incomes.toFixed(2)} lei | cheltuieli ${summary.budget.expenses.toFixed(2)} lei | economie ${summary.budget.balance.toFixed(2)} lei`),
    40,
    y,
  );
  y += 24;

  heading(`1. Sumar pe categorii (${summary.categoryRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Categorie', width: 235 },
    { label: 'Total', width: 60, align: 'right' },
    { label: 'Finalizate', width: 80, align: 'right' },
    { label: 'Active', width: 60, align: 'right' },
    { label: 'Progres', width: 80, align: 'right' },
  ], summary.categoryRows.map((row) => [
    `${row.icon} ${row.name}`.trim(),
    row.total,
    row.completed,
    row.active,
    `${row.rate}%`,
  ]), y) + 18;

  heading(`2. Task-uri (detaliat) (${summary.detailRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Titlu', width: 145 },
    { label: 'Categorie', width: 85 },
    { label: 'Status', width: 60 },
    { label: 'Prioritate', width: 60 },
    { label: 'Subtask-uri', width: 55, align: 'right' },
    { label: 'Inceput', width: 110 },
  ], summary.detailRows.map((row) => [
    row.title,
    row.category,
    row.status,
    row.priority,
    `${row.subDone}/${row.subTotal}`,
    row.start ? new Date(row.start).toLocaleString('ro-RO') : '',
  ]), y) + 18;

  heading(`3. Subtask-uri (${summary.totalSubTasks})`);
  y = drawPdfTable(pdf, [
    { label: 'Task', width: 140 },
    { label: 'Subtask', width: 150 },
    { label: 'Categorie', width: 90 },
    { label: 'Status', width: 65 },
    { label: 'Detaliu', width: 70, align: 'right' },
  ], summary.subTaskRows.map((row) => [
    row.taskTitle,
    row.title,
    row.category,
    row.completed ? 'Finalizat' : 'Activ',
    row.detail,
  ]), y) + 18;

  heading(`4. Calendar (${summary.calendarRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Început', width: 140 },
    { label: 'Sfarsit', width: 140 },
    { label: 'Titlu', width: 130 },
    { label: 'Categorie', width: 75 },
    { label: 'Status', width: 60 },
  ], summary.calendarRows.map((row) => [
    row.start ? new Date(row.start).toLocaleString('ro-RO') : '',
    row.end ? new Date(row.end).toLocaleString('ro-RO') : '',
    row.title,
    row.category,
    row.completed ? 'Finalizat' : 'Activ',
  ]), y) + 18;

  heading(`5. Progres pe task (${summary.progressRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Task', width: 220 },
    { label: 'Categorie', width: 140 },
    { label: 'Aparitii', width: 55, align: 'right' },
    { label: 'Finalizate', width: 60, align: 'right' },
    { label: 'Progres', width: 40, align: 'right' },
  ], summary.progressRows.map((row) => [
    row.title,
    row.category,
    row.occurrences,
    row.completed,
    `${row.rate}%`,
  ]), y) + 18;

  // Bare de progres vizuale, pe categorii.
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(44, 62, 107);
  if (y > pageHeight - 60) { pdf.addPage(); y = 46; }
  pdf.text(text('Progres vizual pe categorii'), 40, y);
  y += 12;
  summary.categoryRows.forEach((row) => {
    if (y > pageHeight - 46) { pdf.addPage(); y = 46; }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(60, 70, 100);
    pdf.text(text(`${row.icon} ${row.name}`.trim()), 40, y + 8);
    drawPdfBar(pdf, y, row.rate, { x: 250, width: 260 });
    pdf.setFontSize(8);
    pdf.setTextColor(90, 100, 130);
    pdf.text(`${row.rate}%`, 516, y + 8);
    y += 16;
  });
  y += 12;

  heading(`6. Statistici pe zile (${summary.dayStats.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Data', width: 110 },
    { label: 'Total', width: 70, align: 'right' },
    { label: 'Finalizate', width: 85, align: 'right' },
    { label: 'Active', width: 70, align: 'right' },
    { label: 'Depasite', width: 75, align: 'right' },
    { label: 'Progres', width: 65, align: 'right' },
  ], summary.dayStats.map((row) => [
    row.date,
    row.total,
    row.completed,
    row.active,
    row.overdue,
    `${row.rate}%`,
  ]), y) + 18;

  heading(`7. Termene depasite (${summary.overdueRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Task', width: 200 },
    { label: 'Categorie', width: 120 },
    { label: 'Prioritate', width: 85 },
    { label: 'Scadenta', width: 60 },
    { label: 'Intarziere', width: 50, align: 'right' },
  ], summary.overdueRows.map((row) => [
    row.title,
    row.category,
    row.priority,
    row.dueDate ? new Date(row.dueDate).toLocaleDateString('ro-RO') : '',
    `${row.daysLate} z`,
  ]), y) + 18;

  heading(`8. Modificari (${summary.modifiedRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Task', width: 165 },
    { label: 'Categorie', width: 100 },
    { label: 'Creat', width: 125 },
    { label: 'Modificat', width: 125 },
  ], summary.modifiedRows.map((row) => [
    row.title,
    row.category,
    row.createdAt ? new Date(row.createdAt).toLocaleString('ro-RO') : '',
    row.updatedAt ? new Date(row.updatedAt).toLocaleString('ro-RO') : '',
  ]), y) + 18;

  heading('9. Buget');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(60, 70, 100);
  pdf.text(text(`Venituri ${summary.budget.incomes.toFixed(2)} lei | Cheltuieli ${summary.budget.expenses.toFixed(2)} lei | Economie ${summary.budget.balance.toFixed(2)} lei`), 40, y);
  y += 14;
  const budgetEntries = [
    ...summary.budgetEntries.incomes.map((entry) => ({ ...entry, kind: 'Venit' })),
    ...summary.budgetEntries.expenses.map((entry) => ({ ...entry, kind: 'Cheltuiala' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  y = drawPdfTable(pdf, [
    { label: 'Tip', width: 70 },
    { label: 'Descriere', width: 150 },
    { label: 'Task', width: 140 },
    { label: 'Data', width: 85 },
    { label: 'Suma', width: 70, align: 'right' },
  ], budgetEntries.map((entry) => [
    entry.kind,
    entry.label,
    entry.taskTitle,
    entry.date ? new Date(entry.date).toLocaleDateString('ro-RO') : '',
    `${Number(entry.amount).toFixed(2)} lei`,
  ]), y) + 18;

  heading(`10. Sincronizare intre conturi (${summary.sharedRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Task', width: 140 },
    { label: 'Categorie', width: 110 },
    { label: 'Vizibilitate', width: 80 },
    { label: 'Membri', width: 55, align: 'right' },
    { label: 'Partajate', width: 65, align: 'right' },
    { label: 'Status', width: 65 },
  ], summary.sharedRows.map((row) => [
    row.title,
    row.category,
    row.visibility,
    row.assigned,
    row.shared,
    row.completed ? 'Finalizat' : 'Activ',
  ]), y);

  // Numerotare pagini
  const totalPages = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(140, 150, 180);
    pdf.text(`Pagina ${page} / ${totalPages}`, pageWidth / 2, pageHeight - 24, { align: 'center' });
  }

  pdf.save('taskmanager-taskuri.pdf');
  return true;
}

export async function downloadAttachment(attachment) {
  if (!attachment?.uri) throw new Error('Atașamentul nu mai are o locație disponibilă.');
  if (Platform.OS === 'web') {
    const response = await fetch(attachment.uri);
    if (!response.ok) {
      throw new Error(`Fișierul nu a putut fi descărcat (HTTP ${response.status}).`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = attachment.name || 'fisier';
    anchor.style.position = 'fixed';
    anchor.style.left = '-10000px';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 10000);
    return;
  }
  const Sharing = require('expo-sharing');
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Partajarea fișierelor nu este disponibilă pe acest dispozitiv.');
  }
  await Sharing.shareAsync(attachment.uri, {
    mimeType: attachment.mimeType,
  });
}
