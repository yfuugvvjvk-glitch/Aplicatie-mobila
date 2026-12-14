/**
 * Utilitare pentru categoria Buget
 * Calculează venituri, cheltuieli și economii din toate task-urile/subtask-urile
 */
import { extractAllFinancialEntries } from './categoryDefinitions';

export const INCOME_TYPES = [
  { key: 'salary', label: 'Salariu' },
  { key: 'donation', label: 'Donație' },
  { key: 'freelance', label: 'Freelance' },
  { key: 'rent_income', label: 'Chirie încasată' },
  { key: 'investment', label: 'Investiție' },
  { key: 'gift', label: 'Cadou primit' },
  { key: 'other_income', label: 'Alt venit' },
];

export const EXPENSE_TYPES = [
  { key: 'bill', label: 'Factură' },
  { key: 'food', label: 'Hrană' },
  { key: 'cleaning', label: 'Produse curățenie' },
  { key: 'personal', label: 'Produse personale' },
  { key: 'car', label: 'Mașină' },
  { key: 'rent', label: 'Chirie' },
  { key: 'health', label: 'Sănătate' },
  { key: 'education', label: 'Educație' },
  { key: 'entertainment', label: 'Divertisment' },
  { key: 'clothing', label: 'Îmbrăcăminte' },
  { key: 'transport', label: 'Transport' },
  { key: 'other_expense', label: 'Altă cheltuială' },
];

/**
 * Extrage toate intrările de venituri și cheltuieli din task-uri
 */
export function extractBudgetEntries(tasks, categories) {
  const budgetCat = categories.find((c) =>
    c.name?.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('buget')
  );
  if (!budgetCat) return { incomes: [], expenses: [] };

  const budgetTasks = tasks.filter((t) => t.categoryId === budgetCat.id);
  const incomes = [];
  const expenses = [];

  budgetTasks.forEach((task) => {
    (task.subTasks || []).forEach((st) => {
      if (typeof st === 'string') return;
      // Suma intră în buget doar la finalizarea subtaskului respectiv.
      if (!st.completed) return;
      // Medicamentele nu intră în buget — doar reminder automat.
      if (st.kind === 'medication') return;
      const dd = st.domainDetails || {};
      const items = Array.isArray(dd.financialItems) ? dd.financialItems : [];
      const date = st.completedAt || st.startsAt || task.dueDate || task.createdAt;

      if (items.length) {
        items.forEach((item, index) => {
          const amount = Number(item?.amount || 0);
          if (!(amount > 0)) return;
          const entry = {
            id: `${st.id}-item-${index}`,
            taskId: task.id,
            taskTitle: task.title,
            label: item.label || st.title,
            amount,
            date,
          };
          const isIncome = dd.budgetKind === 'income' || st.kind === 'income';
          if (isIncome) {
            incomes.push({
              ...entry,
              type: item.type || dd.incomeType || 'other_income',
              completed: !!st.completed,
            });
          } else {
            expenses.push({
              ...entry,
              type: item.type || dd.expenseType || 'other_expense',
              completed: !!st.completed,
            });
          }
        });
        return;
      }

      if (st.kind === 'income' || dd.budgetKind === 'income') {
        const amount = Number(dd.amount || dd.incomeAmount || 0);
        if (amount > 0) {
          incomes.push({
            id: st.id,
            taskId: task.id,
            taskTitle: task.title,
            label: st.title,
            amount,
            type: dd.incomeType || 'other_income',
            date,
            completed: !!st.completed,
          });
        }
      }

      if (st.kind === 'expense' || dd.budgetKind === 'expense') {
        const amount = Number(dd.amount || dd.expenseAmount || 0);
        if (amount > 0) {
          expenses.push({
            id: st.id,
            taskId: task.id,
            taskTitle: task.title,
            label: st.title,
            amount,
            type: dd.expenseType || 'other_expense',
            date,
            completed: !!st.completed,
          });
        }
      }
    });

    // Task-ul în sine poate fi venit/cheltuială — intră în buget doar la finalizare
    const dd = task.domainDetails || {};
    if (task.completed && dd.budgetKind === 'income' && Number(dd.amount) > 0) {
      incomes.push({
        id: task.id,
        taskId: task.id,
        taskTitle: task.title,
        label: task.title,
        amount: Number(dd.amount),
        type: dd.incomeType || 'other_income',
        date: task.completedAt || task.dueDate || task.createdAt,
        completed: !!task.completed,
      });
    }
    if (task.completed && dd.budgetKind === 'expense' && Number(dd.amount) > 0) {
      expenses.push({
        id: task.id,
        taskId: task.id,
        taskTitle: task.title,
        label: task.title,
        amount: Number(dd.amount),
        type: dd.expenseType || 'other_expense',
        date: task.completedAt || task.dueDate || task.createdAt,
        completed: !!task.completed,
      });
    }
  });

  return { incomes, expenses };
}

function findBudgetCategory(categories) {
  return categories.find((c) =>
    c.name?.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('buget')
  );
}

/**
 * Extrage intrările bugetare din TOATE task-urile:
 *  1. task-urile din categoria „Buget” (inclusiv sume la nivel de task);
 *  2. subtask-urile de venit/cheltuială finalizate din orice altă categorie
 *     (facturi, combustibil, revizii, chirii etc.).
 * Astfel, sumele introduse în orice subtask finalizat ajung în buget.
 */
export function extractAllBudgetEntries(tasks, categories) {
  const buget = extractBudgetEntries(tasks, categories);
  const budgetCat = findBudgetCategory(categories);
  const otherTasks = budgetCat
    ? tasks.filter((task) => task.categoryId !== budgetCat.id)
    : tasks;
  const others = extractAllFinancialEntries(otherTasks, categories);
  return {
    incomes: [...buget.incomes, ...others.incomes],
    expenses: [...buget.expenses, ...others.expenses],
  };
}

export function calcBudgetSummary(incomes, expenses) {
  const totalIncome = incomes.reduce((s, e) => s + e.amount, 0);
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
  const savings = totalIncome - totalExpense;
  return { totalIncome, totalExpense, savings };
}

export function filterByPeriod(entries, days) {
  if (days === 'all') return entries;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - Number(days));
  return entries.filter((e) => e.date && new Date(e.date) >= cutoff);
}

export function formatCurrency(amount) {
  return `${amount.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} lei`;
}
