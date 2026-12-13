/**
 * Date demo complete — 100+ task-uri cu 6+ apariții per serie
 * Buget fluctuant cu plusuri și minusuri dar total pozitiv
 * Subtask-uri cu nume identice pentru comparare cross-task
 */

const d = (offsetDays, hour = 12, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

const tid = (prefix, n) => `demo-${prefix}-${n}`;
const sid = (prefix, n, s) => `demo-${prefix}-${n}-st-${s}`;

// Generează o serie de task-uri repetate cu același recurrenceSeriesId
function makeSeries(
  prefix,
  catId,
  title,
  description,
  priority,
  recurrence,
  count,
  baseOffset,
  domainFn,
  subTasksFn,
) {
  return Array.from({ length: count }, (_, i) => {
    const offset =
      baseOffset -
      (count - 1 - i) *
        (recurrence === "weekly" ? 7 : recurrence === "daily" ? 1 : 30);
    const isCompleted = i < count - 1; // ultimul e nefinalizat
    const taskId = tid(prefix, `${i + 1}`);
    return {
      id: taskId,
      categoryId: catId,
      title,
      description,
      priority,
      dueDate: d(offset),
      startsAt: null,
      endsAt: null,
      hasReminder: i === 0,
      completed: isCompleted,
      completedAt: isCompleted ? d(offset) : null,
      createdAt: d(offset - 1),
      taskRecurrence: recurrence,
      taskRecurrenceInterval: 1,
      taskRecurrenceDates: [],
      recurrenceSeriesId: tid(prefix, "series"),
      recurrenceIndex: i,
      subTasks: subTasksFn ? subTasksFn(i, taskId) : [],
      attachments: [],
      domainDetails: domainFn ? domainFn(i) : {},
      location: "",
      visibility: "personal",
      assignedMemberIds: [],
      targetDepartmentIds: [],
    };
  });
}

export function createFullDemoData() {
  const tasks = [];

  // ─── SERVICIU — 8 apariții săptămânale ───────────────────────────────────────
  tasks.push(
    ...makeSeries(
      "svc",
      "1",
      "Zi de lucru",
      "Activitate zilnică la serviciu",
      "medium",
      "weekly",
      8,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("svc", i + 1, 1),
          title: "Activitate serviciu",
          kind: "work_activity",
          completed: i < 7,
          completedAt: i < 7 ? d(-(7 - i) * 7) : null,
          domainDetails: {
            financialItems: [
              {
                id: "1",
                label: "Masă de prânz",
                amount: String(25 + (i % 3) * 5),
                budgetKind: "expense",
                type: "food",
              },
              {
                id: "2",
                label: "Transport",
                amount: String(15 + (i % 2) * 5),
                budgetKind: "expense",
                type: "transport",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── SERVICIU — salariu lunar, 6 luni ────────────────────────────────────────
  tasks.push(
    ...makeSeries(
      "sal",
      "1",
      "Salariu lunar",
      "Încasare salariu",
      "high",
      "monthly",
      6,
      -5,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("sal", i + 1, 1),
          title: "Venituri",
          kind: "income",
          completed: i < 5,
          completedAt: i < 5 ? d(-(5 - i) * 30) : null,
          domainDetails: {
            financialItems: [
              {
                id: "1",
                label: "Salariu net",
                amount: String(4500 + (i % 3) * 200),
                budgetKind: "income",
                type: "salary",
              },
              ...(i % 2 === 0
                ? [
                    {
                      id: "2",
                      label: "Bonus",
                      amount: String(300 + i * 50),
                      budgetKind: "income",
                      type: "other_income",
                    },
                  ]
                : []),
            ],
          },
        },
      ],
    ),
  );

  // ─── SĂNĂTATE — antrenament, 8 apariții ──────────────────────────────────────
  tasks.push(
    ...makeSeries(
      "gym",
      "3",
      "Antrenament sală",
      "Antrenament săptămânal",
      "medium",
      "weekly",
      8,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("gym", i + 1, 1),
          title: "Sală de sport",
          kind: "gym",
          completed: i < 7,
          completedAt: i < 7 ? d(-(7 - i) * 7) : null,
          domainDetails: {
            location: "WorldClass",
            allocatedMinutes: "90",
            exercises: [
              {
                id: "1",
                name: "Flotări",
                reps: String(15 + i),
                sets: "3",
                secPerSet: "30",
                pauseSec: "60",
              },
              {
                id: "2",
                name: "Genuflexiuni",
                reps: String(20 + i * 2),
                sets: "4",
                secPerSet: "25",
                pauseSec: "90",
              },
              {
                id: "3",
                name: "Tracțiuni",
                reps: String(8 + i),
                sets: "3",
                secPerSet: "20",
                pauseSec: "120",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── SĂNĂTATE — medicamente zilnice, 7 apariții ───────────────────────────────
  tasks.push(
    ...makeSeries(
      "med",
      "3",
      "Medicamente tensiune",
      "Tratament zilnic prescris",
      "high",
      "daily",
      7,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("med", i + 1, 1),
          title: "Medicamente",
          kind: "medication",
          completed: i < 6,
          completedAt: i < 6 ? d(-(6 - i)) : null,
          domainDetails: {
            medications: [
              {
                id: "1",
                name: "Enap 10mg",
                quantity: "1 comprimat",
                type: "pastilă",
                frequency: "zilnic",
                times: ["07:00"],
                price: i === 0 ? "45" : "0",
                budgetKind: "expense",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── CUMPĂRĂTURI — săptămânale, 8 apariții ───────────────────────────────────
  tasks.push(
    ...makeSeries(
      "shop",
      "5",
      "Cumpărături săptămânale",
      "Lista săptămânală",
      "medium",
      "weekly",
      8,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("shop", i + 1, 1),
          title: "Cumpărături magazin",
          kind: "shopping",
          completed: i < 7,
          completedAt: i < 7 ? d(-(7 - i) * 7) : null,
          domainDetails: {
            storeName: [
              "Kaufland",
              "Lidl",
              "Carrefour",
              "Auchan",
              "Kaufland",
              "Lidl",
              "Carrefour",
              "Auchan",
            ][i],
            shoppingItems: [
              {
                id: "1",
                name: "Roșii",
                quantity: String(1 + (i % 3)),
                unit: "kg",
                pricePerUnit: String(4 + (i % 2)),
                fixedPrice: false,
              },
              {
                id: "2",
                name: "Lapte",
                quantity: "2",
                unit: "L",
                pricePerUnit: "6",
                fixedPrice: false,
              },
              {
                id: "3",
                name: "Pâine",
                quantity: String(1 + (i % 2)),
                unit: "buc",
                pricePerUnit: "5",
                fixedPrice: false,
              },
              {
                id: "4",
                name: "Brânză",
                quantity: "0.5",
                unit: "kg",
                pricePerUnit: String(28 + i * 2),
                fixedPrice: false,
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── LOCUINȚĂ — facturi lunare, 6 luni ───────────────────────────────────────
  tasks.push(
    ...makeSeries(
      "bill",
      "2",
      "Facturi lunare",
      "Plata utilităților",
      "high",
      "monthly",
      6,
      5,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("bill", i + 1, 1),
          title: "Factură",
          kind: "bill",
          completed: i < 5,
          completedAt: i < 5 ? d(-(5 - i) * 30) : null,
          domainDetails: {
            bills: [
              {
                id: "1",
                name: "Curent",
                amount: String(150 + (i % 3) * 30),
                budgetKind: "expense",
              },
              {
                id: "2",
                name: "Gaz",
                amount: String(180 + (i % 4) * 20),
                budgetKind: "expense",
              },
              { id: "3", name: "Apă", amount: "65", budgetKind: "expense" },
              {
                id: "4",
                name: "Internet",
                amount: "45",
                budgetKind: "expense",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── LOCUINȚĂ — reciclare lunară, 6 apariții ─────────────────────────────────
  tasks.push(
    ...makeSeries(
      "rec",
      "2",
      "Reciclare lunară",
      "Sortare deșeuri reciclabile",
      "low",
      "monthly",
      6,
      7,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("rec", i + 1, 1),
          title: "Reciclare",
          kind: "recycle",
          completed: i < 5,
          completedAt: i < 5 ? d(-(5 - i) * 30) : null,
          domainDetails: {
            recycleItems: [
              {
                id: "1",
                material: "PET",
                quantity: String(5 + i * 2),
                unit: "bucăți",
              },
              {
                id: "2",
                material: "carton",
                quantity: String(1 + (i % 3)),
                unit: "kg",
              },
              {
                id: "3",
                material: "sticlă",
                quantity: String(3 + i),
                unit: "bucăți",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── MAȘINI — alimentare, 8 apariții ─────────────────────────────────────────
  tasks.push(
    ...makeSeries(
      "fuel",
      "9",
      "Alimentare combustibil",
      "Alimentare săptămânală",
      "low",
      "weekly",
      8,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("fuel", i + 1, 1),
          title: "Alimentare combustibil",
          kind: "car_fuel",
          completed: i < 7,
          completedAt: i < 7 ? d(-(7 - i) * 7) : null,
          domainDetails: {
            fuelName: [
              "OMV",
              "Rompetrol",
              "MOL",
              "Petrom",
              "OMV",
              "Rompetrol",
              "MOL",
              "Petrom",
            ][i],
            price: String(220 + (i % 4) * 20),
            budgetKind: "expense",
          },
        },
      ],
    ),
  );

  // ─── CONCEDII — 2 vacanțe cu 2 apariții fiecare ──────────────────────────────
  tasks.push(
    ...makeSeries(
      "vac",
      "6",
      "Vacanță vară",
      "Concediu anual de vară",
      "medium",
      "yearly",
      2,
      -60,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("vac", i + 1, 1),
          title: "Planificare concediu",
          kind: "vacation_plan",
          completed: i === 0,
          completedAt: i === 0 ? d(-60) : null,
          domainDetails: {
            allocatedBudget: "3000",
            hotels: [
              {
                id: "1",
                name: i === 0 ? "Hotel Mara Sinaia" : "Hotel Capitol Constanța",
                address: i === 0 ? "Sinaia" : "Constanța",
                pricePerNight: String(280 + i * 40),
                nights: "5",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── ANIVERSĂRI — zi de naștere anuală, 3 apariții ───────────────────────────
  tasks.push(
    ...makeSeries(
      "bday",
      "7",
      "Ziua Mariei",
      "Zi de naștere soție",
      "high",
      "yearly",
      3,
      15,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("bday", i + 1, 1),
          title: "Zi de naștere",
          kind: "birthday",
          completed: i < 2,
          completedAt: i < 2 ? d(-(2 - i) * 365) : null,
          domainDetails: {
            gifts: [
              {
                id: "1",
                name: "Parfum",
                price: String(200 + i * 50),
                budgetKind: "expense",
              },
              {
                id: "2",
                name: "Bijuterie",
                price: String(150 + i * 30),
                budgetKind: "expense",
              },
            ],
          },
        },
      ],
    ),
  );

  // ─── DEZVOLTARE PERSONALĂ — lectură, 6 apariții ──────────────────────────────
  tasks.push(
    ...makeSeries(
      "read",
      "4",
      "Lectură zilnică",
      "Program de citit",
      "low",
      "daily",
      6,
      0,
      (i) => ({}),
      (i, tid) => [
        {
          id: sid("read", i + 1, 1),
          title: "Lectură",
          kind: "reading",
          completed: i < 5,
          completedAt: i < 5 ? d(-(5 - i)) : null,
          domainDetails: {
            bookTitle: "Atomic Habits",
            author: "James Clear",
            totalPages: "320",
            plannedPages: String(20 + i * 2),
            plannedMinutes: "30",
          },
        },
      ],
    ),
  );

  // ─── BUGET — fluctuant pe plus și minus dar total pozitiv ────────────────────
  // Venituri mari, cheltuieli variabile
  const bugetData = [
    { month: -5, income: 5300, expenses: [1200, 600, 250, 45, 180] }, // +3025
    { month: -4, income: 4500, expenses: [1200, 580, 265, 45, 150] }, // +2260
    { month: -3, income: 5800, expenses: [1200, 650, 280, 45, 850] }, // +2775 (reparatie)
    { month: -2, income: 4500, expenses: [1200, 620, 240, 45, 200] }, // +2195
    { month: -1, income: 6200, expenses: [1200, 700, 260, 45, 300] }, // +3695 (bonus)
    { month: 0, income: 4500, expenses: [1200, 630, 255, 45, 450] }, // +1920
  ];

  bugetData.forEach((bd, i) => {
    const taskId = tid("budget", i + 1);
    tasks.push({
      id: taskId,
      categoryId: "8",
      title: "Buget lunar",
      description: `Venituri și cheltuieli luna ${i + 1}`,
      priority: "medium",
      dueDate: d(bd.month * 30 + 15),
      hasReminder: false,
      completed: i < 5,
      completedAt: i < 5 ? d(bd.month * 30 + 15) : null,
      createdAt: d(bd.month * 30),
      taskRecurrence: "monthly",
      taskRecurrenceInterval: 1,
      taskRecurrenceDates: [],
      recurrenceSeriesId: tid("budget", "series"),
      recurrenceIndex: i,
      subTasks: [
        {
          id: sid("budget", i + 1, "inc"),
          title: "Venituri",
          kind: "income",
          completed: i < 5,
          completedAt: i < 5 ? d(bd.month * 30 + 15) : null,
          domainDetails: {
            financialItems: [
              {
                id: "1",
                label: "Salariu",
                amount: String(bd.income - (i % 2 === 0 ? 800 : 0)),
                budgetKind: "income",
                type: "salary",
              },
              ...(i % 2 === 0
                ? [
                    {
                      id: "2",
                      label: i === 4 ? "Bonus anual" : "Freelance",
                      amount: String(i === 4 ? 1700 : 800),
                      budgetKind: "income",
                      type: i === 4 ? "other_income" : "freelance",
                    },
                  ]
                : []),
            ],
          },
        },
        {
          id: sid("budget", i + 1, "exp"),
          title: "Cheltuieli",
          kind: "expense",
          completed: i < 5,
          completedAt: i < 5 ? d(bd.month * 30 + 15) : null,
          domainDetails: {
            financialItems: [
              {
                id: "1",
                label: "Chirie",
                amount: String(bd.expenses[0]),
                budgetKind: "expense",
                type: "rent",
              },
              {
                id: "2",
                label: "Hrană",
                amount: String(bd.expenses[1]),
                budgetKind: "expense",
                type: "food",
              },
              {
                id: "3",
                label: "Utilități",
                amount: String(bd.expenses[2]),
                budgetKind: "expense",
                type: "bill",
              },
              {
                id: "4",
                label: "Internet",
                amount: String(bd.expenses[3]),
                budgetKind: "expense",
                type: "bill",
              },
              {
                id: "5",
                label: i === 2 ? "Reparație mașină" : "Diverse",
                amount: String(bd.expenses[4]),
                budgetKind: "expense",
                type: i === 2 ? "car" : "other_expense",
              },
            ],
          },
        },
      ],
      attachments: [],
      domainDetails: {},
      location: "",
      visibility: "personal",
      assignedMemberIds: [],
      targetDepartmentIds: [],
    });
  });

  // ─── TASK-URI FĂRĂ DATĂ ÎNCEPUT (doar termen limită) ──────────────────────────
  tasks.push(
    {
      id: tid("nd", 1),
      categoryId: "3",
      title: "Programare analize anuale",
      description: "Analize de rutină",
      priority: "medium",
      dueDate: d(30),
      hasReminder: true,
      completed: false,
      createdAt: d(-2),
      taskRecurrence: "yearly",
      recurrenceSeriesId: tid("nd", "1s"),
      recurrenceIndex: 0,
      subTasks: [],
      attachments: [],
      domainDetails: {},
      location: "",
      visibility: "personal",
      assignedMemberIds: [],
      targetDepartmentIds: [],
    },
    {
      id: tid("nd", 2),
      categoryId: "8",
      title: "Declarație venit ANAF",
      description: "Depunere declarație",
      priority: "high",
      dueDate: d(45),
      hasReminder: true,
      completed: false,
      createdAt: d(-5),
      taskRecurrence: "yearly",
      recurrenceSeriesId: tid("nd", "2s"),
      recurrenceIndex: 0,
      subTasks: [],
      attachments: [],
      domainDetails: {},
      location: "",
      visibility: "personal",
      assignedMemberIds: [],
      targetDepartmentIds: [],
    },
    {
      id: tid("nd", 3),
      categoryId: "9",
      title: "Reînnoire RCA",
      description: "Asigurare obligatorie",
      priority: "high",
      dueDate: d(90),
      hasReminder: true,
      completed: false,
      createdAt: d(-10),
      taskRecurrence: "yearly",
      recurrenceSeriesId: tid("nd", "3s"),
      recurrenceIndex: 0,
      subTasks: [
        {
          id: sid("nd", 3, 1),
          title: "Asigurare",
          kind: "car_insurance",
          completed: false,
          domainDetails: {
            insuranceName: "RCA 2027",
            price: "680",
            budgetKind: "expense",
          },
        },
      ],
      attachments: [],
      domainDetails: {},
      location: "",
      visibility: "personal",
      assignedMemberIds: [],
      targetDepartmentIds: [],
    },
  );

  return tasks;
}

export function createDemoMessages(currentUserId) {
  const others = [
    "demo-account-tester-one",
    "demo-account-tester-two",
    "demo-account-admin",
  ];
  return [
    {
      id: "demo-msg-1",
      senderId: currentUserId,
      recipientIds: [others[0]],
      text: "Poți prelua raportul săptămânal?",
      taskId: tid("svc", "2"),
      taskSnapshot: { title: "Zi de lucru", completed: true, subTasks: [] },
      createdAt: d(-3),
      status: "sent",
      deleted: false,
    },
    {
      id: "demo-msg-2",
      senderId: others[0],
      recipientIds: [currentUserId],
      text: "Am terminat prezentarea!",
      taskId: null,
      createdAt: d(-2),
      status: "received",
      deleted: false,
    },
    {
      id: "demo-msg-3",
      senderId: currentUserId,
      recipientIds: [others[1]],
      text: "Lista de cumpărături pentru birou",
      taskId: tid("shop", "1"),
      taskSnapshot: {
        title: "Cumpărături săptămânale",
        completed: false,
        subTasks: [{ title: "Cumpărături magazin", completed: false }],
      },
      createdAt: d(-1),
      status: "sent",
      deleted: false,
    },
    {
      id: "demo-msg-4",
      senderId: others[1],
      recipientIds: [currentUserId],
      text: "Am actualizat facturile",
      taskId: tid("bill", "1"),
      taskSnapshot: { title: "Facturi lunare", completed: true, subTasks: [] },
      createdAt: d(0),
      status: "progress_updated",
      deleted: false,
    },
    {
      id: "demo-msg-5",
      senderId: currentUserId,
      recipientIds: [others[0], others[1]],
      text: "Reminder ședință luni 10:00!",
      taskId: null,
      createdAt: d(0),
      status: "sent",
      deleted: false,
    },
  ];
}
