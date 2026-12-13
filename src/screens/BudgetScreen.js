/**
 * Ecran Buget — afișează venituri, cheltuieli, economii
 * Grafic comparativ pe perioadă selectată + concluzie automată
 */
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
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
import {
  calcBudgetSummary,
  extractBudgetEntries,
  filterByPeriod,
  formatCurrency,
  INCOME_TYPES,
  EXPENSE_TYPES,
} from '../utils/budgetUtils';

const PERIOD_OPTIONS = [
  { key: '7', label: '7 zile' },
  { key: '30', label: '30 zile' },
  { key: '90', label: '3 luni' },
  { key: '180', label: '6 luni' },
  { key: '365', label: '1 an' },
  { key: 'all', label: 'Tot' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' });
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

  const { incomes: allIncomes, expenses: allExpenses } = useMemo(
    () => extractBudgetEntries(tasks, categories),
    [tasks, categories]
  );

  const incomes = useMemo(() => filterByPeriod(allIncomes, period), [allIncomes, period]);
  const expenses = useMemo(() => filterByPeriod(allExpenses, period), [allExpenses, period]);
  const { totalIncome, totalExpense, savings } = calcBudgetSummary(incomes, expenses);

  // Concluzie automată
  const conclusion = useMemo(() => {
    if (incomes.length === 0 && expenses.length === 0) {
      return 'Nicio tranzacție înregistrată în această perioadă. Adaugă task-uri cu subtask-uri de tip Venituri sau Cheltuieli.';
    }
    const periodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label || period;
    const savingsText = savings >= 0
      ? `ai economisit ${formatCurrency(savings)}`
      : `ai cheltuit mai mult cu ${formatCurrency(Math.abs(savings))}`;
    return `În ultimele ${periodLabel}: ai încasat ${formatCurrency(totalIncome)}, ai cheltuit ${formatCurrency(totalExpense)} și ${savingsText}.`;
  }, [incomes, expenses, totalIncome, totalExpense, savings, period]);

  const hasBudgetCategory = categories.some((c) =>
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
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate('Home', { screen: 'AddTask' })}
          >
            <Text style={styles.addBtnText}>+ Task buget</Text>
          </TouchableOpacity>
        </View>

        {!hasBudgetCategory && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              ⚠️ Nu există categoria "Buget". Creează-o din tab-ul Categorii, apoi adaugă task-uri cu subtask-uri Venituri/Cheltuieli.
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
                onPress={() => setPeriod(opt.key)}
              >
                <Text style={[styles.periodText, period === opt.key && styles.periodTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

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

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  title: { fontSize: 22, fontWeight: '800', color: '#2C3E6B' },
  addBtn: { backgroundColor: '#4A6CF7', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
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
