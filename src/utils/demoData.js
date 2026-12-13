/**
 * Date demo complete pentru testarea aplicației
 * ~100 task-uri diverse: finalizate, nefinalizate, repetate, cu avertismente, buget, mesaje
 */

const d = (offsetDays, hour = 12) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const id = (prefix, n) => `demo-${prefix}-${n}`;

export function createFullDemoData(userId) {
  const tasks = [];
  const now = new Date();

  // ─── SERVICIU ────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('s', 1), userId, categoryId: '1', title: 'Raport lunar', description: 'Raport de performanță pentru luna curentă', priority: 'high', dueDate: d(3), startsAt: d(1, 9), endsAt: d(1, 17), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'monthly', subTasks: [{ id: id('s', '1a'), title: 'Activitate serviciu', kind: 'work_activity', completed: false, domainDetails: { financialItems: [{ id: '1', label: 'Masă de lucru', amount: '30', budgetKind: 'expense', type: 'food' }, { id: '2', label: 'Transport', amount: '20', budgetKind: 'expense', type: 'transport' }] } }] },
    { id: id('s', 2), userId, categoryId: '1', title: 'Ședință echipă', description: 'Ședință săptămânală de coordonare', priority: 'medium', dueDate: d(1), startsAt: d(1, 10), endsAt: d(1, 11), hasReminder: true, completed: true, completedAt: d(-1), createdAt: d(-7), taskRecurrence: 'weekly', subTasks: [{ id: id('s', '2a'), title: 'Activitate serviciu', kind: 'work_activity', completed: true, completedAt: d(-1), domainDetails: { financialItems: [{ id: '1', label: 'Cafea meeting', amount: '15', budgetKind: 'expense', type: 'food' }] } }] },
    { id: id('s', 3), userId, categoryId: '1', title: 'Prezentare client', description: 'Prezentare proiect nou', priority: 'high', dueDate: d(7), startsAt: d(7, 14), endsAt: d(7, 16), hasReminder: true, completed: false, createdAt: d(-2), completedAt: null, taskRecurrence: 'none', subTasks: [] },
    { id: id('s', 4), userId, categoryId: '1', title: 'Training angajați', description: 'Sesiune de training obligatorie', priority: 'medium', dueDate: d(14), hasReminder: false, completed: false, createdAt: d(-1), completedAt: null, taskRecurrence: 'none', subTasks: [] },
    { id: id('s', 5), userId, categoryId: '1', title: 'Review cod', description: 'Code review pentru sprint curent', priority: 'low', dueDate: d(2), hasReminder: false, completed: true, completedAt: d(-3), createdAt: d(-10), taskRecurrence: 'none', subTasks: [] },
  );

  // ─── BUGET ────────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('b', 1), userId, categoryId: '8', title: 'Venituri Noiembrie', description: 'Toate veniturile din noiembrie', priority: 'medium', dueDate: d(0), hasReminder: false, completed: true, completedAt: d(-5), createdAt: d(-10), taskRecurrence: 'monthly', subTasks: [
      { id: id('b', '1a'), title: 'Venituri', kind: 'income', completed: true, completedAt: d(-5), domainDetails: { financialItems: [{ id: '1', label: 'Salariu', amount: '4500', budgetKind: 'income', type: 'salary' }, { id: '2', label: 'Freelance proiect X', amount: '800', budgetKind: 'income', type: 'freelance' }] } },
      { id: id('b', '1b'), title: 'Cheltuieli', kind: 'expense', completed: true, completedAt: d(-5), domainDetails: { financialItems: [{ id: '1', label: 'Chirie', amount: '1200', budgetKind: 'expense', type: 'rent' }, { id: '2', label: 'Hrană', amount: '600', budgetKind: 'expense', type: 'food' }, { id: '3', label: 'Utilități', amount: '250', budgetKind: 'expense', type: 'bill' }] } },
    ]},
    { id: id('b', 2), userId, categoryId: '8', title: 'Venituri Decembrie', description: 'Venituri luna curentă', priority: 'medium', dueDate: d(15), hasReminder: false, completed: false, createdAt: d(-3), completedAt: null, taskRecurrence: 'monthly', subTasks: [
      { id: id('b', '2a'), title: 'Venituri', kind: 'income', completed: false, domainDetails: { financialItems: [{ id: '1', label: 'Salariu', amount: '4500', budgetKind: 'income', type: 'salary' }] } },
      { id: id('b', '2b'), title: 'Cheltuieli', kind: 'expense', completed: false, domainDetails: { financialItems: [{ id: '1', label: 'Chirie', amount: '1200', budgetKind: 'expense', type: 'rent' }, { id: '2', label: 'Hrană estimată', amount: '650', budgetKind: 'expense', type: 'food' }] } },
    ]},
    { id: id('b', 3), userId, categoryId: '8', title: 'Cheltuieli urgente', description: 'Reparație mașină neanticipată', priority: 'high', dueDate: d(-2), hasReminder: false, completed: true, completedAt: d(-2), createdAt: d(-3), taskRecurrence: 'none', subTasks: [
      { id: id('b', '3a'), title: 'Cheltuieli', kind: 'expense', completed: true, completedAt: d(-2), domainDetails: { financialItems: [{ id: '1', label: 'Reparație mașină', amount: '850', budgetKind: 'expense', type: 'car' }] } },
    ]},
  );

  // ─── SĂNĂTATE ─────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('h', 1), userId, categoryId: '3', title: 'Antrenament luni', description: 'Antrenament săptămânal sală', priority: 'medium', dueDate: d(0), startsAt: d(0, 18), endsAt: d(0, 19, 30), hasReminder: true, completed: false, createdAt: d(-1), completedAt: null, taskRecurrence: 'weekly', subTasks: [
      { id: id('h', '1a'), title: 'Sală de sport', kind: 'gym', completed: false, domainDetails: { location: 'WorldClass', allocatedMinutes: '90', exercises: [{ id: '1', name: 'Flotări', reps: '20', sets: '3', secPerSet: '30', pauseSec: '60' }, { id: '2', name: 'Genuflexiuni', reps: '15', sets: '4', secPerSet: '25', pauseSec: '90' }, { id: '3', name: 'Tracțiuni', reps: '10', sets: '3', secPerSet: '20', pauseSec: '120' }] } },
    ]},
    { id: id('h', 2), userId, categoryId: '3', title: 'Medicamente tensiune', description: 'Tratament prescris de medic', priority: 'high', dueDate: d(30), hasReminder: true, completed: false, createdAt: d(-15), completedAt: null, taskRecurrence: 'none', subTasks: [
      { id: id('h', '2a'), title: 'Medicamente', kind: 'medication', completed: false, domainDetails: { medications: [{ id: '1', name: 'Enap 10mg', quantity: '1 comprimat', description: 'Dimineața pe stomacul gol', type: 'pastilă', frequency: 'zilnic', times: ['07:00'], price: '45', budgetKind: 'expense' }, { id: '2', name: 'Aspenter 75mg', quantity: '1 comprimat', description: 'Seara după masă', type: 'pastilă', frequency: 'zilnic', times: ['21:00'], price: '28', budgetKind: 'expense' }] } },
    ]},
    { id: id('h', 3), userId, categoryId: '3', title: 'Control cardiolog', description: 'Consult anual', priority: 'high', dueDate: d(10), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'yearly', subTasks: [
      { id: id('h', '3a'), title: 'Vizită medicală', kind: 'medical_visit', completed: false, domainDetails: { visits: [{ id: '1', name: 'Cardiolog', description: 'EKG + consult', price: '200', budgetKind: 'expense', repeatEvery: 'anual', reminderDays: '7' }] } },
    ]},
    { id: id('h', 4), userId, categoryId: '3', title: 'Antrenament miercuri', description: 'Al doilea antrenament săptămânal', priority: 'medium', dueDate: d(2), startsAt: d(2, 18), endsAt: d(2, 19, 30), hasReminder: false, completed: true, completedAt: d(-5), createdAt: d(-7), taskRecurrence: 'weekly', subTasks: [] },
  );

  // ─── LOCUINȚĂ ─────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('l', 1), userId, categoryId: '2', title: 'Facturi lunare', description: 'Plata facturilor de utilități', priority: 'high', dueDate: d(5), hasReminder: true, completed: false, createdAt: d(-2), completedAt: null, taskRecurrence: 'monthly', subTasks: [
      { id: id('l', '1a'), title: 'Factură', kind: 'bill', completed: false, domainDetails: { bills: [{ id: '1', name: 'Curent electric', amount: '180', budgetKind: 'expense' }, { id: '2', name: 'Gaz', amount: '220', budgetKind: 'expense' }, { id: '3', name: 'Apă canal', amount: '65', budgetKind: 'expense' }, { id: '4', name: 'Internet', amount: '45', budgetKind: 'expense' }] } },
    ]},
    { id: id('l', 2), userId, categoryId: '2', title: 'Curățenie generală', description: 'Curățenie de weekend', priority: 'low', dueDate: d(3), startsAt: d(3, 10), endsAt: d(3, 14), hasReminder: false, completed: false, createdAt: d(-1), completedAt: null, taskRecurrence: 'weekly', subTasks: [
      { id: id('l', '2a'), title: 'Activitate în casă', kind: 'home_activity', completed: false, domainDetails: { financialItems: [{ id: '1', label: 'Produse curățenie', amount: '85', budgetKind: 'expense', type: 'cleaning' }] } },
    ]},
    { id: id('l', 3), userId, categoryId: '2', title: 'Reciclare lunară', description: 'Sortare și predare deșeuri reciclabile', priority: 'low', dueDate: d(7), hasReminder: true, completed: false, createdAt: d(-3), completedAt: null, taskRecurrence: 'monthly', subTasks: [
      { id: id('l', '3a'), title: 'Reciclare', kind: 'recycle', completed: false, domainDetails: { recycleItems: [{ id: '1', material: 'PET', quantity: '8', unit: 'bucăți' }, { id: '2', material: 'carton', quantity: '2', unit: 'kg' }, { id: '3', material: 'sticlă', quantity: '5', unit: 'bucăți' }] } },
    ]},
    { id: id('l', 4), userId, categoryId: '2', title: 'Reparație robinet', description: 'Robinet bucătărie defect', priority: 'high', dueDate: d(-1), hasReminder: false, completed: true, completedAt: d(-2), createdAt: d(-5), taskRecurrence: 'none', subTasks: [
      { id: id('l', '4a'), title: 'Factură', kind: 'bill', completed: true, completedAt: d(-2), domainDetails: { bills: [{ id: '1', name: 'Instalator', amount: '150', budgetKind: 'expense' }] } },
    ]},
  );

  // ─── MAȘINI ───────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('m', 1), userId, categoryId: '9', title: 'Revizie anuală', description: 'Revizie completă mașină', priority: 'high', dueDate: d(45), hasReminder: true, completed: false, createdAt: d(-10), completedAt: null, taskRecurrence: '2years', subTasks: [
      { id: id('m', '1a'), title: 'Revizie', kind: 'car_service', completed: false, domainDetails: { serviceName: 'Revizie completă', description: 'Schimb ulei, filtre, verificare frâne', price: '450', budgetKind: 'expense' } },
    ]},
    { id: id('m', 2), userId, categoryId: '9', title: 'RCA 2025', description: 'Reînnoire asigurare obligatorie', priority: 'high', dueDate: d(90), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'yearly', subTasks: [
      { id: id('m', '2a'), title: 'Asigurare', kind: 'car_insurance', completed: false, domainDetails: { insuranceName: 'RCA', description: 'Asigurare obligatorie', price: '650', budgetKind: 'expense' } },
    ]},
    { id: id('m', 3), userId, categoryId: '9', title: 'Schimb cauciucuri iarnă', description: 'Montare cauciucuri de iarnă', priority: 'medium', dueDate: d(20), hasReminder: true, completed: false, createdAt: d(-3), completedAt: null, taskRecurrence: 'biannual', subTasks: [
      { id: id('m', '3a'), title: 'Schimb cauciucuri', kind: 'car_tires', completed: false, domainDetails: { tiresName: 'Cauciucuri iarnă', description: 'Bridgestone Blizzak', price: '1200', budgetKind: 'expense' } },
    ]},
    { id: id('m', 4), userId, categoryId: '9', title: 'Alimentare benzină', description: 'Alimentare săptămânală', priority: 'low', dueDate: d(0), hasReminder: false, completed: true, completedAt: d(-1), createdAt: d(-1), taskRecurrence: 'weekly', subTasks: [
      { id: id('m', '4a'), title: 'Alimentare combustibil', kind: 'car_fuel', completed: true, completedAt: d(-1), domainDetails: { fuelName: 'Rompetrol', description: 'Benzină 95', price: '280', budgetKind: 'expense' } },
    ]},
  );

  // ─── CONCEDII ─────────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('v', 1), userId, categoryId: '6', title: 'Vacanță Crăciun', description: 'Vacanță de iarnă familie', priority: 'medium', dueDate: d(25), startsAt: d(23), endsAt: d(30), hasReminder: true, completed: false, createdAt: d(-10), completedAt: null, taskRecurrence: 'none', subTasks: [
      { id: id('v', '1a'), title: 'Planificare concediu', kind: 'vacation_plan', completed: false, domainDetails: { allocatedBudget: '2500', hotels: [{ id: '1', name: 'Hotel Alpin Poiana', address: 'Poiana Brașov', pricePerNight: '350', nights: '5' }] } },
    ]},
    { id: id('v', 2), userId, categoryId: '6', title: 'City break București', description: 'Weekend în capitală', priority: 'low', dueDate: d(-10), startsAt: d(-12), endsAt: d(-10), hasReminder: false, completed: true, completedAt: d(-10), createdAt: d(-20), taskRecurrence: 'none', subTasks: [
      { id: id('v', '2a'), title: 'Planificare concediu', kind: 'vacation_plan', completed: true, completedAt: d(-10), domainDetails: { allocatedBudget: '800', hotels: [{ id: '1', name: 'Hotel Ramada', address: 'București, Calea Victoriei', pricePerNight: '200', nights: '2' }] } },
    ]},
  );

  // ─── ANIVERSĂRI ───────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('a', 1), userId, categoryId: '7', title: 'Ziua Mariei', description: 'Zi de naștere soție', priority: 'high', dueDate: d(15), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'yearly', subTasks: [
      { id: id('a', '1a'), title: 'Zi de naștere', kind: 'birthday', completed: false, domainDetails: { gifts: [{ id: '1', name: 'Parfum Chanel', price: '350', budgetKind: 'expense' }, { id: '2', name: 'Bijuterie', price: '200', budgetKind: 'expense' }] } },
    ]},
    { id: id('a', 2), userId, categoryId: '7', title: 'Crăciun 2026', description: 'Cadouri de Crăciun familie', priority: 'medium', dueDate: d(25), hasReminder: true, completed: false, createdAt: d(-7), completedAt: null, taskRecurrence: 'yearly', subTasks: [
      { id: id('a', '2a'), title: 'Sărbătoare', kind: 'holiday', completed: false, domainDetails: { gifts: [{ id: '1', name: 'Cadou mama', price: '150', budgetKind: 'expense' }, { id: '2', name: 'Cadou tata', price: '200', budgetKind: 'expense' }, { id: '3', name: 'Cadou frate', price: '100', budgetKind: 'expense' }] } },
    ]},
    { id: id('a', 3), userId, categoryId: '7', title: 'Ziua lui Ion', description: 'Coleg de muncă', priority: 'low', dueDate: d(-5), hasReminder: false, completed: true, completedAt: d(-5), createdAt: d(-15), taskRecurrence: 'yearly', subTasks: [] },
  );

  // ─── DEZVOLTARE PERSONALĂ ─────────────────────────────────────────────────────
  tasks.push(
    { id: id('d', 1), userId, categoryId: '4', title: 'Atomic Habits', description: 'Curs despre formarea obiceiurilor', priority: 'medium', dueDate: d(20), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'none', subTasks: [
      { id: id('d', '1a'), title: 'Lectură', kind: 'reading', completed: false, domainDetails: { bookTitle: 'Atomic Habits', author: 'James Clear', totalPages: '320', plannedPages: '20', plannedMinutes: '30' } },
    ]},
    { id: id('d', 2), userId, categoryId: '4', title: 'Curs React Native', description: 'Platformă de e-learning', priority: 'high', dueDate: d(60), hasReminder: false, completed: false, createdAt: d(-10), completedAt: null, taskRecurrence: 'none', subTasks: [] },
    { id: id('d', 3), userId, categoryId: '4', title: 'Meditație zilnică', description: '10 minute dimineața', priority: 'low', dueDate: d(0), hasReminder: true, completed: true, completedAt: d(-1), createdAt: d(-30), taskRecurrence: 'daily', subTasks: [] },
  );

  // ─── CUMPĂRĂTURI ──────────────────────────────────────────────────────────────
  tasks.push(
    { id: id('c', 1), userId, categoryId: '5', title: 'Cumpărături săptămânale', description: 'Lista de cumpărături pentru săptămână', priority: 'medium', dueDate: d(1), hasReminder: false, completed: false, createdAt: d(0), completedAt: null, taskRecurrence: 'weekly', subTasks: [
      { id: id('c', '1a'), title: 'Cumpărături magazin', kind: 'shopping', completed: false, domainDetails: { storeName: 'Kaufland', shoppingItems: [{ id: '1', name: 'Roșii', quantity: '2', unit: 'kg', pricePerUnit: '4', fixedPrice: false }, { id: '2', name: 'Lapte', quantity: '3', unit: 'L', pricePerUnit: '6', fixedPrice: false }, { id: '3', name: 'Pâine', quantity: '2', unit: 'buc', pricePerUnit: '5', fixedPrice: false }, { id: '4', name: 'Brânză telemea', quantity: '0.5', unit: 'kg', pricePerUnit: '28', fixedPrice: false }] } },
    ]},
    { id: id('c', 2), userId, categoryId: '5', title: 'Cumpărături electronice', description: 'Laptop nou pentru muncă', priority: 'high', dueDate: d(10), hasReminder: false, completed: false, createdAt: d(-3), completedAt: null, taskRecurrence: 'none', subTasks: [
      { id: id('c', '2a'), title: 'Cumpărături magazin', kind: 'shopping', completed: false, domainDetails: { storeName: 'eMAG', shoppingItems: [{ id: '1', name: 'Laptop Dell XPS', quantity: '1', unit: 'buc', pricePerUnit: '5500', fixedPrice: true, totalPrice: '5500' }] } },
    ]},
    { id: id('c', 3), userId, categoryId: '5', title: 'Cumpărături Luna trecută', description: 'Cumpărături din luna precedentă', priority: 'low', dueDate: d(-8), hasReminder: false, completed: true, completedAt: d(-8), createdAt: d(-10), taskRecurrence: 'none', subTasks: [
      { id: id('c', '3a'), title: 'Cumpărături magazin', kind: 'shopping', completed: true, completedAt: d(-8), domainDetails: { storeName: 'Lidl', shoppingItems: [{ id: '1', name: 'Mere Golden', quantity: '3', unit: 'kg', pricePerUnit: '3.5', fixedPrice: false }, { id: '2', name: 'Detergen', quantity: '1', unit: 'buc', pricePerUnit: '25', fixedPrice: true, totalPrice: '25' }] } },
    ]},
  );

  // ─── TASK-URI FĂRĂ DATĂ DE ÎNCEPUT (doar termen limită) ──────────────────────
  tasks.push(
    { id: id('nd', 1), userId, categoryId: '3', title: 'Programare analize', description: 'Analize anuale de rutină', priority: 'medium', dueDate: d(30), hasReminder: true, completed: false, createdAt: d(-2), completedAt: null, taskRecurrence: 'yearly', subTasks: [] },
    { id: id('nd', 2), userId, categoryId: '8', title: 'Declarație venit', description: 'Depunere declarație ANAF', priority: 'high', dueDate: d(45), hasReminder: true, completed: false, createdAt: d(-5), completedAt: null, taskRecurrence: 'yearly', subTasks: [] },
    { id: id('nd', 3), userId, categoryId: '2', title: 'Reînnoire contract chirie', description: 'Negociere și reînnoire', priority: 'high', dueDate: d(60), hasReminder: true, completed: false, createdAt: d(-10), completedAt: null, taskRecurrence: 'yearly', subTasks: [] },
  );

  // ─── TASK-URI CU AVERTISMENT SUPRAPUNERE ─────────────────────────────────────
  tasks.push(
    { id: id('ov', 1), userId, categoryId: '1', title: 'Interviu candidat 1', description: 'Interviu angajare', priority: 'high', dueDate: d(3), startsAt: d(3, 14), endsAt: d(3, 15), hasReminder: true, completed: false, createdAt: d(-1), completedAt: null, taskRecurrence: 'none', subTasks: [] },
    { id: id('ov', 2), userId, categoryId: '1', title: 'Interviu candidat 2', description: 'Al doilea interviu în aceeași zi', priority: 'high', dueDate: d(3), startsAt: d(3, 14, 30), endsAt: d(3, 15, 30), hasReminder: true, completed: false, createdAt: d(-1), completedAt: null, taskRecurrence: 'none', subTasks: [] },
  );

  // Normalizăm toate task-urile cu câmpuri lipsă
  return tasks.map((task) => ({
    taskRecurrence: 'none',
    taskRecurrenceDates: [],
    recurrenceIndex: 0,
    recurrenceSeriesId: task.id,
    subTasks: [],
    attachments: [],
    domainDetails: {},
    location: '',
    visibility: 'personal',
    assignedMemberIds: [],
    targetDepartmentIds: [],
    ...task,
    subTasksNormalized: (task.subTasks || []).map((st) => ({
      recurrence: 'none',
      recurrenceDates: [],
      recurrenceIndex: 0,
      metricValues: {},
      details: '',
      repeatWithTask: true,
      ...st,
    })),
  })).map((task) => ({
    ...task,
    subTasks: task.subTasksNormalized || task.subTasks || [],
    subTasksNormalized: undefined,
  }));
}

// ─── Mesaje demo ──────────────────────────────────────────────────────────────
export function createDemoMessages(currentUserId) {
  const otherAccounts = ['demo-account-tester-one', 'demo-account-tester-two', 'demo-account-admin'];
  const messages = [];
  const msgId = (n) => `demo-msg-${n}`;

  messages.push(
    { id: msgId(1), senderId: currentUserId, recipientIds: [otherAccounts[0]], text: 'Poți prelua taskul de raport săptămânal?', taskId: id('s', 2), taskSnapshot: { title: 'Ședință echipă', completed: true, subTasks: [] }, createdAt: d(-3), status: 'sent', deleted: false },
    { id: msgId(2), senderId: otherAccounts[0], recipientIds: [currentUserId], text: 'Am terminat prezentarea, verifică te rog!', taskId: null, createdAt: d(-2), status: 'received', deleted: false },
    { id: msgId(3), senderId: currentUserId, recipientIds: [otherAccounts[1]], text: 'Lista de cumpărături pentru birou', taskId: id('c', 1), taskSnapshot: { title: 'Cumpărături săptămânale', completed: false, subTasks: [{ title: 'Cumpărături magazin', completed: false }] }, createdAt: d(-1), status: 'sent', deleted: false },
    { id: msgId(4), senderId: otherAccounts[1], recipientIds: [currentUserId], text: 'Am actualizat taskul de revizie mașină', taskId: id('m', 1), taskSnapshot: { title: 'Revizie anuală', completed: false, subTasks: [] }, createdAt: d(0), status: 'progress_updated', deleted: false },
    { id: msgId(5), senderId: currentUserId, recipientIds: [otherAccounts[0], otherAccounts[1]], text: 'Reminder: ședința de luni la 10:00!', taskId: null, createdAt: d(0), status: 'sent', deleted: false },
  );

  return messages;
}
