/**
 * Ecran Buget — afișează venituri, cheltuieli, economii
 * Grafic comparativ pe perioadă selectată + concluzie automată
 */
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTask } from '../context/TaskContext';
import { DEFAULT_CATEGORIES } from '../utils/storage';
import {
  calcBudgetSummary,
  extractAllBudgetEntries,
  filterByPeriod,
  formatCurrency,
  INCOME_TYPES,
  EXPENSE_TYPES,
} from '../utils/budgetUtils';

const PERIOD_OPTIONS = [
  { key: '1', label: '1 zi' },
  { key: '2', label: '2 zile' },
  { key: '7', label: '7 zile' },
  { key: '30', label: '30 zile' },
  { key: '90', label: '3 luni' },
  { key: '365', label: '1 an' },
  { key: 'all', label: 'Tot' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Transformă „12.06.2026” / „12-06-2026” / „2026-06-12” într-un obiect Date valid.
function parseDay(value) {
  const text = String(value || '').trim();
  let day;
  let month;
  let year;
  const ro = text.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ro) {
    day = Number(ro[1]); month = Number(ro[2]); year = Number(ro[3]);
    if (year < 100) year += 2000;
  } else if (iso) {
    year = Number(iso[1]); month = Number(iso[2]); day = Number(iso[3]);
  } else {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

// Sfârșitul zilei, ca filtrul „până la” să includă toată ziua aleasă.
function endOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

// Filtrare pe perioadă, inclusiv un interval personalizat „de la / până la”.
function filterEntries(entries, periodKey, range) {
  if (periodKey === 'all') return entries;
  if (periodKey === 'custom') {
    if (!range || (!range.start && !range.end)) return entries;
    const start = range.start ? new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate(), 0, 0, 0, 0) : null;
    const end = range.end ? endOfDay(range.end) : null;
    return entries.filter((e) => {
      if (!e.date) return false;
      const time = new Date(e.date).getTime();
      if (Number.isNaN(time)) return false;
      if (start && time < start.getTime()) return false;
      if (end && time > end.getTime()) return false;
      return true;
    });
  }
  return filterByPeriod(entries, periodKey);
}

// Cheia de grupare pentru graficul de evoluție (lună pentru perioade lungi, zi altfel).
function bucketKey(date, periodKey, range) {
  const d = new Date(date);
  const longRange = periodKey === 'all' || periodKey === '365' || periodKey === '180' || periodKey === '90'
    || (periodKey === 'custom' && range && range.start && range.end
      && (range.end.getTime() - range.start.getTime()) > 60 * 86400000);
  if (longRange) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function bucketLabel(key) {
  const [year, month, day] = key.split('-');
  if (!day) {
    return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('ro-RO', { month: 'short' });
  }
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
}

// Serie cumulată: venituri cresc soldul, cheltuielile îl scad → suisuri și coborâșuri.
function buildTrend(incomes, expenses, periodKey, range) {
  const movements = [
    ...incomes.map((e) => ({ date: e.date, amount: Number(e.amount || 0), kind: 'income' })),
    ...expenses.map((e) => ({ date: e.date, amount: Number(e.amount || 0), kind: 'expense' })),
  ].filter((e) => e.date && !Number.isNaN(new Date(e.date).getTime()));

  const buckets = new Map();
  movements.forEach((m) => {
    const key = bucketKey(m.date, periodKey, range);
    const bucket = buckets.get(key) || { income: 0, expense: 0, net: 0 };
    if (m.kind === 'income') bucket.income += Math.abs(m.amount);
    else bucket.expense += Math.abs(m.amount);
    bucket.net += m.kind === 'income' ? Math.abs(m.amount) : -Math.abs(m.amount);
    buckets.set(key, bucket);
  });

  let running = 0;
  return [...buckets.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([key, bucket]) => {
      running += bucket.net;
      return { key, income: bucket.income, expense: bucket.expense, net: bucket.net, balance: running };
    });
}

// ─── Grafic evoluție: bare cu suișuri/coborâșuri, ancorate la linia 0 (rămâne pe plus) ──
function TrendChart({ series }) {
  const [activeKey, setActiveKey] = useState(null);

  if (!series.length) {
    return <Text style={chartStyles.empty}>Nu există mișcări în perioada selectată pentru a desena evoluția.</Text>;
  }
  const max = Math.max(...series.map((s) => Math.max(s.balance, 0)), 1);
  const labelStep = Math.ceil(series.length / 6);
  const active = series.find((s) => s.key === activeKey) || null;

  return (
    <View style={chartStyles.trendWrap}>
      {/* Detalii bară: hover pe web, apasă pe mobil */}
      <View style={[chartStyles.tooltip, active && chartStyles.tooltipActive]}>
        {active ? (
          <>
            <Text style={chartStyles.tooltipTitle}>{bucketLabel(active.key)}</Text>
            <Text style={[chartStyles.tooltipLine, { color: '#27AE60' }]}>
              💰 Venituri: +{formatCurrency(active.income)}
            </Text>
            <Text style={[chartStyles.tooltipLine, { color: '#E74C3C' }]}>
              💸 Cheltuieli: -{formatCurrency(active.expense)}
            </Text>
            <Text style={chartStyles.tooltipLine}>
              {active.net >= 0 ? '▲ Mișcare netă: +' : '▼ Mișcare netă: -'}{formatCurrency(Math.abs(active.net))}
            </Text>
            <Text style={chartStyles.tooltipLineStrong}>
              Sold cumulat: {formatCurrency(active.balance)}
            </Text>
          </>
        ) : (
          <Text style={chartStyles.tooltipHint}>
            {Platform.OS === 'web'
              ? 'Treci cu mouse-ul peste o bară pentru a vedea suma și ce reprezintă.'
              : 'Apasă o bară pentru a vedea suma și ce reprezintă.'}
          </Text>
        )}
      </View>

      <View style={chartStyles.trendArea}>
        {series.map((s) => {
          const ratio = Math.max(s.balance, 0) / max;
          const isActive = s.key === activeKey;
          return (
            <Pressable
              key={s.key}
              style={chartStyles.trendCol}
              onPress={() => setActiveKey((current) => (current === s.key ? null : s.key))}
              onHoverIn={() => setActiveKey(s.key)}
              onHoverOut={() => setActiveKey((current) => (current === s.key ? null : current))}
              accessibilityRole="button"
              accessibilityLabel={`${bucketLabel(s.key)}: venituri ${formatCurrency(s.income)}, cheltuieli ${formatCurrency(s.expense)}, sold cumulat ${formatCurrency(s.balance)}`}
            >
              <View
                style={[
                  chartStyles.trendBar,
                  {
                    height: `${Math.max(ratio * 100, 3)}%`,
                    backgroundColor: s.net >= 0 ? '#27AE60' : '#F5A623',
                    opacity: activeKey && !isActive ? 0.45 : 1,
                    borderWidth: isActive ? 2 : 0,
                    borderColor: '#2C3E6B',
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={chartStyles.trendBaseline} />
      <View style={chartStyles.trendLabels}>
        {series.map((s, index) => (
          <View key={s.key} style={chartStyles.trendLabelCell}>
            {index % labelStep === 0 || index === series.length - 1 ? (
              <Text style={chartStyles.trendLabel}>{bucketLabel(s.key)}</Text>
            ) : null}
          </View>
        ))}
      </View>
      <Text style={chartStyles.trendNote}>
        Barele arată soldul cumulat: verde când economisești, portocaliu când cheltuiești. Linia de jos este 0, deci soldul rămâne pe plus.
      </Text>
    </View>
  );
}

// ─── Bar simplu pentru grafic ─────────────────────────────────────────────────
function BarChart({ income, expense }) {
  const max = Math.max(income, expense, 1);
  const incomeW = (income / max) * 100;
  const expenseW = (expense / max) * 100;

  return (
    <View style={chartStyles.container}>
      <View style={chartStyles.row}>
        <Text style={chartStyles.label}>Venituri</Text>
        <View style={chartStyles.barBg}>
          <View style={[chartStyles.bar, { width: `${incomeW}%`, backgroundColor: '#27AE60' }]} />
        </View>
        <Text style={[chartStyles.value, { color: '#27AE60' }]}>{formatCurrency(income)}</Text>
      </View>
      <View style={chartStyles.row}>
        <Text style={chartStyles.label}>Cheltuieli</Text>
        <View style={chartStyles.barBg}>
          <View style={[chartStyles.bar, { width: `${expenseW}%`, backgroundColor: '#E74C3C' }]} />
        </View>
        <Text style={[chartStyles.value, { color: '#E74C3C' }]}>{formatCurrency(expense)}</Text>
      </View>
    </View>
  );
}

const chartStyles = StyleSheet.create({
  container: { marginVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  label: { width: 80, fontSize: 12, fontWeight: '700', color: '#5A6A9A' },
  barBg: { flex: 1, height: 20, backgroundColor: '#F0F4FF', borderRadius: 10, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 10 },
  value: { width: 100, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  empty: { fontSize: 12, color: '#9BA8C0', paddingVertical: 14, textAlign: 'center' },
  trendWrap: { marginTop: 4 },
  tooltip: {
    backgroundColor: '#F8FAFF', borderRadius: 10, padding: 10, marginBottom: 8,
    borderWidth: 1, borderColor: '#E8EDFF', minHeight: 40, justifyContent: 'center',
  },
  tooltipActive: { backgroundColor: '#E8EDFF', borderColor: '#C9D4F5' },
  tooltipTitle: { fontSize: 12, fontWeight: '800', color: '#2C3E6B', marginBottom: 4, textTransform: 'capitalize' },
  tooltipLine: { fontSize: 12, color: '#5A6A9A', lineHeight: 18 },
  tooltipLineStrong: { fontSize: 13, color: '#4A6CF7', fontWeight: '800', marginTop: 2 },
  tooltipHint: { fontSize: 11, color: '#7B8AB8', lineHeight: 16 },
  trendArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 130,
    gap: 3,
    paddingHorizontal: 2,
  },
  trendCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  trendBar: { width: '100%', borderRadius: 4, minHeight: 2 },
  trendBaseline: { height: 2, backgroundColor: '#C9D4F5', borderRadius: 1, marginTop: 2 },
  trendLabels: { flexDirection: 'row', marginTop: 4 },
  trendLabelCell: { flex: 1, alignItems: 'center' },
  trendLabel: { fontSize: 9, color: '#9BA8C0' },
  trendNote: { fontSize: 11, color: '#7B8AB8', lineHeight: 16, marginTop: 8 },
});

// ─── Rând tranzacție ──────────────────────────────────────────────────────────
function TransactionRow({ entry, type }) {
  const isIncome = type === 'income';
  const typeLabel = isIncome
    ? INCOME_TYPES.find((t) => t.key === entry.type)?.label || entry.type
    : EXPENSE_TYPES.find((t) => t.key === entry.type)?.label || entry.type;

  return (
    <View style={[txStyles.row, { borderLeftColor: isIncome ? '#27AE60' : '#E74C3C' }]}>
      <Text style={txStyles.icon}>{isIncome ? '💰' : '💸'}</Text>
      <View style={txStyles.info}>
        <Text style={txStyles.title} numberOfLines={1}>{entry.label}</Text>
        <Text style={txStyles.meta}>
          {typeLabel} · {formatDate(entry.date)} · {entry.taskTitle}
        </Text>
      </View>
      <Text style={[txStyles.amount, { color: isIncome ? '#27AE60' : '#E74C3C' }]}>
        {isIncome ? '+' : '-'}{formatCurrency(entry.amount)}
      </Text>
    </View>
  );
}

const txStyles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 12, padding: 12, marginBottom: 6,
    borderLeftWidth: 4,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  icon: { fontSize: 20, marginRight: 10 },
  info: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: '#2C3E6B' },
  meta: { fontSize: 11, color: '#9BA8C0', marginTop: 2 },
  amount: { fontSize: 14, fontWeight: '800' },
});

// ─── Ecran principal ──────────────────────────────────────────────────────────
export default function BudgetScreen({ navigation }) {
  const { tasks, categories } = useTask();
  const insets = useSafeAreaInsets();

  const [period, setPeriod] = useState('30');
  const [activeTab, setActiveTab] = useState('overview'); // overview | incomes | expenses
  const [rangeStartInput, setRangeStartInput] = useState('');
  const [rangeEndInput, setRangeEndInput] = useState('');
  const [customRange, setCustomRange] = useState(null);

  // Conturile noi pot avea lista de categorii goală până la prima sincronizare.
  // Completăm cu presetările implicite ca ecranul Buget să fie utilizabil imediat.
  const availableCategories = useMemo(() => [
    ...categories,
    ...DEFAULT_CATEGORIES.filter(
      (preset) => !categories.some((category) => category.id === preset.id)
    ),
  ], [categories]);

  const { incomes: allIncomes, expenses: allExpenses } = useMemo(
    () => extractAllBudgetEntries(tasks, availableCategories),
    [tasks, availableCategories]
  );

  const incomes = useMemo(
    () => filterEntries(allIncomes, period, customRange),
    [allIncomes, period, customRange]
  );
  const expenses = useMemo(
    () => filterEntries(allExpenses, period, customRange),
    [allExpenses, period, customRange]
  );
  const { totalIncome, totalExpense, savings } = calcBudgetSummary(incomes, expenses);
  const trend = useMemo(
    () => buildTrend(incomes, expenses, period, customRange),
    [incomes, expenses, period, customRange]
  );

  // Interval personalizat „de la / până la” (o zi dacă ambele sunt egale).
  const handleRangeChange = (nextStart, nextEnd) => {
    const startText = nextStart !== undefined ? String(nextStart) : rangeStartInput;
    const endText = nextEnd !== undefined ? String(nextEnd) : rangeEndInput;
    setRangeStartInput(startText);
    setRangeEndInput(endText);
    const start = startText.trim() ? parseDay(startText) : null;
    const end = endText.trim() ? parseDay(endText) : null;
    if ((startText.trim() && !start) || (endText.trim() && !end)) {
      setPeriod('custom');
      setCustomRange(null);
      return;
    }
    if (!start && !end) {
      setPeriod('30');
      setCustomRange(null);
      return;
    }
    setPeriod('custom');
    setCustomRange({ start, end });
  };

  const clearRange = () => {
    setRangeStartInput('');
    setRangeEndInput('');
    setCustomRange(null);
    setPeriod('30');
  };

  const rangeInvalid = (rangeStartInput.trim() && !parseDay(rangeStartInput))
    || (rangeEndInput.trim() && !parseDay(rangeEndInput));
  const rangeLabel = (() => {
    if (!customRange) return '';
    const fmt = (d) => (d ? d.toLocaleDateString('ro-RO') : '…');
    return `${fmt(customRange.start)} → ${fmt(customRange.end)}`;
  })();

  // Concluzie automată
  const conclusion = useMemo(() => {
    if (incomes.length === 0 && expenses.length === 0) {
      return 'Nicio tranzacție înregistrată în această perioadă. Adaugă task-uri cu subtask-uri de tip Venituri sau Cheltuieli.';
    }
    const periodLabel = period === 'custom'
      ? (rangeLabel ? `perioada ${rangeLabel}` : 'perioada selectată')
      : PERIOD_OPTIONS.find((p) => p.key === period)?.label || period;
    const savingsText = savings >= 0
      ? `ai economisit ${formatCurrency(savings)}`
      : `ai cheltuit mai mult cu ${formatCurrency(Math.abs(savings))}`;
    return `În ${periodLabel}: ai încasat ${formatCurrency(totalIncome)}, ai cheltuit ${formatCurrency(totalExpense)} și ${savingsText}.`;
  }, [incomes, expenses, totalIncome, totalExpense, savings, period, rangeLabel]);

  const hasBudgetCategory = availableCategories.some((c) =>
    c.name?.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('buget')
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F0F4FF" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>💰 Buget</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.addBtn, styles.addBtnIncome]}
              accessibilityRole="button"
              accessibilityLabel="Adaugă venit"
              onPress={() => navigation.navigate('Home', {
                screen: 'AddTask',
                params: { categoryId: '8', budgetKind: 'income' },
              })}
            >
              <Text style={styles.addBtnText}>+ Venit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.addBtn, styles.addBtnExpense]}
              accessibilityRole="button"
              accessibilityLabel="Adaugă cheltuială"
              onPress={() => navigation.navigate('Home', {
                screen: 'AddTask',
                params: { categoryId: '8', budgetKind: 'expense' },
              })}
            >
              <Text style={styles.addBtnText}>+ Cheltuială</Text>
            </TouchableOpacity>
          </View>
        </View>

        {!hasBudgetCategory && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              ⚠️ Nu există categoria „Buget”. Creează-o din tab-ul Categorii, apoi adaugă task-uri cu subtask-uri Venituri/Cheltuieli.
            </Text>
          </View>
        )}

        {/* ── Carduri sumar ── */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, { borderTopColor: '#27AE60' }]}>
            <Text style={styles.summaryIcon}>💰</Text>
            <Text style={[styles.summaryValue, { color: '#27AE60' }]}>{formatCurrency(totalIncome)}</Text>
            <Text style={styles.summaryLabel}>Venituri</Text>
          </View>
          <View style={[styles.summaryCard, { borderTopColor: '#E74C3C' }]}>
            <Text style={styles.summaryIcon}>💸</Text>
            <Text style={[styles.summaryValue, { color: '#E74C3C' }]}>{formatCurrency(totalExpense)}</Text>
            <Text style={styles.summaryLabel}>Cheltuieli</Text>
          </View>
          <View style={[styles.summaryCard, { borderTopColor: savings >= 0 ? '#4A6CF7' : '#F5A623' }]}>
            <Text style={styles.summaryIcon}>{savings >= 0 ? '📈' : '📉'}</Text>
            <Text style={[styles.summaryValue, { color: savings >= 0 ? '#4A6CF7' : '#F5A623' }]}>
              {savings >= 0 ? '+' : ''}{formatCurrency(savings)}
            </Text>
            <Text style={styles.summaryLabel}>Economie</Text>
          </View>
        </View>

        {/* ── Selector perioadă ── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.periodScroll}>
          <View style={styles.periodRow}>
            {PERIOD_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[styles.periodChip, period === opt.key && styles.periodChipActive]}
                onPress={() => { setPeriod(opt.key); setCustomRange(null); setRangeStartInput(''); setRangeEndInput(''); }}
              >
                <Text style={[styles.periodText, period === opt.key && styles.periodTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* ── Interval personalizat ── */}
        <View style={styles.dayBox}>
          <Text style={styles.dayLabel}>Perioadă personalizată (de la / până la)</Text>
          <View style={styles.dayRow}>
            <TextInput
              style={[styles.dayInput, period === 'custom' && styles.dayInputActive]}
              value={rangeStartInput}
              onChangeText={(value) => handleRangeChange(value, undefined)}
              placeholder="De la: ZZ.LL.AAAA"
              keyboardType="numbers-and-punctuation"
            />
            <Text style={styles.daySep}>→</Text>
            <TextInput
              style={[styles.dayInput, period === 'custom' && styles.dayInputActive]}
              value={rangeEndInput}
              onChangeText={(value) => handleRangeChange(undefined, value)}
              placeholder="Până la: ZZ.LL.AAAA"
              keyboardType="numbers-and-punctuation"
            />
            {period === 'custom' ? (
              <TouchableOpacity
                style={styles.dayClear}
                onPress={clearRange}
                accessibilityLabel="Șterge perioada personalizată"
              >
                <Text style={styles.dayClearText}>✕</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.dayQuickRow}>
            <TouchableOpacity
              style={styles.dayQuick}
              onPress={() => {
                const today = new Date().toLocaleDateString('ro-RO');
                handleRangeChange(today, today);
              }}
            >
              <Text style={styles.dayQuickText}>Astăzi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dayQuick}
              onPress={() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                const yesterday = d.toLocaleDateString('ro-RO');
                handleRangeChange(yesterday, yesterday);
              }}
            >
              <Text style={styles.dayQuickText}>Ieri</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.dayQuick}
              onPress={() => {
                const end = new Date();
                const start = new Date();
                start.setMonth(start.getMonth() - 3);
                handleRangeChange(start.toLocaleDateString('ro-RO'), end.toLocaleDateString('ro-RO'));
              }}
            >
              <Text style={styles.dayQuickText}>Ultimele 3 luni</Text>
            </TouchableOpacity>
          </View>
          {rangeInvalid ? (
            <Text style={styles.dayError}>Dată invalidă. Folosește formatul ZZ.LL.AAAA (ex: 14.09.2026).</Text>
          ) : null}
          {customRange ? (
            <Text style={styles.dayHint}>
              Afișate: {rangeLabel} · {incomes.length + expenses.length} mișcări (poți lăsa un singur capăt completat — interval deschis).
            </Text>
          ) : null}
        </View>

        {/* ── Grafic evoluție ── */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>📈 Evoluția soldului (suisuri și coborâșuri)</Text>
          <TrendChart series={trend} />
        </View>

        {/* ── Grafic ── */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>Grafic comparativ</Text>
          <BarChart income={totalIncome} expense={totalExpense} />
          {/* Linie economie */}
          <View style={[styles.savingsLine, { backgroundColor: savings >= 0 ? '#E8F8EF' : '#FDECEA' }]}>
            <Text style={[styles.savingsText, { color: savings >= 0 ? '#27AE60' : '#E74C3C' }]}>
              {savings >= 0 ? '✅ Economie: ' : '⚠️ Deficit: '}
              {formatCurrency(Math.abs(savings))}
            </Text>
          </View>
        </View>

        {/* ── Concluzie ── */}
        <View style={styles.conclusionBox}>
          <Text style={styles.conclusionLabel}>💡 Concluzie</Text>
          <Text style={styles.conclusionText}>{conclusion}</Text>
        </View>

        {/* ── Tab-uri ── */}
        <View style={styles.tabs}>
          {[
            { key: 'overview', label: '📊 Sumar' },
            { key: 'incomes', label: `💰 Venituri (${incomes.length})` },
            { key: 'expenses', label: `💸 Cheltuieli (${expenses.length})` },
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Conținut tab ── */}
        {activeTab === 'overview' && (
          <>
            <Text style={styles.sectionLabel}>Venituri recente</Text>
            {incomes.slice(0, 5).map((e) => (
              <TransactionRow key={e.id} entry={e} type="income" />
            ))}
            {incomes.length === 0 && (
              <Text style={styles.emptyText}>Niciun venit înregistrat.</Text>
            )}
            <Text style={styles.sectionLabel}>Cheltuieli recente</Text>
            {expenses.slice(0, 5).map((e) => (
              <TransactionRow key={e.id} entry={e} type="expense" />
            ))}
            {expenses.length === 0 && (
              <Text style={styles.emptyText}>Nicio cheltuială înregistrată.</Text>
            )}
          </>
        )}

        {activeTab === 'incomes' && (
          <>
            {incomes.length === 0
              ? <Text style={styles.emptyText}>Niciun venit în această perioadă.</Text>
              : incomes.map((e) => <TransactionRow key={e.id} entry={e} type="income" />)
            }
          </>
        )}

        {activeTab === 'expenses' && (
          <>
            {expenses.length === 0
              ? <Text style={styles.emptyText}>Nicio cheltuială în această perioadă.</Text>
              : expenses.map((e) => <TransactionRow key={e.id} entry={e} type="expense" />)
            }
          </>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  content: { paddingHorizontal: 16, paddingBottom: 40 },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16, flexWrap: 'wrap', gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: '#2C3E6B' },
  headerActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  addBtn: { backgroundColor: '#4A6CF7', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  addBtnIncome: { backgroundColor: '#27AE60' },
  addBtnExpense: { backgroundColor: '#E74C3C' },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  warningBox: { backgroundColor: '#FEF5E7', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#F5A623' },
  warningText: { fontSize: 13, color: '#8B6914', lineHeight: 20 },

  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  summaryCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 12,
    alignItems: 'center', borderTopWidth: 3,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 6, elevation: 2,
  },
  summaryIcon: { fontSize: 20, marginBottom: 4 },
  summaryValue: { fontSize: 16, fontWeight: '800' },
  summaryLabel: { fontSize: 11, color: '#9BA8C0', fontWeight: '600', marginTop: 2 },

  periodScroll: { marginBottom: 10 },
  periodRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  periodChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#E8EDFF' },
  periodChipActive: { backgroundColor: '#4A6CF7' },
  periodText: { fontSize: 13, color: '#4A6CF7', fontWeight: '600' },
  periodTextActive: { color: '#fff' },

  dayBox: { backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 10, shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  dayLabel: { fontSize: 12, fontWeight: '700', color: '#5A6A9A', marginBottom: 8 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayInput: {
    flex: 1, height: 40, borderWidth: 1.5, borderColor: '#D0D8F0', borderRadius: 10,
    paddingHorizontal: 10, fontSize: 13, color: '#2C3E6B', backgroundColor: '#F8FAFF',
  },
  dayInputActive: { borderColor: '#4A6CF7', backgroundColor: '#EEF3FF' },
  dayQuick: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#E8EDFF' },
  dayQuickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  daySep: { fontSize: 14, color: '#7B8AB8', fontWeight: '700' },
  dayHint: { fontSize: 11, color: '#5A6A9A', marginTop: 6 },
  dayQuickText: { fontSize: 12, color: '#4A6CF7', fontWeight: '700' },
  dayClear: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FDECEA', alignItems: 'center', justifyContent: 'center' },
  dayClearText: { fontSize: 14, color: '#E74C3C', fontWeight: '800' },
  dayError: { fontSize: 11, color: '#E74C3C', marginTop: 6 },

  chartCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 10, shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8, elevation: 3 },
  chartTitle: { fontSize: 15, fontWeight: '700', color: '#2C3E6B', marginBottom: 12 },
  savingsLine: { borderRadius: 10, padding: 10, alignItems: 'center', marginTop: 8 },
  savingsText: { fontSize: 14, fontWeight: '800' },

  conclusionBox: { backgroundColor: '#E8EDFF', borderRadius: 12, padding: 14, marginBottom: 12 },
  conclusionLabel: { fontSize: 12, fontWeight: '700', color: '#4A6CF7', marginBottom: 6 },
  conclusionText: { fontSize: 13, color: '#2C3E6B', lineHeight: 20 },

  tabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', borderWidth: 1.5, borderColor: '#D0D8F0' },
  tabActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#7B8AB8' },
  tabTextActive: { color: '#fff' },

  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#7B8AB8', marginBottom: 8, marginTop: 4 },
  emptyText: { fontSize: 13, color: '#9BA8C0', textAlign: 'center', paddingVertical: 20 },
});
