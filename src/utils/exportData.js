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
  };
}

export function buildTaskHtml(tasks, title = 'Raport TaskManager', categories = []) {
  const summary = buildExportSummary(tasks, categories);
  const generatedAt = new Date().toLocaleString('ro-RO');
  const categoryRows = summary.categoryRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.icon)} ${escapeHtml(row.name)}</td>
      <td>${row.total}</td>
      <td>${row.completed}</td>
      <td>${row.active}</td>
      <td>${row.rate}%</td>
    </tr>
  `).join('');
  const fmt = (value) => (value ? new Date(value).toLocaleString('ro-RO') : '');
  const rows = tasks.map((task) => `
    <tr>
      <td>${escapeHtml(task.title)}</td>
      <td>${escapeHtml(task.description)}</td>
      <td>${escapeHtml(task.priority)}</td>
      <td>${task.completed ? 'Finalizat' : escapeHtml(task.status || 'Activ')}</td>
      <td>${escapeHtml(task.categoryName || task.categoryId || '')}</td>
      <td>${escapeHtml(fmt(task.startsAt))}</td>
      <td>${escapeHtml(fmt(task.endsAt))}</td>
      <td>${(task.subTasks || []).length}</td>
      <td>${task.hasReminder || task.dailyReminderEnabled ? 'Da' : 'Nu'}</td>
    </tr>
  `).join('');
  const calendarRows = summary.calendarRows.map((row) => `
    <tr>
      <td>${escapeHtml(fmt(row.start))}</td>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${row.completed ? 'Finalizat' : 'Activ'}</td>
      <td>${escapeHtml(row.recurrence)}</td>
    </tr>
  `).join('');
  const progressRows = summary.progressRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${row.occurrences}</td>
      <td>${row.completed}</td>
      <td>${row.rate}%</td>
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
      <td>${row.assigned}</td>
      <td>${row.shared}</td>
      <td>${row.completed ? 'Finalizat' : 'Activ'}</td>
    </tr>
  `).join('');
  const subTaskRows = summary.subTaskRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.taskTitle)}</td>
      <td>${escapeHtml(row.title)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td>${row.completed ? 'Finalizat' : 'Activ'}</td>
      <td>${escapeHtml(row.detail)}</td>
    </tr>
  `).join('');
  const allBudgetEntries = [
    ...summary.budgetEntries.incomes.map((entry) => ({ ...entry, kind: 'Venit' })),
    ...summary.budgetEntries.expenses.map((entry) => ({ ...entry, kind: 'Cheltuială' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  const budgetRows = allBudgetEntries.map((entry) => `
    <tr>
      <td>${escapeHtml(entry.kind)}</td>
      <td>${escapeHtml(entry.label)}</td>
      <td>${escapeHtml(entry.taskTitle)}</td>
      <td>${escapeHtml(fmt(entry.date))}</td>
      <td>${entry.kind === 'Venit' ? '+' : '-'}${Number(entry.amount).toFixed(2)} lei</td>
    </tr>
  `).join('');
  return `<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
    <style>@page{size:A4;margin:1.6cm}body{font-family:Arial,sans-serif;color:#2C3E6B;padding:24px}h1{font-size:26px;margin-bottom:2px}
    h2{font-size:17px;margin-top:24px;border-bottom:2px solid #4A6CF7;padding-bottom:4px}
    table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border:1px solid #CBD6F1;padding:8px;text-align:left;font-size:12px;vertical-align:top}
    th{background:#E4EAFF}
    .summary{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}
    .card{border:1px solid #CBD6F1;border-radius:10px;padding:10px 16px;min-width:110px}
    .card b{display:block;font-size:20px}
    .muted{color:#7B8AB8;font-size:12px}
    .cover{border:2px solid #4A6CF7;border-radius:14px;padding:24px;text-align:center}
    .brk{page-break-before:always}
    @media print{body{padding:0}.brk{page-break-before:always}}</style></head><body>
    <div class="cover">
      <h1>${escapeHtml(title)}</h1>
      <p class="muted">Raport complet de activitate · generat la ${escapeHtml(generatedAt)}</p>
      <p class="muted">${summary.total} task-uri · ${summary.totalSubTasks} subtask-uri · ${summary.categoryRows.length} categorii</p>
      <div class="summary" style="justify-content:center">
        <div class="card"><b>${summary.total}</b>Total</div>
        <div class="card"><b>${summary.completed}</b>Finalizate</div>
        <div class="card"><b>${summary.active}</b>Active</div>
        <div class="card"><b>${summary.overdue}</b>Depășite</div>
        <div class="card"><b>${summary.completionRate}%</b>Rată finalizare</div>
      </div>
      <p class="muted">Buget: venituri ${summary.budget.incomes.toFixed(2)} lei · cheltuieli ${summary.budget.expenses.toFixed(2)} lei · economie ${summary.budget.balance.toFixed(2)} lei</p>
    </div>
    <h2>1. Sumar pe categorii (${summary.categoryRows.length})</h2>
    <table><thead><tr><th>Categorie</th><th>Total</th><th>Finalizate</th><th>Active</th><th>Progres</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="5">Nicio categorie definită.</td></tr>'}</tbody></table>
    <h2>2. Subtask-uri (${summary.totalSubTasks})</h2>
    <table><thead><tr><th>Task</th><th>Subtask / activitate</th><th>Categorie</th><th>Status</th><th>Detaliu</th></tr></thead>
    <tbody>${subTaskRows || '<tr><td colspan="5">Niciun subtask înregistrat.</td></tr>'}</tbody></table>
    <h2 class="brk">3. Calendar (programare task-uri) (${summary.calendarRows.length})</h2>
    <table><thead><tr><th>Început</th><th>Titlu</th><th>Categorie</th><th>Status</th><th>Recurență</th></tr></thead>
    <tbody>${calendarRows || '<tr><td colspan="5">Nicio activitate programată.</td></tr>'}</tbody></table>
    <h2>4. Progres pe task (fără serii duplicate) (${summary.progressRows.length})</h2>
    <table><thead><tr><th>Task</th><th>Categorie</th><th>Apariții</th><th>Finalizate</th><th>Progres</th></tr></thead>
    <tbody>${progressRows || '<tr><td colspan="5">Niciun task.</td></tr>'}</tbody></table>
    <h2>5. Modificări (task-uri actualizate după creare) (${summary.modifiedRows.length})</h2>
    <table><thead><tr><th>Task</th><th>Categorie</th><th>Creat</th><th>Ultima modificare</th></tr></thead>
    <tbody>${modifiedRows || '<tr><td colspan="4">Nicio modificare înregistrată.</td></tr>'}</tbody></table>
    <h2>6. Buget</h2>
    <p>Venituri: <b>${summary.budget.incomes.toFixed(2)} lei</b> · Cheltuieli: <b>${summary.budget.expenses.toFixed(2)} lei</b> · Economie: <b>${summary.budget.balance.toFixed(2)} lei</b></p>
    <table><thead><tr><th>Tip</th><th>Descriere</th><th>Task</th><th>Data</th><th>Sumă</th></tr></thead>
    <tbody>${budgetRows || '<tr><td colspan="5">Nicio înregistrare bugetară.</td></tr>'}</tbody></table>
    <h2>7. Sincronizare între conturi (${summary.sharedRows.length})</h2>
    <table><thead><tr><th>Task</th><th>Categorie</th><th>Vizibilitate</th><th>Membri atribuiți</th><th>Conturi partajate</th><th>Status</th></tr></thead>
    <tbody>${sharedRows || '<tr><td colspan="6">Niciun task partajat.</td></tr>'}</tbody></table>
    <h2 class="brk">8. Task-uri (${tasks.length})</h2>
    <table><thead><tr><th>Titlu</th><th>Descriere</th><th>Prioritate</th><th>Status</th><th>Categorie</th><th>Început</th><th>Sfârșit</th><th>Subtasks</th><th>Reminder</th></tr></thead>
    <tbody>${rows}</tbody></table></body></html>`;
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
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  pdf.setTextColor(44, 62, 107);
  pdf.text(text(title), 40, y + 4);
  y += 26;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(90, 100, 130);
  pdf.text(text(`Raport complet de activitate · generat la ${new Date().toLocaleString('ro-RO')}`), 40, y);
  y += 14;
  pdf.text(text(`${summary.total} task-uri · ${summary.totalSubTasks} subtask-uri · ${summary.categoryRows.length} categorii`), 40, y);
  y += 14;
  pdf.text(text(`Total ${summary.total} | Finalizate ${summary.completed} | Active ${summary.active} | Depasite ${summary.overdue} | Progres ${summary.completionRate}%`), 40, y);
  y += 14;
  pdf.text(text(`Buget: venituri ${summary.budget.incomes.toFixed(2)} lei | cheltuieli ${summary.budget.expenses.toFixed(2)} lei | economie ${summary.budget.balance.toFixed(2)} lei`), 40, y);
  y += 22;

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

  heading(`2. Subtask-uri (${summary.totalSubTasks})`);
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

  heading(`3. Calendar (${summary.calendarRows.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Început', width: 140 },
    { label: 'Titlu', width: 160 },
    { label: 'Categorie', width: 90 },
    { label: 'Status', width: 65 },
    { label: 'Recurenta', width: 60 },
  ], summary.calendarRows.map((row) => [
    row.start ? new Date(row.start).toLocaleString('ro-RO') : '',
    row.title,
    row.category,
    row.completed ? 'Finalizat' : 'Activ',
    row.recurrence,
  ]), y) + 18;

  heading(`4. Progres pe task (${summary.progressRows.length})`);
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

  heading(`5. Modificari (${summary.modifiedRows.length})`);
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

  heading('6. Buget');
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

  heading(`7. Sincronizare intre conturi (${summary.sharedRows.length})`);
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
  ]), y) + 18;

  heading(`8. Task-uri (${tasks.length})`);
  y = drawPdfTable(pdf, [
    { label: 'Titlu', width: 150 },
    { label: 'Categorie', width: 85 },
    { label: 'Status', width: 60 },
    { label: 'Prioritate', width: 60 },
    { label: 'Subtasks', width: 50, align: 'right' },
    { label: 'Inceput', width: 110 },
  ], tasks.map((task) => [
    task.title,
    task.categoryName || task.categoryId || '',
    task.completed ? 'Finalizat' : 'Activ',
    task.priority || '',
    (task.subTasks || []).length,
    task.startsAt ? new Date(task.startsAt).toLocaleString('ro-RO') : '',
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
