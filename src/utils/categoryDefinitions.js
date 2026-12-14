/**
 * Definiții complete pentru categoriile speciale și subtask-urile lor
 * Fiecare categorie are subtask-uri predefinite cu câmpuri specifice
 */

// ─── Tipuri de subtask-uri ────────────────────────────────────────────────────
export const SUBTASK_KINDS = {
  // Buget
  INCOME: 'income',
  EXPENSE: 'expense',

  // Locuință
  HOME_ACTIVITY: 'home_activity',
  BILL: 'bill',
  RECYCLE: 'recycle',

  // Mașini
  CAR_INSURANCE: 'car_insurance',
  CAR_SERVICE: 'car_service',
  CAR_TIRES: 'car_tires',
  CAR_FUEL: 'car_fuel',

  // Vacanțe
  VACATION_PLAN: 'vacation_plan',

  // Muncă
  WORK_ACTIVITY: 'work_activity',

  // Aniversări
  BIRTHDAY: 'birthday',
  HOLIDAY: 'holiday',

  // Sănătate
  GYM: 'gym',
  MEDICATION: 'medication',
  MEDICAL_VISIT: 'medical_visit',
  VICE: 'vice',

  // Studiu
  READING: 'reading',

  // Dezvoltare personală
  COURSE: 'course',
  PROPOSAL: 'proposal',

  // Cumpărături
  SHOPPING: 'shopping',
};

// ─── Presetele de subtask-uri per categorie ───────────────────────────────────
export const CATEGORY_PRESETS = {
  buget: [
    { title: 'Venituri', kind: SUBTASK_KINDS.INCOME },
    { title: 'Cheltuieli', kind: SUBTASK_KINDS.EXPENSE },
  ],
  locuinta: [
    { title: 'Activitate în casă', kind: SUBTASK_KINDS.HOME_ACTIVITY },
    { title: 'Factură', kind: SUBTASK_KINDS.BILL },
    { title: 'Reciclare', kind: SUBTASK_KINDS.RECYCLE },
  ],
  casa: [
    { title: 'Activitate în casă', kind: SUBTASK_KINDS.HOME_ACTIVITY },
    { title: 'Factură', kind: SUBTASK_KINDS.BILL },
    { title: 'Reciclare', kind: SUBTASK_KINDS.RECYCLE },
  ],
  masini: [
    { title: 'Asigurare', kind: SUBTASK_KINDS.CAR_INSURANCE },
    { title: 'Revizie', kind: SUBTASK_KINDS.CAR_SERVICE },
    { title: 'Schimb cauciucuri', kind: SUBTASK_KINDS.CAR_TIRES },
    { title: 'Alimentare combustibil', kind: SUBTASK_KINDS.CAR_FUEL },
  ],
  masina: [
    { title: 'Asigurare', kind: SUBTASK_KINDS.CAR_INSURANCE },
    { title: 'Revizie', kind: SUBTASK_KINDS.CAR_SERVICE },
    { title: 'Schimb cauciucuri', kind: SUBTASK_KINDS.CAR_TIRES },
    { title: 'Alimentare combustibil', kind: SUBTASK_KINDS.CAR_FUEL },
  ],
  vacanta: [
    { title: 'Planificare concediu', kind: SUBTASK_KINDS.VACATION_PLAN },
  ],
  'vacante': [
    { title: 'Planificare concediu', kind: SUBTASK_KINDS.VACATION_PLAN },
  ],
  concediu: [
    { title: 'Planificare concediu', kind: SUBTASK_KINDS.VACATION_PLAN },
  ],
  concedii: [
    { title: 'Planificare concediu', kind: SUBTASK_KINDS.VACATION_PLAN },
  ],
  munca: [
    { title: 'Activitate muncă', kind: SUBTASK_KINDS.WORK_ACTIVITY },
  ],
  serviciu: [
    { title: 'Activitate serviciu', kind: SUBTASK_KINDS.WORK_ACTIVITY },
  ],
  aniversari: [
    { title: 'Zi de naștere', kind: SUBTASK_KINDS.BIRTHDAY },
    { title: 'Sărbătoare', kind: SUBTASK_KINDS.HOLIDAY },
  ],
  sarbatori: [
    { title: 'Zi de naștere', kind: SUBTASK_KINDS.BIRTHDAY },
    { title: 'Sărbătoare', kind: SUBTASK_KINDS.HOLIDAY },
  ],
  sanatate: [
    { title: 'Sală de sport', kind: SUBTASK_KINDS.GYM },
    { title: 'Medicamente', kind: SUBTASK_KINDS.MEDICATION },
    { title: 'Vizită medicală', kind: SUBTASK_KINDS.MEDICAL_VISIT },
    { title: 'Viciuri', kind: SUBTASK_KINDS.VICE },
  ],
  studiu: [
    { title: 'Lectură', kind: SUBTASK_KINDS.READING },
  ],
  dezvoltarepersonala: [
    { title: 'Lectură', kind: SUBTASK_KINDS.READING },
    { title: 'Cursuri', kind: SUBTASK_KINDS.COURSE },
    { title: 'Propuneri', kind: SUBTASK_KINDS.PROPOSAL },
  ],
  cumparaturi: [
    { title: 'Cumpărături magazin', kind: SUBTASK_KINDS.SHOPPING },
  ],
  taskuriintreconturi: [
    { title: 'Task trimis altui cont', kind: SUBTASK_KINDS.WORK_ACTIVITY },
  ],
};

// ─── Tipuri pentru câmpuri financiare ────────────────────────────────────────
export const FINANCIAL_TYPES = {
  income: [
    { key: 'salary', label: 'Salariu' },
    { key: 'donation', label: 'Donație' },
    { key: 'freelance', label: 'Freelance' },
    { key: 'rent_income', label: 'Chirie încasată' },
    { key: 'investment', label: 'Investiție' },
    { key: 'gift_received', label: 'Cadou primit' },
    { key: 'refund', label: 'Rambursare' },
    { key: 'other_income', label: 'Alt venit' },
  ],
  expense: [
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
    { key: 'fuel', label: 'Combustibil' },
    { key: 'insurance', label: 'Asigurare' },
    { key: 'vacation', label: 'Vacanță' },
    { key: 'gift', label: 'Cadou' },
    { key: 'other_expense', label: 'Altă cheltuială' },
  ],
};

// ─── Normalizare nume categorie ───────────────────────────────────────────────
export function normalizeCategoryName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function getCategoryPresets(categoryName) {
  const normalized = normalizeCategoryName(categoryName);
  // Căutare exactă
  if (CATEGORY_PRESETS[normalized]) return CATEGORY_PRESETS[normalized];
  // Căutare parțială
  for (const key of Object.keys(CATEGORY_PRESETS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return CATEGORY_PRESETS[key];
    }
  }
  return [];
}

// ─── Subtask-uri care se finalizează automat la creare ────────────────────────
export const AUTO_COMPLETE_KINDS = new Set([
  // Buget — înregistrări contabile, nu activități de făcut
]);

// ─── Subtask-uri care nu necesită validare de suprapunere ─────────────────────
export const NO_OVERLAP_KINDS = new Set([
  SUBTASK_KINDS.INCOME,
  SUBTASK_KINDS.EXPENSE,
  SUBTASK_KINDS.CAR_FUEL,
  SUBTASK_KINDS.BIRTHDAY,
  SUBTASK_KINDS.HOLIDAY,
  SUBTASK_KINDS.MEDICATION,
  SUBTASK_KINDS.VICE,
  SUBTASK_KINDS.SHOPPING,
]);

// ─── Subtask-uri cu recurență automată ────────────────────────────────────────
export const AUTO_RECURRENCE = {
  [SUBTASK_KINDS.BIRTHDAY]: 'yearly',    // Anual
  [SUBTASK_KINDS.HOLIDAY]: 'yearly',     // Anual
  [SUBTASK_KINDS.CAR_SERVICE]: '2years', // La 2 ani
  [SUBTASK_KINDS.CAR_TIRES]: 'biannual', // De 2x pe an
  [SUBTASK_KINDS.CAR_INSURANCE]: 'yearly', // Anual
};

// ─── Reminder automat (zile înainte) ─────────────────────────────────────────
export const AUTO_REMINDER_DAYS = {
  [SUBTASK_KINDS.BIRTHDAY]: 7,
  [SUBTASK_KINDS.HOLIDAY]: 7,
  [SUBTASK_KINDS.CAR_SERVICE]: 14,
  [SUBTASK_KINDS.CAR_TIRES]: 14,
  [SUBTASK_KINDS.CAR_INSURANCE]: 14,
};

// ─── Extrage intrările financiare din toate task-urile ────────────────────────
export function extractAllFinancialEntries(tasks, categories) {
  const incomes = [];
  const expenses = [];

  tasks.forEach((task) => {
    const cat = categories.find((c) => c.id === task.categoryId);
    (task.subTasks || []).forEach((st) => {
      if (typeof st === 'string') return;
      const dd = st.domainDetails || {};
      const kind = st.kind;

      // IGNORĂM task-urile demo vechi care nu au kind explicit 'income'/'expense'
      // Ele folosesc metricValues cu total_cost etc. care nu sunt intrări bugetare reale
      if (!kind || kind === 'standard') return;

      // Suma intră în buget doar la finalizarea subtaskului respectiv.
      if (!st.completed) return;
      // Medicamentele nu intră în buget — doar reminder automat.
      if (kind === SUBTASK_KINDS.MEDICATION) return;

      // Venituri directe — doar subtask-uri cu kind='income' explicit
      if (kind === SUBTASK_KINDS.INCOME) {
        (dd.financialItems || [{ amount: dd.amount, label: st.title, type: dd.incomeType }])
          .filter((item) => Number(item?.amount) > 0)
          .forEach((item) => {
            incomes.push({
              id: `${st.id}-${item.label}`,
              taskId: task.id,
              taskTitle: task.title,
              label: item.label || st.title,
              amount: Number(item.amount),
              type: item.type || 'other_income',
              date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
              category: cat?.name || '',
              completed: !!st.completed,
            });
          });
      }

      // Cheltuieli directe — doar subtask-uri cu kind='expense' explicit
      if (kind === SUBTASK_KINDS.EXPENSE) {
        (dd.financialItems || [{ amount: dd.amount, label: st.title, type: dd.expenseType }])
          .filter((item) => Number(item?.amount) > 0)
          .forEach((item) => {
            expenses.push({
              id: `${st.id}-${item.label}`,
              taskId: task.id,
              taskTitle: task.title,
              label: item.label || st.title,
              amount: Number(item.amount),
              type: item.type || 'other_expense',
              date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
              category: cat?.name || '',
              completed: !!st.completed,
            });
          });
      }

      // Intrări de la alte categorii speciale (mașini, locuință etc.) la finalizare
      if (dd.finalAmount != null && dd.finalBudgetKind && st.completed) {
        const amount = Number(dd.finalAmount);
        if (amount > 0) {
          const entry = {
            id: `${st.id}-final`,
            taskId: task.id,
            taskTitle: task.title,
            label: st.title,
            amount,
            type: dd.finalType || (dd.finalBudgetKind === 'income' ? 'other_income' : 'other_expense'),
            date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
            category: cat?.name || '',
            completed: true,
          };
          if (dd.finalBudgetKind === 'income') incomes.push(entry);
          else expenses.push(entry);
        }
      }

      // Facturi și activități casă cu budgetKind explicit
      if (dd.budgetKind === 'income' && Number(dd.amount) > 0 && kind !== 'standard') {
        incomes.push({
          id: `${st.id}-dd`,
          taskId: task.id,
          taskTitle: task.title,
          label: st.title,
          amount: Number(dd.amount),
          type: 'other_income',
          date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
          category: cat?.name || '',
          completed: !!st.completed,
        });
      }
      if (dd.budgetKind === 'expense' && Number(dd.amount) > 0 && kind !== 'standard') {
        expenses.push({
          id: `${st.id}-dd`,
          taskId: task.id,
          taskTitle: task.title,
          label: st.title,
          amount: Number(dd.amount),
          type: 'other_expense',
          date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
          category: cat?.name || '',
          completed: !!st.completed,
        });
      }

      // Facturi cu bills array
      if (kind === 'bill' && Array.isArray(dd.bills)) {
        dd.bills.forEach((bill) => {
          const amount = Number(bill.amount);
          if (amount <= 0) return;
          const entry = {
            id: `${st.id}-bill-${bill.id}`,
            taskId: task.id,
            taskTitle: task.title,
            label: bill.name || st.title,
            amount,
            type: bill.budgetKind === 'income' ? 'other_income' : 'bill',
            date: st.completedAt || task.completedAt || task.dueDate || task.createdAt,
            category: cat?.name || '',
            completed: !!st.completed,
          };
          if (bill.budgetKind === 'income') incomes.push(entry);
          else expenses.push(entry);
        });
      }
    });
  });

  return { incomes, expenses };
}
