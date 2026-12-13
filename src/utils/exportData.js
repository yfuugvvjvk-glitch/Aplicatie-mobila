import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { jsPDF } from 'jspdf';

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const escapeCsv = (value) => {
  const text = String(value ?? '');
  return /[",;\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function buildTaskHtml(tasks, title = 'Raport TaskManager') {
  const rows = tasks.map((task) => `
    <tr>
      <td>${escapeHtml(task.title)}</td>
      <td>${escapeHtml(task.description)}</td>
      <td>${escapeHtml(task.priority)}</td>
      <td>${escapeHtml(task.status || (task.completed ? 'completed' : 'pending'))}</td>
      <td>${escapeHtml(task.categoryName || task.categoryId || '')}</td>
      <td>${escapeHtml(task.startsAt || '')}</td>
      <td>${escapeHtml(task.endsAt || '')}</td>
    </tr>
  `).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>body{font-family:Arial,sans-serif;color:#2C3E6B;padding:24px}h1{font-size:24px}
    table{border-collapse:collapse;width:100%}th,td{border:1px solid #CBD6F1;padding:8px;text-align:left;font-size:12px}
    th{background:#E4EAFF}</style></head><body><h1>${escapeHtml(title)}</h1>
    <table><thead><tr><th>Titlu</th><th>Descriere</th><th>Prioritate</th><th>Status</th><th>Categorie</th><th>Început</th><th>Sfârșit</th></tr></thead>
    <tbody>${rows}</tbody></table></body></html>`;
}

export function buildTaskCsv(tasks) {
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
  return [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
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

export function downloadTaskPdf(tasks, title = 'Raport TaskManager') {
  if (Platform.OS !== 'web') return false;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(title, 40, 40);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  let y = 72;
  tasks.forEach((task, index) => {
    if (y > 780) {
      pdf.addPage();
      y = 40;
    }
    const lines = pdf.splitTextToSize(
      `${index + 1}. ${task.title} | ${task.status || (task.completed ? 'Finalizat' : 'Activ')} | ${task.categoryName || ''}`,
      515,
    );
    pdf.text(lines, 40, y);
    y += lines.length * 12 + 8;
  });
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
