/**
 * Ecranul de Progres
 * Structură: Statistici → Categorii → Perioadă → Căutare/Filtrare → Task-uri → Subtask-uri → Linie progres + Concluzie
 * Categoria Buget: afișează grafic Venituri/Cheltuieli/Economii
 */
import React, { useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  calcBudgetSummary,
  extractBudgetEntries,
  filterByPeriod,
  formatCurrency,
} from '../utils/budgetUtils';
import { extractAllFinancialEntries } from '../utils/categoryDefinitions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTask } from '../context/TaskContext';

// ─── Constante ────────────────────────────────────────────────────────────────
const PERIOD_OPTIONS = [
  { key: '7', label: '7 zile' },
  { key: '30', label: '30 zile' },
  { key: '90', label: '3 luni' },
  { key: '180', label: '6 luni' },
  { key: '365', label: '1 an' },
  { key: 'all', label: 'Tot' },
];

const SORT_OPTIONS = [
  { key: 'date_desc', label: 'Cele mai recente' },
  { key: 'date_asc', label: 'Cele mai vechi' },
  { key: 'title_az', label: 'Titlu A→Z' },
  { key: 'completion', label: 'Finalizate primele' },
];

const PROGRESS_PAGE_SIZE = 20;

// ─── Utilitare ────────────────────────────────────────────────────────────────
function normalize(value) {
  return String(value || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Elimină sufixele numerice și prefixele de serie din titluri
// ex: "Antrenament forță · seria 1" → "Antrenament forță"
// ex: "Rutina dimineții · seria 4" → "Rutina dimineții"
function normalizeTitle(title) {
  return String(title || '')
    // "· seria 1", "- seria 4", "· exemplul 2"
    .replace(/\s*[·\-–—]\s*(seria|exemplul|nr\.?|apariția|repetarea|varianta|serie|instanta|instanța)\s*\d*\s*$/i, '')
    // " seria 1" la final
    .replace(/\s+(seria|serie|nr\.?)\s+\d+\s*$/i, '')
    // "(repetarea 3)" sau "(3)"
    .replace(/\s*\(\s*(repetarea|seria|nr\.?)?\s*\d+\s*\)\s*$/i, '')
    // număr pur la final precedat de spațiu: "Task 5" → "Task"
    .replace(/\s+\d+\s*$/, '')
    .trim();
}
function formatDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('ro-RO', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function isInPeriod(isoString, periodDays) {
  if (!isoString) return false;
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return false;
  if (periodDays === 'all') return true;
  const days = Number(periodDays);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  cutoff.setHours(0, 0, 0, 0);
  return date >= cutoff;
}

function getTaskDate(task) {
  return task.completedAt || task.startsAt || task.dueDate || task.createdAt;
}

function getSubTaskDate(subTask, task) {
  return subTask.completedAt || subTask.startsAt || task.startsAt || task.dueDate || task.createdAt;
}

// ─── Linie de progres ─────────────────────────────────────────────────────────
function buildProgressConclusion(occurrences) {
  if (!occurrences || occurrences.length === 0) return 'Nicio apariție în perioada selectată.';
  if (occurrences.length === 1) {
    const o = occurrences[0];
    return `O singură apariție pe ${formatDate(getTaskDate(o))}. ${o.completed ? 'Finalizată ✅' : 'Nefinalizată ⏳'}.`;
  }

  const sorted = [...occurrences].sort((a, b) => new Date(getTaskDate(a)) - new Date(getTaskDate(b)));
  const completed = sorted.filter((o) => o.completed).length;
  const total = sorted.length;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const lines = [
    `${total} apariții între ${formatDate(getTaskDate(first))} și ${formatDate(getTaskDate(last))}.`,
    `Finalizate: ${completed}/${total} (${Math.round(completed / total * 100)}%).`,
  ];

  // Comparație metrici dacă există
  const metricKeys = new Set();
  sorted.forEach((o) => {
    Object.keys(o.metricValues || {}).forEach((k) => metricKeys.add(k));
  });

  metricKeys.forEach((key) => {
    const values = sorted
      .map((o) => ({ date: getTaskDate(o), val: Number(o.metricValues?.[key]) }))
      .filter((x) => !isNaN(x.val) && x.val > 0);
    if (values.length < 2) return;
    const diff = values[values.length - 1].val - values[0].val;
    if (diff === 0) return;
    const label = key.replace(/_/g, ' ');
    lines.push(`${label}: ${diff > 0 ? '+' : ''}${diff.toFixed(1)} față de prima apariție.`);
  });

  return lines.join(' ');
}

// ─── Componentă linie progres — grafic orizontal cu urcare/coborâre ──────────
function ProgressLine({ occurrences, color, onDotPress }) {
  const conclusion = buildProgressConclusion(occurrences);
  const sorted = [...occurrences].sort((a, b) => new Date(getTaskDate(a)) - new Date(getTaskDate(b)));

  // Calculăm înălțimea fiecărui punct pentru graficul de urcare/coborâre
  // Bazat pe numărul de metrici completate sau simplu pe starea finalizat/nefinalizat
  const DOT_AREA_HEIGHT = 80;
  const DOT_SIZE = 16;
  const DOT_MIN_Y = 10;
  const DOT_MAX_Y = DOT_AREA_HEIGHT - DOT_SIZE - DOT_MIN_Y;

  const getMetricValue = (o) => {
    const vals = Object.values(o.metricValues || {}).filter((v) => typeof v === 'number' && v > 0);
    if (vals.length > 0) return vals.reduce((a, b) => a + b, 0);
    return o.completed ? 1 : 0;
  };

  const metricValues = sorted.map(getMetricValue);
  const maxVal = Math.max(...metricValues, 1);
  const minVal = Math.min(...metricValues, 0);
  const range = maxVal - minVal || 1;

  const getDotY = (val) => {
    // Valori mai mari = mai sus (y mai mic)
    const normalized = (val - minVal) / range;
    return DOT_MAX_Y - Math.round(normalized * (DOT_MAX_Y - DOT_MIN_Y));
  };

  const DOT_SPACING = 72;
  const totalWidth = Math.max(sorted.length * DOT_SPACING + 20, 300);

  return (
    <View style={[styles.progressLine, { borderLeftColor: color || '#4A6CF7' }]}>
      {/* Grafic orizontal cu urcare/coborâre */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ width: totalWidth, height: DOT_AREA_HEIGHT + 50, position: 'relative' }}>
          {/* Linii de conectare între puncte */}
          {sorted.slice(0, -1).map((o, i) => {
            const y1 = getDotY(metricValues[i]) + DOT_SIZE / 2;
            const y2 = getDotY(metricValues[i + 1]) + DOT_SIZE / 2;
            const x1 = i * DOT_SPACING + DOT_SIZE / 2 + 10;
            const x2 = (i + 1) * DOT_SPACING + DOT_SIZE / 2 + 10;
            const lineAngle = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
            const lineLength = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
            return (
              <View
                key={`line-${i}`}
                style={{
                  position: 'absolute',
                  left: x1,
                  top: y1,
                  width: lineLength,
                  height: 2,
                  backgroundColor: (color || '#4A6CF7') + '60',
                  transform: [{ rotate: `${lineAngle}deg` }],
                  transformOrigin: '0 50%',
                }}
              />
            );
          })}

          {/* Puncte clicabile */}
          {sorted.map((o, i) => {
            const isCompleted = !!o.completed;
            // Verde = finalizat, Roșu = nefinalizat
            const dotColor = isCompleted ? '#27AE60' : '#E74C3C';
            const dotY = getDotY(metricValues[i]);
            const dotX = i * DOT_SPACING + 10;

            return (
              <TouchableOpacity
                key={o.id || i}
                style={{
                  position: 'absolute',
                  left: dotX,
                  top: dotY,
                  alignItems: 'center',
                  width: DOT_SIZE + 40,
                  marginLeft: -20,
                }}
                onPress={() => onDotPress && onDotPress(o)}
                accessibilityRole="button"
                accessibilityLabel={`${isCompleted ? 'Finalizat' : 'Nefinalizat'} - ${formatDate(getTaskDate(o))}`}
              >
                {/* Bulina principală */}
                <View style={{
                  width: DOT_SIZE,
                  height: DOT_SIZE,
                  borderRadius: DOT_SIZE / 2,
                  backgroundColor: dotColor,
                  borderWidth: 2,
                  borderColor: isCompleted ? '#1E8449' : '#C0392B',
                  shadowColor: dotColor,
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.4,
                  shadowRadius: 3,
                  elevation: 3,
                }} />
                {/* Data */}
                <Text style={{ fontSize: 10, color: '#7B8AB8', marginTop: 4, textAlign: 'center' }} numberOfLines={1}>
                  {new Date(getTaskDate(o)).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}
                </Text>
                {/* Sursa cross-task */}
                {o.taskTitle && o.taskTitle !== o.title && (
                  <Text style={{ fontSize: 9, color: '#4A6CF7', textAlign: 'center' }} numberOfLines={1}>
                    📋 {normalizeTitle(o.taskTitle)}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Legendă */}
      <View style={{ flexDirection: 'row', gap: 16, marginBottom: 8, marginLeft: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#27AE60' }} />
          <Text style={{ fontSize: 11, color: '#5A6A9A' }}>Finalizat</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#E74C3C' }} />
          <Text style={{ fontSize: 11, color: '#5A6A9A' }}>Nefinalizat</Text>
        </View>
        <Text style={{ fontSize: 11, color: '#9BA8C0' }}>· Apasă o bulină pentru a deschide task-ul</Text>
      </View>

      {/* Concluzie */}
      <View style={styles.conclusionBox}>
        <Text style={styles.conclusionLabel}>💡 Concluzie</Text>
        <Text style={styles.conclusionText}>{conclusion}</Text>
      </View>
    </View>
  );
}

// ─── Componentă subtask row ───────────────────────────────────────────────────
function SubTaskRow({ subTask, task, occurrences, color, period, navigation }) {
  const [expanded, setExpanded] = useState(false);

  const inPeriod = occurrences.filter((o) => isInPeriod(getTaskDate(o), period));
  const normalizedTitle = normalizeTitle(subTask.title);

  const handleDotPress = (occurrence) => {
    // Navighează la task-ul din care face parte apariția
    const taskId = occurrence.parentTask?.id || occurrence.id || task.id;
    if (navigation && taskId) {
      navigation.navigate('Home', { screen: 'TaskDetail', params: { taskId } });
    }
  };

  return (
    <View style={styles.subTaskRow}>
      <TouchableOpacity
        style={styles.subTaskHeader}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
      >
        <Text style={styles.subTaskIcon}>{expanded ? '▼' : '▶'}</Text>
        <View style={[styles.subTaskDot, { backgroundColor: subTask.completed ? color : '#D0D8F0' }]} />
        <Text style={styles.subTaskTitle} numberOfLines={1}>{normalizedTitle}</Text>
        <Text style={styles.subTaskCount}>{inPeriod.length} apariții</Text>
        <Text style={styles.subTaskStatus}>{subTask.completed ? '✅' : '⏳'}</Text>
      </TouchableOpacity>
      {expanded && inPeriod.length > 0 && (
        <ProgressLine occurrences={inPeriod} color={color} onDotPress={handleDotPress} />
      )}
      {expanded && inPeriod.length === 0 && (
        <Text style={styles.noDataText}>Nicio apariție în această perioadă.</Text>
      )}
    </View>
  );
}

// ─── Componentă grafic Buget ──────────────────────────────────────────────────
function BudgetView({ tasks, categories, period }) {
  const { incomes, expenses } = useMemo(
    () => extractAllFinancialEntries(tasks, categories),
    [tasks, categories]
  );
  const filteredIncomes = useMemo(() => filterByPeriod(incomes, period), [incomes, period]);
  const filteredExpenses = useMemo(() => filterByPeriod(expenses, period), [expenses, period]);
  const { totalIncome, totalExpense, savings } = calcBudgetSummary(filteredIncomes, filteredExpenses);

  const max = Math.max(totalIncome, totalExpense, 1);
  const incomeW = Math.round((totalIncome / max) * 100);
  const expenseW = Math.round((totalExpense / max) * 100);

  const conclusion = useMemo(() => {
    if (filteredIncomes.length === 0 && filteredExpenses.length === 0) {
      return 'Nicio tranzacție în această perioadă. Adaugă task-uri cu subtask-uri Venituri sau Cheltuieli.';
    }
    const savingsText = savings >= 0
      ? `ai economisit ${formatCurrency(savings)}`
      : `ai cheltuit mai mult cu ${formatCurrency(Math.abs(savings))}`;
    return `Ai încasat ${formatCurrency(totalIncome)}, ai cheltuit ${formatCurrency(totalExpense)} și ${savingsText}.`;
  }, [filteredIncomes, filteredExpenses, totalIncome, totalExpense, savings]);

  return (
    <View style={budgetStyles.container}>
      {/* Carduri sumar */}
      <View style={budgetStyles.summaryRow}>
        <View style={[budgetStyles.card, { borderTopColor: '#27AE60' }]}>
          <Text style={budgetStyles.cardIcon}>💰</Text>
          <Text style={[budgetStyles.cardValue, { color: '#27AE60' }]}>{formatCurrency(totalIncome)}</Text>
          <Text style={budgetStyles.cardLabel}>Venituri</Text>
        </View>
        <View style={[budgetStyles.card, { borderTopColor: '#E74C3C' }]}>
          <Text style={budgetStyles.cardIcon}>💸</Text>
          <Text style={[budgetStyles.cardValue, { color: '#E74C3C' }]}>{formatCurrency(totalExpense)}</Text>
          <Text style={budgetStyles.cardLabel}>Cheltuieli</Text>
        </View>
        <View style={[budgetStyles.card, { borderTopColor: savings >= 0 ? '#4A6CF7' : '#F5A623' }]}>
          <Text style={budgetStyles.cardIcon}>{savings >= 0 ? '📈' : '📉'}</Text>
          <Text style={[budgetStyles.cardValue, { color: savings >= 0 ? '#4A6CF7' : '#F5A623' }]}>
            {savings >= 0 ? '+' : ''}{formatCurrency(savings)}
          </Text>
          <Text style={budgetStyles.cardLabel}>Economie</Text>
        </View>
      </View>

      {/* Grafic bare */}
      <View style={budgetStyles.chartBox}>
        <Text style={budgetStyles.chartTitle}>📊 Grafic comparativ</Text>
        <View style={budgetStyles.barRow}>
          <Text style={budgetStyles.barLabel}>Venituri</Text>
          <View style={budgetStyles.barBg}>
            <View style={[budgetStyles.bar, { flex: incomeW / 100, backgroundColor: '#27AE60' }]} />
          </View>
          <Text style={[budgetStyles.barValue, { color: '#27AE60' }]}>{formatCurrency(totalIncome)}</Text>
        </View>
        <View style={budgetStyles.barRow}>
          <Text style={budgetStyles.barLabel}>Cheltuieli</Text>
          <View style={budgetStyles.barBg}>
            <View style={[budgetStyles.bar, { flex: expenseW / 100, backgroundColor: '#E74C3C' }]} />
          </View>
          <Text style={[budgetStyles.barValue, { color: '#E74C3C' }]}>{formatCurrency(totalExpense)}</Text>
        </View>
      </View>

      {/* Concluzie */}
      <View style={budgetStyles.conclusionBox}>
        <Text style={budgetStyles.conclusionLabel}>💡 Concluzie</Text>
        <Text style={budgetStyles.conclusionText}>{conclusion}</Text>
      </View>

      {/* Lista tranzacții */}
      {filteredIncomes.length > 0 && (
        <>
          <Text style={budgetStyles.listTitle}>💰 Venituri ({filteredIncomes.length})</Text>
          {filteredIncomes.map((e) => (
            <View key={e.id} style={[budgetStyles.txRow, { borderLeftColor: '#27AE60' }]}>
              <Text style={budgetStyles.txLabel}>{e.label}</Text>
              <Text style={[budgetStyles.txAmount, { color: '#27AE60' }]}>+{formatCurrency(e.amount)}</Text>
            </View>
          ))}
        </>
      )}
      {filteredExpenses.length > 0 && (
        <>
          <Text style={budgetStyles.listTitle}>💸 Cheltuieli ({filteredExpenses.length})</Text>
          {filteredExpenses.map((e) => (
            <View key={e.id} style={[budgetStyles.txRow, { borderLeftColor: '#E74C3C' }]}>
              <Text style={budgetStyles.txLabel}>{e.label}</Text>
              <Text style={[budgetStyles.txAmount, { color: '#E74C3C' }]}>-{formatCurrency(e.amount)}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const budgetStyles = StyleSheet.create({
  container: { marginTop: 8 },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, alignItems: 'center', borderTopWidth: 3, shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  cardIcon: { fontSize: 18, marginBottom: 4 },
  cardValue: { fontSize: 14, fontWeight: '800' },
  cardLabel: { fontSize: 10, color: '#9BA8C0', fontWeight: '600', marginTop: 2 },
  chartBox: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  chartTitle: { fontSize: 14, fontWeight: '700', color: '#2C3E6B', marginBottom: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  barLabel: { width: 70, fontSize: 12, fontWeight: '600', color: '#5A6A9A' },
  barBg: { flex: 1, height: 18, backgroundColor: '#F0F4FF', borderRadius: 9, overflow: 'hidden', flexDirection: 'row' },
  bar: { height: '100%', borderRadius: 9 },
  barValue: { width: 90, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  conclusionBox: { backgroundColor: '#E8EDFF', borderRadius: 10, padding: 12, marginBottom: 12 },
  conclusionLabel: { fontSize: 11, fontWeight: '700', color: '#4A6CF7', marginBottom: 4 },
  conclusionText: { fontSize: 13, color: '#2C3E6B', lineHeight: 20 },
  listTitle: { fontSize: 13, fontWeight: '700', color: '#5A6A9A', marginBottom: 6, marginTop: 4 },
  txRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 4, borderLeftWidth: 3 },
  txLabel: { flex: 1, fontSize: 13, color: '#2C3E6B', fontWeight: '600' },
  txAmount: { fontSize: 13, fontWeight: '800' },
});

// ─── Componentă task row ──────────────────────────────────────────────────────
function TaskRow({ task, allTasks, color, period }) {
  const [expanded, setExpanded] = useState(false);

  // Toate aparițiile acestui task (recurență) în perioada selectată
  const seriesId = task.recurrenceSeriesId || task.id;
  const taskOccurrences = allTasks.filter((t) =>
    (t.recurrenceSeriesId === seriesId || t.id === seriesId || t.id === task.id)
    && isInPeriod(getTaskDate(t), period)
  );

  const hasSubTasks = Array.isArray(task.subTasks) && task.subTasks.length > 0;

  // Grupează subtask-urile după titlu normalizat pentru a urmări recurența
  const subTaskGroups = useMemo(() => {
    if (!hasSubTasks) return [];
    const groups = new Map();
    allTasks
      .filter((t) => t.recurrenceSeriesId === seriesId || t.id === seriesId || t.id === task.id)
      .forEach((t) => {
        (t.subTasks || []).forEach((st) => {
          const item = typeof st === 'string' ? { id: st, title: st, completed: false } : st;
          const key = normalize(item.title);
          if (!groups.has(key)) {
            groups.set(key, { subTask: item, occurrences: [] });
          }
          groups.get(key).occurrences.push({ ...item, parentTask: t });
        });
      });
    return [...groups.values()];
  }, [allTasks, seriesId, task.id, hasSubTasks]);

  return (
    <View style={[styles.taskRow, { borderLeftColor: color }]}>
      <TouchableOpacity
        style={styles.taskHeader}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
      >
        <Text style={styles.taskExpandIcon}>{expanded ? '▼' : '▶'}</Text>
        <View style={styles.taskInfo}>
          <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
          <Text style={styles.taskMeta}>
            {taskOccurrences.length} apariții · {taskOccurrences.filter((t) => t.completed).length} finalizate
          </Text>
        </View>
        <Text style={styles.taskStatus}>{task.completed ? '✅' : '⏳'}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.taskExpanded}>
          {hasSubTasks ? (
            // Task cu subtask-uri → arată subtask-urile
            subTaskGroups.map((group) => (
              <SubTaskRow
                key={normalize(group.subTask.title)}
                subTask={group.subTask}
                task={task}
                occurrences={group.occurrences}
                color={color}
                period={period}
              />
            ))
          ) : (
            // Task fără subtask-uri → linie progres directă
            taskOccurrences.length > 0
              ? <ProgressLine occurrences={taskOccurrences} color={color} />
              : <Text style={styles.noDataText}>Nicio apariție în această perioadă.</Text>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Ecranul principal ────────────────────────────────────────────────────────
export default function ProgressScreen() {
  const { tasks, categories, getStats } = useTask();
  const insets = useSafeAreaInsets();
  const stats = getStats();

  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [period, setPeriod] = useState('30');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('date_desc');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const progressListKey = `${selectedCategoryId}|${period}|${search}|${sortKey}`;
  const [visibleState, setVisibleState] = useState({
    key: progressListKey,
    count: PROGRESS_PAGE_SIZE,
  });

  // Categoriile care au cel puțin un task
  const activeCategories = useMemo(() => {
    const usedIds = new Set(tasks.map((t) => t.categoryId).filter(Boolean));
    return categories.filter((c) => usedIds.has(c.id));
  }, [tasks, categories]);

  // Task-urile din categoria selectată, filtrate după perioadă și căutare
  const filteredTasks = useMemo(() => {
    let result = selectedCategoryId
      ? tasks.filter((t) => t.categoryId === selectedCategoryId)
      : tasks;

    // Doar task-urile cu apariții în perioadă (sau cele de bază ale seriei)
    result = result.filter((t) => {
      const inPeriod = isInPeriod(getTaskDate(t), period);
      const isBase = !t.recurrenceIndex || t.recurrenceIndex === 0;
      return inPeriod || isBase;
    });

    // Căutare
    if (search.trim()) {
      const q = normalize(search);
      result = result.filter((t) =>
        normalize(t.title).includes(q) ||
        normalize(t.description || '').includes(q)
      );
    }

    // Deduplicare — păstrăm un singur reprezentant per serie
    const seen = new Set();
    result = result.filter((t) => {
      const key = t.recurrenceSeriesId || t.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Sortare
    switch (sortKey) {
      case 'date_asc':
        result = result.sort((a, b) => new Date(getTaskDate(a)) - new Date(getTaskDate(b)));
        break;
      case 'title_az':
        result = result.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case 'completion':
        result = result.sort((a, b) => (b.completed ? 1 : 0) - (a.completed ? 1 : 0));
        break;
      default: // date_desc
        result = result.sort((a, b) => new Date(getTaskDate(b)) - new Date(getTaskDate(a)));
    }

    return result;
  }, [tasks, selectedCategoryId, period, search, sortKey]);

  const visibleTaskCount = visibleState.key === progressListKey
    ? visibleState.count
    : PROGRESS_PAGE_SIZE;
  const visibleTaskItems = filteredTasks.slice(0, visibleTaskCount);
  const hasMoreTasks = filteredTasks.length > visibleTaskItems.length;
  const showMoreTasks = () => setVisibleState({
    key: progressListKey,
    count: visibleTaskCount + PROGRESS_PAGE_SIZE,
  });

  // Statistici pentru categoria/perioada selectată
  const periodStats = useMemo(() => {
    const relevant = (selectedCategoryId
      ? tasks.filter((t) => t.categoryId === selectedCategoryId)
      : tasks
    ).filter((t) => isInPeriod(getTaskDate(t), period));

    return {
      total: relevant.length,
      completed: relevant.filter((t) => t.completed).length,
      active: relevant.filter((t) => !t.completed).length,
      overdue: relevant.filter((t) => !t.completed && t.dueDate && new Date(t.dueDate) < new Date()).length,
    };
  }, [tasks, selectedCategoryId, period]);

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F0F4FF" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Titlu ── */}
        <View style={styles.titleRow}>
          <Text style={styles.screenTitle}>📈 Progres</Text>
          {selectedCategory && (
            <TouchableOpacity onPress={() => setSelectedCategoryId(null)}>
              <Text style={styles.clearCategory}>✕ {selectedCategory.name}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── 1. Bara statistici ── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.statsScroll}>
          <View style={styles.statsRow}>
            {[
              { label: 'Total', value: periodStats.total, color: '#4A6CF7', icon: '📋' },
              { label: 'Active', value: periodStats.active, color: '#F5A623', icon: '⏳' },
              { label: 'Finalizate', value: periodStats.completed, color: '#27AE60', icon: '✅' },
              { label: 'Depășite', value: periodStats.overdue, color: '#E74C3C', icon: '⚠️' },
            ].map((s) => (
              <View key={s.label} style={[styles.statCard, { borderTopColor: s.color }]}>
                <Text style={styles.statIcon}>{s.icon}</Text>
                <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        </ScrollView>

        {/* ── 2. Categorii ── */}
        <Text style={styles.sectionLabel}>Categorie</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll}>
          <View style={styles.categoriesRow}>
            <TouchableOpacity
              style={[styles.categoryChip, !selectedCategoryId && styles.categoryChipActive]}
              onPress={() => setSelectedCategoryId(null)}
            >
              <Text style={styles.categoryChipIcon}>📊</Text>
              <Text style={[styles.categoryChipText, !selectedCategoryId && styles.categoryChipTextActive]}>
                Toate
              </Text>
            </TouchableOpacity>
            {activeCategories.map((cat) => (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.categoryChip,
                  selectedCategoryId === cat.id && { backgroundColor: cat.color, borderColor: cat.color },
                ]}
                onPress={() => setSelectedCategoryId(cat.id === selectedCategoryId ? null : cat.id)}
              >
                <Text style={styles.categoryChipIcon}>{cat.icon}</Text>
                <Text style={[
                  styles.categoryChipText,
                  selectedCategoryId === cat.id && styles.categoryChipTextActive,
                ]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* ── 3. Selector perioadă ── */}
        <Text style={styles.sectionLabel}>Perioadă</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.periodScroll}>
          <View style={styles.periodRow}>
            {PERIOD_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[styles.periodChip, period === opt.key && styles.periodChipActive]}
                onPress={() => setPeriod(opt.key)}
              >
                <Text style={[styles.periodText, period === opt.key && styles.periodTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* ── 4. Căutare + sortare ── */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Caută task-uri..."
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Text style={styles.searchClear}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={styles.sortBtn}
            onPress={() => setShowSortMenu((v) => !v)}
          >
            <Text style={styles.sortBtnText}>⇅</Text>
          </TouchableOpacity>
        </View>

        {/* Menu sortare */}
        {showSortMenu && (
          <View style={styles.sortMenu}>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[styles.sortMenuItem, sortKey === opt.key && styles.sortMenuItemActive]}
                onPress={() => { setSortKey(opt.key); setShowSortMenu(false); }}
              >
                <Text style={[styles.sortMenuText, sortKey === opt.key && styles.sortMenuTextActive]}>
                  {opt.label}
                </Text>
                {sortKey === opt.key && <Text style={{ color: '#4A6CF7' }}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ── 5. Lista task-uri sau Grafic Buget ── */}
        {selectedCategory && selectedCategory.name?.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('buget') ? (
          // Categoria Buget — afișăm graficul cu venituri/cheltuieli
          <BudgetView tasks={tasks} categories={categories} period={period} />
        ) : (
          <>
            <Text style={styles.sectionLabel}>
              Task-uri {selectedCategory ? `· ${selectedCategory.name}` : ''} ({filteredTasks.length})
            </Text>
            {filteredTasks.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>📭</Text>
                <Text style={styles.emptyText}>
                  {search ? 'Niciun task găsit.' : 'Niciun task în această perioadă.'}
                </Text>
              </View>
            ) : (
              visibleTaskItems.map((task) => {
                const cat = categories.find((c) => c.id === task.categoryId);
                return (
                  <TaskRow
                    key={task.recurrenceSeriesId || task.id}
                    task={task}
                    allTasks={tasks}
                    color={cat?.color || '#4A6CF7'}
                    period={period}
                  />
                );
              })
            )}
            {hasMoreTasks ? (
              <TouchableOpacity
                style={{ paddingVertical: 14, alignItems: 'center' }}
                onPress={showMoreTasks}
                accessibilityRole="button"
              >
                <Text style={{ color: '#4A6CF7', fontWeight: '700', fontSize: 14 }}>
                  Afișează mai multe ({filteredTasks.length - visibleTaskItems.length} rămase)
                </Text>
              </TouchableOpacity>
            ) : null}
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ─── Stiluri ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 100 },

  titleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 16, paddingBottom: 8,
  },
  screenTitle: { fontSize: 22, fontWeight: '800', color: '#2C3E6B' },
  clearCategory: { fontSize: 13, color: '#E74C3C', fontWeight: '600' },

  // Statistici
  statsScroll: { marginBottom: 4 },
  statsRow: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  statCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14,
    alignItems: 'center', minWidth: 80,
    borderTopWidth: 3,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 6, elevation: 2,
  },
  statIcon: { fontSize: 20, marginBottom: 4 },
  statValue: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 11, color: '#9BA8C0', fontWeight: '600', marginTop: 2 },

  // Categorii
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#7B8AB8', marginTop: 12, marginBottom: 6 },
  categoriesScroll: { marginBottom: 4 },
  categoriesRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  categoryChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20,
    backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#D0D8F0',
  },
  categoryChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  categoryChipIcon: { fontSize: 16 },
  categoryChipText: { fontSize: 13, fontWeight: '600', color: '#5A6A9A' },
  categoryChipTextActive: { color: '#fff' },

  // Perioadă
  periodScroll: { marginBottom: 4 },
  periodRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  periodChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#E8EDFF',
  },
  periodChipActive: { backgroundColor: '#4A6CF7' },
  periodText: { fontSize: 13, color: '#4A6CF7', fontWeight: '600' },
  periodTextActive: { color: '#fff' },

  // Căutare
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  searchIcon: { fontSize: 15, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#2C3E6B' },
  searchClear: { fontSize: 14, color: '#7B8AB8', paddingLeft: 8 },
  sortBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: '#D0D8F0',
  },
  sortBtnText: { fontSize: 18, color: '#4A6CF7' },
  sortMenu: {
    backgroundColor: '#fff', borderRadius: 12, marginBottom: 10,
    borderWidth: 1, borderColor: '#E8EDFF',
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
  sortMenuItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 12, paddingHorizontal: 16,
    borderBottomWidth: 1, borderBottomColor: '#F0F4FF',
  },
  sortMenuItemActive: { backgroundColor: '#F0F4FF' },
  sortMenuText: { fontSize: 14, color: '#5A6A9A' },
  sortMenuTextActive: { color: '#4A6CF7', fontWeight: '700' },

  // Task row
  taskRow: {
    backgroundColor: '#fff', borderRadius: 14, marginBottom: 8,
    borderLeftWidth: 4, overflow: 'hidden',
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  taskHeader: {
    flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10,
  },
  taskExpandIcon: { fontSize: 12, color: '#9BA8C0', width: 14 },
  taskInfo: { flex: 1 },
  taskTitle: { fontSize: 15, fontWeight: '700', color: '#2C3E6B' },
  taskMeta: { fontSize: 12, color: '#9BA8C0', marginTop: 2 },
  taskStatus: { fontSize: 16 },
  taskExpanded: { paddingLeft: 14, paddingRight: 14, paddingBottom: 12 },

  // Subtask row
  subTaskRow: {
    marginBottom: 6, backgroundColor: '#F8FAFF',
    borderRadius: 10, overflow: 'hidden',
  },
  subTaskHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 10, paddingHorizontal: 10, gap: 8,
  },
  subTaskIcon: { fontSize: 11, color: '#9BA8C0', width: 12 },
  subTaskDot: { width: 10, height: 10, borderRadius: 5 },
  subTaskTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: '#2C3E6B' },
  subTaskCount: { fontSize: 11, color: '#9BA8C0' },
  subTaskStatus: { fontSize: 14 },

  // Linie progres
  progressLine: {
    borderLeftWidth: 3, marginLeft: 10, paddingLeft: 12,
    marginVertical: 8,
  },
  progressDots: { marginBottom: 10 },
  progressDotWrap: {
    alignItems: 'center', marginRight: 20, minWidth: 60,
  },
  progressDot: {
    width: 14, height: 14, borderRadius: 7, marginBottom: 4,
  },
  progressDotDate: { fontSize: 10, color: '#7B8AB8', textAlign: 'center' },
  progressDotStatus: { fontSize: 12 },
  conclusionBox: {
    backgroundColor: '#E8EDFF', borderRadius: 10, padding: 12, marginTop: 4,
  },
  conclusionLabel: { fontSize: 12, fontWeight: '700', color: '#4A6CF7', marginBottom: 4 },
  conclusionText: { fontSize: 13, color: '#2C3E6B', lineHeight: 20 },

  // Empty
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#7B8AB8', textAlign: 'center' },

  noDataText: { fontSize: 12, color: '#9BA8C0', paddingLeft: 10, paddingBottom: 8 },
});
