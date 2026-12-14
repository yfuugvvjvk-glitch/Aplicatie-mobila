import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTask } from '../context/TaskContext';
import { generateId } from '../utils/uuid';
import { extractAllBudgetEntries } from '../utils/budgetUtils';
import { DEFAULT_CATEGORIES } from '../utils/storage';

const normalize = (value) => String(value || '')
  .toLocaleLowerCase('ro-RO')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

const fmtLei = (value) => `${Number(value || 0).toFixed(2)} lei`;
const fmtDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
};

const START_OF_DAY = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

const CAPABILITIES = 'Sunt asistentul TaskManager și pot răspunde cu datele tale reale:\n'
  + '• „Ce am azi?” / „Ce taskuri am mâine?” / „Ce taskuri am în ziua de 20 decembrie?” — taskuri în ziua cerută\n'
  + '• „Arată restanțele” — taskuri depășite, nefinalizate\n'
  + '• „Ce buget am?” / „Cât am cheltuit?” — venituri, cheltuieli și economie din Buget\n'
  + '• „Progres” / „Statistici” — câte taskuri ai, finalizate, pe categorii\n'
  + '• „Categorii” — ce categorii folosești și câte taskuri ai în fiecare\n'
  + '• „Creează taskul pe data 20 decembrie de la 8:00 până la 15:00 cu numele Cumpărături” — creez taskul\n'
  + '• „...cu notificare cu 30 de minute înainte” — setez reminderul automat\n'
  + '• „Deschide buget / progres / mesaje / profil” — te duc la ecranul dorit\n\n'
  + 'Scrie întrebarea ta și îți răspund cu datele din aplicație.';

const MONTHS_RO = {
  ianuarie: 0, ian: 0,
  februarie: 1, feb: 1,
  martie: 2, mar: 2,
  aprilie: 3, apr: 3,
  mai: 4,
  iunie: 5, iun: 5,
  iulie: 6, iul: 6,
  august: 7, aug: 7,
  septembrie: 8, sept: 8, sep: 8,
  octombrie: 9, oct: 9,
  noiembrie: 10, noi: 10, nov: 10,
  decembrie: 11, dec: 11,
};

const WEEKDAYS_RO = {
  duminica: 0, luni: 1, marti: 2, miercuri: 3, joi: 4, vineri: 5, sambata: 6,
};

const NUMBER_WORDS = {
  o: 1, un: 1, unu: 1, unul: 1, doua: 2, doi: 2, trei: 3, patru: 4, cinci: 5,
  sase: 6, sapte: 7, opt: 8, noua: 9, zece: 10, douasprezece: 12,
};

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

// Recunoaște expresii de dată: azi, mâine, poimâine, zilele săptămânii,
// „20 decembrie”, „20.12.2026”, „2026-12-20”.
function extractDate(text) {
  const lower = normalize(text);
  const now = new Date();
  const base = startOfDay(now);

  const iso = lower.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    const date = new Date(year, month, day);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) return date;
  }

  const numeric = lower.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]) - 1;
    let year = numeric[3] ? Number(numeric[3]) : now.getFullYear();
    if (year < 100) year += 2000;
    const date = new Date(year, month, day);
    if (day >= 1 && day <= 31 && month >= 0 && month <= 11
      && date.getMonth() === month && date.getDate() === day) {
      if (!numeric[3] && date < base) date.setFullYear(year + 1);
      return date;
    }
  }

  const monthNames = Object.keys(MONTHS_RO).join('|');
  const named = lower.match(new RegExp(`\\b(\\d{1,2})\\s+(?:a\\s+lunii\\s+|din\\s+|de\\s+)?(${monthNames})\\b(?:\\s+(\\d{4}))?`));
  if (named) {
    const day = Number(named[1]);
    const month = MONTHS_RO[named[2]];
    const year = named[3] ? Number(named[3]) : now.getFullYear();
    if (day >= 1 && day <= 31) {
      const date = new Date(year, month, day);
      if (!named[3] && date < base) date.setFullYear(year + 1);
      return date;
    }
  }

  if (/\bpoimaine\b/.test(lower)) {
    const date = new Date(base);
    date.setDate(date.getDate() + 2);
    return date;
  }
  if (/\bmaine\b/.test(lower)) {
    const date = new Date(base);
    date.setDate(date.getDate() + 1);
    return date;
  }
  if (/\bazi\b/.test(lower) || /\bastazi\b/.test(lower)) return base;

  const weekday = lower.match(/\b(luni|marti|miercuri|joi|vineri|sambata|duminica)\b/);
  if (weekday) {
    const target = WEEKDAYS_RO[weekday[1]];
    const date = new Date(base);
    let diff = target - date.getDay();
    if (diff <= 0) diff += 7;
    date.setDate(date.getDate() + diff);
    return date;
  }

  return null;
}

// Recunoaște „cu 30 de minute înainte”, „cu 2 ore înainte”, „cu o zi înainte”.
function extractRelativeReminder(text) {
  const lower = normalize(text);
  const units = [
    { words: ['minut', 'minute', 'min'], ms: 60 * 1000 },
    { words: ['ora', 'ore', 'h'], ms: 60 * 60 * 1000 },
    { words: ['zi', 'zile'], ms: 24 * 60 * 60 * 1000 },
  ];
  const pattern = /(\d+|o|un|unu|doua|doi|trei|patru|cinci|sase|sapte|opt|noua|zece)\s*(?:de\s+)?(minut|minute|min|ora|ore|h|zi|zile)\s*(?:inainte|inaintea|mai\s+devreme)/i;
  const match = lower.match(pattern);
  if (!match) return null;
  const amount = NUMBER_WORDS[match[1]] ?? Number(match[1]);
  const unit = units.find((item) => item.words.includes(match[2]));
  if (!unit || !Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * unit.ms);
}

function localDate(day = 'azi', time = null) {
  const date = extractDate(day) || startOfDay(new Date());
  if (time) {
    const match = String(time).match(/(\d{1,2})[:.]?(\d{2})?/);
    if (match) date.setHours(Number(match[1]), Number(match[2] || 0), 0, 0);
  } else {
    date.setHours(12, 0, 0, 0);
  }
  return date;
}

function extractTimeRange(text, baseDate = null) {
  const source = normalize(text);
  const num = '(\\d{1,2}(?:[:.]?\\d{2})?)';
  const matches = source.match(new RegExp(`(?:de\\s+la\\s+|intervalul\\s+orar\\s+|ora\\s+)?${num}\\s*(?:pana\\s+la|[-–,])\\s*${num}`, 'i'))
    || source.match(new RegExp(`\\bintre\\s+${num}\\s*(?:si|sau)\\s*${num}`, 'i'));
  if (!matches) return [null, null];
  const parse = (value) => {
    const clean = value.replace('.', ':');
    const parts = clean.includes(':') ? clean.split(':') : [clean, '0'];
    const hour = Number(parts[0]);
    const minute = Number(parts[1] || 0);
    if (hour > 23 || minute > 59) return null;
    return { hour, minute };
  };
  const start = parse(matches[1]);
  const end = parse(matches[2]);
  if (!start || !end) return [null, null];
  const day = baseDate ? new Date(baseDate) : new Date();
  const startDate = new Date(day);
  startDate.setHours(start.hour, start.minute, 0, 0);
  const endDate = new Date(day);
  endDate.setHours(end.hour, end.minute, 0, 0);
  if (endDate <= startDate) endDate.setDate(endDate.getDate() + 1);
  return [startDate.toISOString(), endDate.toISOString()];
}

function cleanTaskTitle(value) {
  return String(value || '')
    .replace(/^(?:numit|denumit|cu titlul|cu numele)\s+/i, '')
    .replace(/\bpe\s+data\b.*$/i, '')
    .replace(/\bin\s+intervalul(?:\s+orar)?\b.*$/i, '')
    .replace(/\b(?:de\s+la|intre|ora)\s+\d{1,2}[:.]?\d{0,2}.*$/i, '')
    .replace(/\b(?:notificare|reminder|alarma|memento)\b.*$/i, '')
    .replace(/\bcu\s+(?:\d+|o|un|unu|doua|doi|trei|patru|cinci|sase|sapte|opt|noua|zece)\s+(?:de\s+)?(?:minut|minute|min|ora|ore|zi|zile)\s+inainte.*$/i, '')
    .replace(/\b(?:subtaskuri|activitati|include|in\s+cadrul|cu\s+subtaskuri)\b.*$/i, '')
    .replace(/\b(?:azi|maine|poimaine)\b.*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractSubTasks(text) {
  const lower = normalize(text);
  const marker = lower.match(/(?:subtaskuri|activitati|in cadrul|include|trebuie sa fac|si sa fac|si)[:\s]+(.+)/);
  if (!marker) return [];
  return marker[1]
    .replace(/\b(?:de la|pana la|azi|maine)\b.*$/g, '')
    .split(/\b(?:si|apoi|după|dupa)\b|[,;]/i)
    .map((item) => item.trim())
    .filter((item) => item.length > 1)
    .slice(0, 12)
    .map((title) => ({ id: generateId(), title, completed: false }));
}

const SUGGESTIONS = ['Ce am azi?', 'Ce taskuri am mâine?', 'Arată restanțele', 'Ce buget am?', 'Progres'];

export default function NavigationAssistant({ navigation }) {
  const {
    user,
    tasks,
    categories,
    addTask,
    getStats,
  } = useTask();
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Salut! Sunt asistentul TaskManager. Citesc datele tale reale și pot să-ți spun ce ai azi sau într-o anumită zi, ce ai restant, ce buget ai, sau să creez taskuri cu reminder.\n\nÎncearcă: „Ce am azi?”, „Ce taskuri am mâine?”, „Ce buget am?” sau „Creează taskul pe data 20 decembrie de la 8:00 până la 15:00 cu numele Cumpărături”.' },
  ]);
  const [pendingAction, setPendingAction] = useState(null);

  const stats = getStats ? getStats() : { total: tasks.length, completed: 0, active: tasks.length, overdue: 0 };

  const overdueTasks = useMemo(() => {
    const start = START_OF_DAY();
    return tasks.filter((task) => {
      if (task.completed || !task.dueDate) return false;
      const due = new Date(task.dueDate);
      due.setHours(0, 0, 0, 0);
      return due < start;
    });
  }, [tasks]);

  const upcomingTasks = useMemo(() => {
    const start = START_OF_DAY();
    const limit = new Date(start);
    limit.setDate(limit.getDate() + 7);
    return tasks
      .filter((task) => {
        if (task.completed || !task.dueDate) return false;
        const due = new Date(task.dueDate);
        return due >= start && due <= limit;
      })
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  }, [tasks]);

  const urgentTasks = useMemo(() => tasks.filter(
    (task) => !task.completed && task.priority === 'high',
  ), [tasks]);

  const completedTasks = useMemo(() => tasks.filter((task) => task.completed), [tasks]);

  const budget = useMemo(() => {
    try {
      const categoryList = [
        ...categories,
        ...DEFAULT_CATEGORIES.filter(
          (preset) => !categories.some((category) => category.id === preset.id)
        ),
      ];
      const { incomes, expenses } = extractAllBudgetEntries(tasks, categoryList);
      const sum = (items) => items.reduce((total, item) => total + Number(item.amount || 0), 0);
      const totalIncomes = sum(incomes);
      const totalExpenses = sum(expenses);
      return {
        incomes: totalIncomes,
        expenses: totalExpenses,
        balance: totalIncomes - totalExpenses,
        entries: incomes.length + expenses.length,
        incomesList: incomes,
        expensesList: expenses,
      };
    } catch {
      return { incomes: 0, expenses: 0, balance: 0, entries: 0, incomesList: [], expensesList: [] };
    }
  }, [tasks, categories]);

  const categoryStats = useMemo(() => categories.map((category) => {
    const items = tasks.filter((task) => task.categoryId === category.id);
    const done = items.filter((task) => task.completed).length;
    return {
      name: category.name,
      total: items.length,
      completed: done,
      rate: items.length ? Math.round((done / items.length) * 100) : 0,
    };
  }).filter((row) => row.total > 0), [categories, tasks]);

  const navigateTo = (route, params) => {
    navigation.navigate(route, params);
  };

  const addAssistantReply = (text) => setMessages((current) => [...current, { role: 'assistant', text }]);

  const listTasks = (items, limit = 8) => items
    .slice(0, limit)
    .map((task) => `• ${task.title}${task.dueDate ? ` (${fmtDate(task.dueDate)})` : ''}`)
    .join('\n');

  const tasksOnDate = (date) => tasks.filter((task) => {
    const reference = task.dueDate || task.startsAt;
    if (!reference) return false;
    return new Date(reference).toDateString() === date.toDateString();
  });

  const formatDayLabel = (date) => date
    .toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  // Răspunsuri construite din datele reale ale aplicației.
  const answerFromData = (normalized, rawText = '') => {
    const has = (...words) => words.some((word) => normalized.includes(word));
    const hasWord = (...words) => words.some((word) => new RegExp(`(^|[^a-z0-9])${word}([^a-z0-9]|$)`).test(normalized));

    if (hasWord('salut', 'buna', 'hei', 'hello', 'hey', 'servus', 'noroc') || normalized === 'buna') {
      const firstName = user?.name ? ` ${user.name.split(' ')[0]}` : '';
      return `Salut${firstName}! Spune-mi ce vrei să știi: „Ce am azi?”, „Ce taskuri am mâine?”, „Arată restanțele”, „Ce buget am?”, „Progres” sau „Creează task ...”.`;
    }
    if (has('multumesc', 'mersi')) {
      return 'Cu plăcere! Pot să-ți arăt progresul, restanțele sau bugetul oricând.';
    }
    if (has('ajutor', 'ce poti sa faci', 'ce stii', 'capacitat', 'help', 'cum functionezi', 'ce poti face', 'instrucituni', 'instructiuni', 'ce poti', 'cum te folosesc')) {
      return CAPABILITIES;
    }
    if (has('restant', 'intarzi', 'depasit', 'overdue', 'nepolute', 'nerealizat', 'nu am facut', 'in urma')) {
      if (!overdueTasks.length) return 'Nu ai taskuri restante. Ești la zi cu totul.';
      return `Ai ${overdueTasks.length} taskuri restante (termen depășit):\n${listTasks(overdueTasks)}`;
    }
    if (has('urgent', 'importante', 'prioritate ridicata')) {
      if (!urgentTasks.length) return 'Nu ai taskuri urgente (prioritate ridicată) active.';
      return `Ai ${urgentTasks.length} taskuri urgente nefinalizate:\n${listTasks(urgentTasks)}`;
    }
    if (has('finalizat', 'terminat', 'completat', 'gata', 'rezolvat', 'facut deja')) {
      if (!completedTasks.length) return 'Nu ai încă taskuri finalizate. Când bifezi un task, apare aici.';
      return `Ai finalizat ${completedTasks.length} taskuri din ${stats.total}. Ultimele:\n${listTasks(completedTasks)}`;
    }
    if (has('buget', 'cheltui', 'venit', 'economi', 'balanta', 'bani', 'taxe', 'factur', 'incasari', 'costuri', 'financiar')) {
      if (!budget.entries) {
        return 'Momentan nu găsesc înregistrări în Buget. Spune „deschide buget” pentru ecranul de buget, unde poți adăuga venituri și cheltuieli.';
      }
      const now = new Date();
      const inCurrentMonth = (entry) => {
        if (!entry.date) return false;
        const date = new Date(entry.date);
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      };
      const sumList = (list) => list.reduce((total, entry) => total + Number(entry.amount || 0), 0);
      const monthIncomes = budget.incomesList.filter(inCurrentMonth);
      const monthExpenses = budget.expensesList.filter(inCurrentMonth);
      const monthIncomeTotal = sumList(monthIncomes);
      const monthExpenseTotal = sumList(monthExpenses);
      const monthLine = (monthIncomes.length + monthExpenses.length)
        ? `\nLuna aceasta: venituri ${fmtLei(monthIncomeTotal)}, cheltuieli ${fmtLei(monthExpenseTotal)}, economie ${fmtLei(monthIncomeTotal - monthExpenseTotal)}.`
        : '\nLuna aceasta nu ai înregistrări în buget.';
      return `Bugetul tău (${budget.entries} înregistrări):\n• Venituri: ${fmtLei(budget.incomes)}\n• Cheltuieli: ${fmtLei(budget.expenses)}\n• Economie: ${fmtLei(budget.balance)}${monthLine}\nScrie „deschide buget” pentru detalii pe perioade.`;
    }
    if (has('saptaman', 'urmatoarele zile', 'curand', 'ce urmeaza', 'zilele urmatoare')) {
      if (!upcomingTasks.length) return 'Nu ai taskuri programate în următoarele 7 zile.';
      return `În următoarele 7 zile ai ${upcomingTasks.length} taskuri:\n${listTasks(upcomingTasks)}`;
    }
    if (has('categori', 'domenii')) {
      if (!categoryStats.length) return 'Nu ai încă taskuri în categorii. Creează un task și alege o categorie.';
      return `Progres pe categorii:\n${categoryStats
        .map((row) => `• ${row.name}: ${row.completed}/${row.total} finalizate (${row.rate}%)`)
        .join('\n')}`;
    }
    if (has('cate taskuri', 'cate am', 'progres', 'statistic', 'raport', 'rezumat', 'situatie', 'sumar')) {
      return `Situația ta: ${stats.total} taskuri în total · ${stats.completed} finalizate · ${stats.active} active · ${stats.overdue} depășite. Rată de finalizare: ${stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}%.`;
    }
    if (has('subtask')) {
      const total = tasks.reduce((sum, task) => sum + (task.subTasks || []).length, 0);
      if (!total) return 'Nu ai subtask-uri înregistrate. Poți cere „Creează task ... cu subtask-uri”.';
      return `Ai ${total} subtask-uri în total, distribuite în ${tasks.filter((task) => (task.subTasks || []).length).length} taskuri. Deschide un task pentru detalii.`;
    }
    if (has('sincroniz', 'partajat', 'cloud', 'conturi', 'echipa')) {
      const shared = tasks.filter((task) => (task.sharedWithUserIds || []).length
        || (task.assignedMemberIds || []).length
        || (task.visibility && task.visibility !== 'personal')).length;
      return `Ai ${shared} taskuri partajate sau atribuite altor conturi. Sincronizarea se face automat când ești conectat; vezi starea în Profil.`;
    }
    // Listare taskuri pentru o zi anume (azi, mâine, o dată explicită sau o zi a săptămânii).
    if (has('ce am', 'ce task', 'taskuri', 'sarcini', 'activitati', 'program', 'programul', 'ce urmeaza sa fac', 'orar')) {
      const requested = extractDate(rawText);
      const day = requested || startOfDay(new Date());
      const isToday = day.toDateString() === new Date().toDateString();
      const items = tasksOnDate(day);
      const label = isToday ? 'azi' : formatDayLabel(day);
      if (!items.length) {
        return isToday
          ? 'Nu ai niciun task cu termen azi. Poți spune „Creează task ...” ca să adaugi unul.'
          : `În ziua de ${label} nu ai niciun task programat.`;
      }
      const done = items.filter((task) => task.completed).length;
      const heading = isToday ? 'Astăzi' : `În ziua de ${label}`;
      return `${heading} ai ${items.length} taskuri (${done} finalizate, ${items.length - done} active):\n${listTasks(items)}`;
    }
    return null;
  };

  const createTaskFromText = async (text) => {
    const normalized = normalize(text);
    const baseDate = extractDate(text) || new Date();
    const [startsAt, endsAt] = extractTimeRange(text, baseDate);

    const nameMatch = text.match(/(?:cu\s+numele|cu\s+titlul|numit|denumit)\s+(.*?)(?:\s+(?:pe\s+data|de\s+la|pana\s+la|in\s+intervalul|azi|maine|mâine|notificare|reminder|alarma|subtaskuri|activitati)|$)/i);
    const titleMatch = text.match(/(?:creeaza|crează|adauga|adaugă)\s+(?:un\s+)?task(?:-ul)?(?:\s+personal)?(?:\s+pentru\s+echipa)?(?:\s+pentru\s+departament)?\s*(.*?)(?:\s+(?:pe\s+data|de\s+la|pana\s+la|in\s+intervalul|azi|maine|mâine|cu\s+numele|notificare|reminder|alarma|subtaskuri|activitati)|$)/i);
    let title = cleanTaskTitle(nameMatch?.[1] || titleMatch?.[1]);
    if (!title || title.length < 2) {
      title = cleanTaskTitle(
        text.replace(/^(?:creeaza|crează|adauga|adaugă)\s+(?:un\s+)?task(?:-ul)?(?:\s+personal)?/i, ''),
      ).slice(0, 100);
    }
    if (!title || title.length < 2) {
      setPendingAction({ kind: 'task', text, missing: 'titlu' });
      addAssistantReply('Ce titlu ar trebui să aibă task-ul?');
      return;
    }

    const reminderRequested = /(?:notificare|reminder|alarma|memento)/i.test(text);
    const exactReminderMatch = text.match(
      /(?:notificare|reminder|alarma|memento)\s+(?:la\s*)?(?:(\d{4}-\d{2}-\d{2})\s+)?(?:(azi|maine|mâine)\s+)?(?:la\s*)?(\d{1,2}[:.]\d{2})/i,
    );
    const relativeOffset = extractRelativeReminder(text);

    if (relativeOffset && !startsAt) {
      setPendingAction({ kind: 'reminder-anchor', text });
      addAssistantReply('La ce oră începe taskul? Scrie, de exemplu, „de la 8:00 până la 15:00”, ca să calculez reminderul cu X înainte.');
      return;
    }

    let reminderAt = null;
    if (exactReminderMatch) {
      const [, exactDate, relativeDate, exactTime] = exactReminderMatch;
      if (exactDate) {
        const [year, month, day] = exactDate.split('-').map(Number);
        const [hour, minute] = exactTime.replace('.', ':').split(':').map(Number);
        const date = new Date(year, month - 1, day, hour, minute, 0, 0);
        if (
          date.getFullYear() === year
          && date.getMonth() === month - 1
          && date.getDate() === day
          && hour < 24
          && minute < 60
        ) reminderAt = date.toISOString();
      } else {
        reminderAt = localDate(relativeDate || 'azi', exactTime).toISOString();
      }
    } else if (relativeOffset) {
      reminderAt = new Date(new Date(startsAt).getTime() - relativeOffset).toISOString();
    }

    if (reminderRequested && !reminderAt) {
      setPendingAction({ kind: 'reminder-time', text });
      addAssistantReply('Nu am găsit momentul notificării. Scrie „la 14:30”, „azi la 14:30” sau „cu 30 de minute înainte”.');
      return;
    }
    if (reminderAt && new Date(reminderAt) <= new Date()) {
      addAssistantReply('Momentul notificării trebuie să fie în viitor. Verifică data sau ora și încearcă din nou.');
      return;
    }

    const subTasks = extractSubTasks(text);
    const dueDate = baseDate.toISOString();
    const category = categories.find((item) => item.id === '10')
      || categories.find((item) => normalize(item.name).includes('conturi'))
      || categories.find((item) => normalize(item.name).includes('personal'))
      || categories[0];
    const dailyReminderTime = reminderAt
      ? `${String(new Date(reminderAt).getHours()).padStart(2, '0')}:${String(new Date(reminderAt).getMinutes()).padStart(2, '0')}`
      : '18:00';
    const taskData = {
      id: generateId(),
      title,
      description: subTasks.length
        ? `Activități incluse: ${subTasks.map((item) => item.title).join(', ')}`
        : 'Task creat prin asistentul de navigare.',
      priority: normalized.includes('ridicat') || normalized.includes('urgent') ? 'high'
        : normalized.includes('scazut') ? 'low' : 'medium',
      categoryId: category?.id || null,
      dueDate,
      startsAt,
      endsAt,
      hasReminder: Boolean(reminderAt),
      reminderAt,
      dailyReminderEnabled: true,
      dailyReminderTime,
      domainDetails: {
        notificationMethods: ['device'],
        dailyReminderTime,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      },
      reminderRecurrence: 'none',
      taskRecurrence: 'none',
      taskRecurrenceInterval: 1,
      subTasks,
      attachments: [],
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    await addTask(taskData);

    const parts = [`Am creat taskul „${title}”`];
    if (extractDate(text)) parts.push(`pe ${formatDayLabel(baseDate)}`);
    if (startsAt && endsAt) {
      const timeLabel = (value) => new Date(value).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
      parts.push(`în intervalul ${timeLabel(startsAt)}–${timeLabel(endsAt)}`);
    }
    if (subTasks.length) parts.push(`cu ${subTasks.length} subtaskuri`);
    if (reminderAt) {
      parts.push(`cu notificare la ${new Date(reminderAt).toLocaleString('ro-RO', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`);
    }
    addAssistantReply(`${parts.join(' ')}. Îl găsești în lista de taskuri; pentru trimitere deschide taskul și alege „Cui trimitem?”.`);
  };

  const submitText = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text) return;
    setMessages((current) => [...current, { role: 'user', text }]);
    setDraft('');
    const normalized = normalize(text);

    if (pendingAction?.kind === 'task') {
      await createTaskFromText(`Creează task ${text}`);
      setPendingAction(null);
      return;
    }

    if (pendingAction?.kind === 'reminder-time') {
      const taskText = pendingAction.text;
      setPendingAction(null);
      await createTaskFromText(`${taskText} notificare la ${text}`);
      return;
    }

    if (pendingAction?.kind === 'reminder-anchor') {
      const taskText = pendingAction.text;
      setPendingAction(null);
      await createTaskFromText(`${taskText} ${text}`);
      return;
    }

    const wantsCreate = /\b(?:creeaza|creaza|adauga|adaug|fa|fami|programeaza|pune)\b/.test(normalized)
      && /\b(?:task|taskul|taskuri|sarcina|memento|reminder|alarma)\b/.test(normalized);

    try {
      if (normalized.includes('deschide') || normalized.startsWith('du ') || normalized.startsWith('merg')
        || normalized.includes('navigheaza') || normalized.includes('arata-mi ecranul')) {
        if (normalized.includes('profil')) {
          navigateTo('ProfileTab');
          addAssistantReply('Am deschis meniul Profil.');
          return;
        }
        if (normalized.includes('progres')) {
          navigateTo('Progress');
          addAssistantReply('Am deschis meniul Progres.');
          return;
        }
        if (normalized.includes('buget') || normalized.includes('venit') || normalized.includes('cheltuieli')) {
          navigateTo('Budget');
          addAssistantReply('Am deschis ecranul Buget cu venituri, cheltuieli, economie și graficul comparativ.');
          return;
        }
        if (normalized.includes('categorie')) {
          navigateTo('Categories');
          addAssistantReply('Am deschis meniul Categorii.');
          return;
        }
        if (normalized.includes('mesaj') || normalized.includes('echipa') || normalized.includes('departament')) {
          navigateTo('Messaging');
          addAssistantReply('Am deschis Mesaje. Aici poți alege destinatarii și atașa un task sau subtask.');
          return;
        }
        navigateTo('Home');
        addAssistantReply('Am deschis meniul Task-uri.');
        return;
      }

      if (wantsCreate) {
        await createTaskFromText(text);
        return;
      }

      const dataAnswer = answerFromData(normalized, text);
      if (dataAnswer) {
        addAssistantReply(dataAnswer);
        return;
      }

      if (normalized.includes('trimite') && normalized.includes('mesaj')) {
        navigateTo('Messaging');
        addAssistantReply('Am deschis Mesaje. Aici poți alege destinatarii și atașa un task sau subtask.');
        return;
      }

      if (normalized.includes('cum') && normalized.includes('poza')) {
        addAssistantReply('Deschide taskul, apasă Editează și folosește „Adaugă poze” sau „Adaugă fișiere”.');
        return;
      }

      addAssistantReply('Nu am înțeles exact, dar te pot ajuta cu datele tale. Încearcă:\n• „Ce am azi?” / „Ce taskuri am mâine?”\n• „Ce taskuri am în ziua de 20 decembrie?”\n• „Arată restanțele”\n• „Ce buget am?” / „Cât am cheltuit?”\n• „Progres” / „Categorii”\n• „Creează taskul pe data 20 decembrie de la 8:00 până la 15:00 cu numele Cumpărături”\n• „Deschide buget / progres / mesaje / profil”\nSau scrie „ajutor” ca să vezi tot ce pot face.');
    } catch (error) {
      addAssistantReply(error.message || 'Nu am înțeles exact, dar te pot ajuta cu datele tale. Scrie „ajutor” ca să vezi ce pot face.');
    }
  };

  const handleSend = () => submitText(draft);

  return (
    <>
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Deschide asistentul de navigare"
      >
        <Text style={styles.fabText}>🤖</Text>
      </TouchableOpacity>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => setVisible(false)}>
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>Asistent TaskManager</Text>
                <Text style={styles.subtitle}>Întreabă, creează și navighează</Text>
              </View>
              <TouchableOpacity onPress={() => setVisible(false)} accessibilityRole="button">
                <Text style={styles.close}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.messages} contentContainerStyle={styles.messagesContent}>
              {messages.map((message, index) => (
                <View
                  key={`${message.role}-${index}`}
                  style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}
                >
                  <Text style={[styles.bubbleText, message.role === 'user' && styles.userBubbleText]}>
                    {message.text}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.suggestions}
              contentContainerStyle={styles.suggestionsContent}
            >
              {SUGGESTIONS.map((suggestion) => (
                <TouchableOpacity
                  key={suggestion}
                  style={styles.chip}
                  onPress={() => submitText(suggestion)}
                  accessibilityRole="button"
                >
                  <Text style={styles.chipText}>{suggestion}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={styles.composer}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Ex: Ce am mâine? / Creează taskul pe data 20 decembrie de la 8:00 până la 15:00 cu numele Cumpărături"
                multiline
                maxLength={1000}
                onSubmitEditing={Platform.OS === 'web' ? undefined : handleSend}
              />
              <TouchableOpacity style={styles.send} onPress={handleSend} accessibilityRole="button">
                <Text style={styles.sendText}>Trimite</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 82,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#4A6CF7',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 8,
  },
  fabText: { fontSize: 25 },
  backdrop: { flex: 1, backgroundColor: 'rgba(24,35,66,0.35)', justifyContent: 'flex-end', alignItems: 'flex-end' },
  panel: {
    width: '92%',
    maxWidth: 520,
    height: '82%',
    backgroundColor: '#F7F9FF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { color: '#2C3E6B', fontSize: 18, fontWeight: '800' },
  subtitle: { color: '#7B8AB8', fontSize: 12, marginTop: 2 },
  close: { color: '#627397', fontSize: 20, padding: 8 },
  messages: { flex: 1 },
  messagesContent: { gap: 8, paddingVertical: 8 },
  bubble: { maxWidth: '88%', borderRadius: 14, padding: 12 },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: '#E8EEFF' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#4A6CF7' },
  bubbleText: { color: '#425FBD', fontSize: 13, lineHeight: 19 },
  userBubbleText: { color: '#fff' },
  suggestions: { flexGrow: 0, marginTop: 6 },
  suggestionsContent: { gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#C9D4F5',
  },
  chipText: { color: '#425FBD', fontSize: 12, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D0D8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  send: { backgroundColor: '#4A6CF7', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14 },
  sendText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
