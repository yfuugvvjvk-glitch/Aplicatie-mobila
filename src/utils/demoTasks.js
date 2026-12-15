import { DEMO_TEST_ACCOUNTS } from './demoAccounts';

const dateAtOffset = (days, hour = 12, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

export function createDemoAnalyticsTasks() {
  const examples = [
    {
      categoryId: '1',
      title: 'Zi de lucru',
      description: 'Exemplu de durată și sarcini urmărite.',
      subTaskTitle: 'Sarcini de proiect',
      location: 'Birou',
      plan: { duration_minutes: 180, tasks_completed: 4 },
      actual: (index) => ({ duration_minutes: index ? 165 : 210, tasks_completed: index ? 5 : 3 }),
    },
    {
      categoryId: '2',
      title: 'Curățenie acasă',
      description: 'Exemplu de comparație a duratei activităților casnice.',
      subTaskTitle: 'Șters praful',
      location: 'Apartament',
      plan: { duration_minutes: 30 },
      actual: (index) => ({ duration_minutes: index ? 18 : 27 }),
    },
    {
      categoryId: '3',
      title: 'Antrenament',
      description: 'Exemplu de exerciții înregistrate separat.',
      subTaskTitle: 'Exerciții',
      location: 'Sală',
      health: true,
    },
    {
      categoryId: '4',
      title: 'Sesiune de lectură',
      description: 'Exemplu de pagini și timp de citire.',
      subTaskTitle: 'Citit',
      location: 'Bibliotecă',
      details: { bookTitle: 'Jurnal de lectură', pagesRead: 25, totalPages: 280 },
      plan: { pages_read: 20, total_pages: 280, study_minutes: 45 },
      actual: (index) => ({ pages_read: index ? 30 : 18, study_minutes: index ? 42 : 55 }),
    },
    {
      categoryId: '5',
      title: 'Cumpărături alimentare',
      description: 'Exemplu de listă, locație și comparație de preț.',
      subTaskTitle: 'Cumpărături',
      location: 'Magazin alimentar',
      details: { shoppingItems: [{ name: 'Roșii', quantity: '2 kg', unitPrice: 4, estimatedPrice: 8 }], plannedTotalCost: 8 },
      actual: (index) => ({ total_cost: index ? 7 : 9, items_count: 1 }),
    },
    {
      categoryId: '6',
      title: 'Excursie de o zi',
      description: 'Exemplu de timp petrecut și evaluare.',
      subTaskTitle: 'Plimbare',
      location: 'Brașov',
      details: { activities: 'Plimbare în centrul orașului' },
      plan: { duration_minutes: 120 },
      actual: (index) => ({ duration_minutes: index ? 135 : 110, rating: index ? 5 : 4 }),
    },
    {
      categoryId: '7',
      title: 'Cadouri pentru familie',
      description: 'Exemplu de costuri de sărbători.',
      subTaskTitle: 'Cadou',
      location: 'Librărie',
      details: { giftName: 'Carte', giftStore: 'Librărie', giftPrice: 55 },
      actual: (index) => ({ actual_cost: index ? 49 : 62, quantity: 1 }),
    },
  ];

  return examples.flatMap((example, categoryIndex) => [0, 1].map((index) => {
    const daysAgo = index
      ? 2 + (categoryIndex % 2)
      : 5 + (categoryIndex % 2);
    const startedAt = dateAtOffset(-daysAgo, 9 + (categoryIndex % 4));
    const completedAt = dateAtOffset(-daysAgo, 10 + (categoryIndex % 4));
    const taskId = `demo-analytics-${example.categoryId}-${index}`;
    const actualMetricValues = example.health
      ? {
        'healthExercise:demo-exercise-pushups:reps': index ? 13 : 10,
        'healthExercise:demo-exercise-pushups:rounds': 3,
        'healthExercise:demo-exercise-pushups:seconds': index ? 18 : 23,
        'healthExercise:demo-exercise-pushups:pause_seconds': 10,
        'healthExercise:demo-exercise-squats:reps': index ? 11 : 8,
        'healthExercise:demo-exercise-squats:rounds': 3,
        'healthExercise:demo-exercise-squats:seconds': index ? 16 : 20,
        'healthExercise:demo-exercise-squats:pause_seconds': 8,
      }
      : example.actual(index);
    const healthExercises = example.health
      ? [
        { id: 'demo-exercise-pushups', name: 'Flotări', repsPerRound: 12, rounds: 3, secondsPerRound: 20, pauseSeconds: 10 },
        { id: 'demo-exercise-squats', name: 'Genuflexiuni', repsPerRound: 10, rounds: 3, secondsPerRound: 18, pauseSeconds: 8 },
      ]
      : [];
    const domainDetails = {
      location: example.location,
      ...(example.details || {}),
      ...(healthExercises.length ? { healthExercises } : {}),
    };
    const plannedMetricValues = example.health
      ? { duration_minutes: 2.5 }
      : example.plan || {};
    const subTask = {
      id: `${taskId}-subtask`,
      title: example.subTaskTitle,
      completed: true,
      startsAt: startedAt,
      endsAt: completedAt,
      completedAt,
      details: example.health ? 'Antrenament înregistrat pentru demonstrarea progresului.' : '',
      domainDetails,
      metricValues: plannedMetricValues,
      ...(example.categoryId === '6' ? { rating: actualMetricValues.rating } : {}),
      completionReview: {
        completed: true,
        plannedMetricValues,
        actualMetricValues,
        actualShoppingItems: example.categoryId === '5'
          ? [{ name: 'Roșii', quantity: '2 kg', unitPrice: index ? 3.5 : 4.5, estimatedPrice: index ? 7 : 9 }]
          : [],
        reviewedAt: completedAt,
        note: 'Înregistrare demonstrativă pentru grafice și comparații.',
      },
    };
    return {
      id: taskId,
      title: `${example.title} · exemplul ${index + 1}`,
      description: example.description,
      priority: index ? 'medium' : 'low',
      categoryId: example.categoryId,
      dueDate: completedAt,
      startsAt: startedAt,
      endsAt: completedAt,
      subTasks: [subTask],
      location: example.location,
      domainDetails,
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: true,
      createdAt: startedAt,
      completedAt,
    };
  }));
}

export function createDemoTasks() {
  const createdAt = dateAtOffset(-7, 9);
  return [
    {
      id: 'demo-task-health',
      title: 'Antrenament acasă',
      description: 'Flotări și genuflexiuni; notează durata și repetările.',
      priority: 'medium',
      categoryId: '3',
      dueDate: dateAtOffset(0, 18),
      startsAt: dateAtOffset(0, 17),
      endsAt: dateAtOffset(0, 18),
      subTasks: [
        {
          id: 'demo-sub-health-pushups',
          title: 'Flotări',
          completed: false,
          startsAt: dateAtOffset(0, 17),
          endsAt: dateAtOffset(0, 17, 10),
          metricValues: { duration_minutes: 2 },
          domainDetails: {
            healthExercises: [
              { id: 'demo-active-pushups', name: 'Flotări', repsPerRound: 10, rounds: 3, secondsPerRound: 20, pauseSeconds: 10 },
            ],
          },
        },
        {
          id: 'demo-sub-health-squats',
          title: 'Genuflexiuni',
          completed: false,
          startsAt: dateAtOffset(0, 17, 10),
          endsAt: dateAtOffset(0, 17, 20),
          metricValues: { duration_minutes: 2 },
          domainDetails: {
            healthExercises: [
              { id: 'demo-active-squats', name: 'Genuflexiuni', repsPerRound: 12, rounds: 2, secondsPerRound: 25, pauseSeconds: 10 },
            ],
          },
        },
        { id: 'demo-sub-health-warmup', title: 'Încălzire și întindere', completed: false, startsAt: dateAtOffset(0, 17, 20), endsAt: dateAtOffset(0, 18) },
      ],
      location: 'Acasă',
      domainDetails: { location: 'Acasă' },
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
    },
    {
      id: 'demo-task-work',
      title: 'Revizuire documentație',
      description: 'Verifică cerințele și actualizează lista de observații.',
      priority: 'high',
      categoryId: '1',
      dueDate: dateAtOffset(1, 16),
      startsAt: null,
      endsAt: null,
      subTasks: [
        { id: 'demo-sub-work-read', title: 'Citire cerințe', completed: false },
        { id: 'demo-sub-work-notes', title: 'Actualizare observații', completed: false },
      ],
      location: 'Birou',
      domainDetails: { location: 'Birou' },
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
    },
    {
      id: 'demo-task-study',
      title: 'Citește un capitol',
      description: 'Înregistrează paginile citite și timpul alocat.',
      priority: 'low',
      categoryId: '4',
      dueDate: dateAtOffset(2, 20),
      startsAt: null,
      endsAt: null,
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
      subTasks: [
        { id: 'demo-sub-study-read', title: 'Citire capitol', completed: false },
        { id: 'demo-sub-study-notes', title: 'Note și rezumat', completed: false },
      ],
      location: 'Bibliotecă',
      domainDetails: { location: 'Bibliotecă' },
    },
    {
      id: 'demo-task-shopping',
      title: 'Cumpărături săptămânale',
      description: 'Verifică lista și notează costul total.',
      priority: 'medium',
      categoryId: '5',
      dueDate: dateAtOffset(3, 18),
      startsAt: null,
      endsAt: null,
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
      subTasks: [
        { id: 'demo-sub-shopping-list', title: 'Pregătire listă', completed: false },
        { id: 'demo-sub-shopping-store', title: 'Achiziții', completed: false },
        { id: 'demo-sub-shopping-cost', title: 'Înregistrare costuri', completed: false },
      ],
      location: 'Supermarket',
      domainDetails: { location: 'Supermarket' },
    },
    {
      id: 'demo-task-personal',
      title: 'Organizează spațiul de lucru',
      description: 'Activitate personală de întreținere a locuinței.',
      priority: 'low',
      categoryId: '2',
      dueDate: dateAtOffset(-2, 15),
      startsAt: null,
      endsAt: null,
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
      subTasks: [
        { id: 'demo-sub-personal-desk', title: 'Organizare birou', completed: false },
        { id: 'demo-sub-personal-bin', title: 'Aruncare obiecte inutile', completed: false },
      ],
      location: 'Apartament',
      domainDetails: { location: 'Apartament', meetingWith: '', homeActivities: ['Organizare birou', 'Aruncare obiecte inutile'] },
    },
    {
      id: 'demo-task-travel',
      title: 'Vizită în Brașov',
      description: 'Exemplu de plan pentru o excursie și activități la destinație.',
      priority: 'medium',
      categoryId: '6',
      dueDate: dateAtOffset(4, 20),
      startsAt: dateAtOffset(4, 9),
      endsAt: dateAtOffset(4, 20),
      subTasks: [
        { id: 'demo-sub-travel-walk', title: 'Plimbare în centru', completed: false, metricValues: { duration_minutes: 120 }, domainDetails: { location: 'Centrul vechi, Brașov', activities: 'Vizită și plimbare' } },
        { id: 'demo-sub-travel-hotel', title: 'Cazare la hotel', completed: false, metricValues: { duration_minutes: 600 }, domainDetails: { location: 'Brașov', hotelName: 'Hotel Demo' } },
      ],
      location: 'Brașov',
      domainDetails: { location: 'Brașov', activities: 'Vizită în oraș' },
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
    },
    {
      id: 'demo-task-holiday',
      title: 'Pregătiri pentru sărbătoare',
      description: 'Exemplu de planificare pentru cumpărarea unui cadou.',
      priority: 'low',
      categoryId: '7',
      dueDate: dateAtOffset(6, 18),
      startsAt: null,
      endsAt: null,
      subTasks: [
        { id: 'demo-sub-holiday-gift', title: 'Alegere și cumpărare cadou', completed: false, domainDetails: { giftName: 'Carte', giftStore: 'Librărie', giftPrice: 80 } },
        { id: 'demo-sub-holiday-wrap', title: 'Împachetare cadou', completed: false },
      ],
      location: 'Librărie',
      domainDetails: { giftName: 'Carte', giftStore: 'Librărie', giftPrice: 80 },
      hasReminder: false,
      reminderMinutesBefore: 0,
      reminderRecurrence: 'none',
      reminderTarget: 'start',
      completed: false,
      createdAt,
      completedAt: null,
    },
  ];
}

function createScenarioSubTask({
  id,
  title,
  dayOffset,
  hour,
  durationMinutes,
  completed,
  plannedMetricValues = {},
  actualMetricValues = {},
  domainDetails = {},
  rating,
  note,
  actualShoppingItems = [],
}) {
  const startsAt = dateAtOffset(dayOffset, hour);
  const endsAt = dateAtOffset(dayOffset, hour, durationMinutes || 30);
  return {
    id,
    title,
    completed,
    startsAt,
    endsAt,
    ...(completed ? {
      completedAt: endsAt,
      completionReview: {
        completed: true,
        plannedMetricValues,
        actualMetricValues,
        actualShoppingItems,
        completedAsPlanned: false,
        reviewedAt: endsAt,
        note: note || 'Rezultat demonstrativ, comparat cu planul.',
      },
    } : {}),
    metricValues: plannedMetricValues,
    domainDetails,
    ...(rating == null ? {} : { rating }),
  };
}

function createScenarioTask({
  id,
  title,
  description,
  categoryId,
  location,
  scheduleOffset,
  dueOffset,
  startHour,
  dueHour,
  completed,
  subTasks,
  domainDetails = {},
}) {
  const startsAt = dateAtOffset(scheduleOffset, startHour);
  const dueDate = dateAtOffset(dueOffset, dueHour);
  return {
    id,
    title,
    description,
    priority: 'medium',
    categoryId,
    dueDate,
    startsAt,
    endsAt: dueDate,
    subTasks,
    location,
    domainDetails: { location, ...domainDetails },
    hasReminder: false,
    reminderMinutesBefore: 0,
    reminderRecurrence: 'none',
    reminderTarget: 'start',
    completed,
    createdAt: dateAtOffset(scheduleOffset - 1, startHour),
    completedAt: completed ? dueDate : null,
  };
}

export function createDemoScenarioTasks() {
  return [
    createScenarioTask({
      id: 'demo-scenario-work-partial',
      title: 'Raport săptămânal · lucru parțial',
      description: 'Un subtask este finalizat, iar centralizarea rezultatelor a rămas activă.',
      categoryId: '1',
      location: 'Birou',
      scheduleOffset: -2,
      dueOffset: -1,
      startHour: 9,
      dueHour: 16,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-work-timesheets',
          title: 'Verificare pontaje',
          dayOffset: -2,
          hour: 9,
          durationMinutes: 55,
          completed: true,
          plannedMetricValues: { duration_minutes: 45, tasks_completed: 5 },
          actualMetricValues: { duration_minutes: 55, tasks_completed: 4 },
          note: 'Patru din cinci pontaje au fost verificate; a durat mai mult decât planul.',
        }),
        createScenarioSubTask({
          id: 'demo-scenario-work-results',
          title: 'Centralizare rezultate',
          dayOffset: -1,
          hour: 14,
          durationMinutes: 90,
          completed: false,
          plannedMetricValues: { duration_minutes: 90, tasks_completed: 2 },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-home-complete',
      title: 'Curățenie bucătărie și baie',
      description: 'Activitate casnică finalizată, cu duratele înregistrate separat.',
      categoryId: '2',
      location: 'Apartament',
      scheduleOffset: -2,
      dueOffset: -2,
      startHour: 8,
      dueHour: 10,
      completed: true,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-home-kitchen',
          title: 'Măturat și aspirat în bucătărie',
          dayOffset: -2,
          hour: 8,
          durationMinutes: 32,
          completed: true,
          plannedMetricValues: { duration_minutes: 40 },
          actualMetricValues: { duration_minutes: 32 },
          domainDetails: { location: 'Bucătărie' },
        }),
        createScenarioSubTask({
          id: 'demo-scenario-home-bathroom',
          title: 'Curățat baia',
          dayOffset: -2,
          hour: 8,
          durationMinutes: 21,
          completed: true,
          plannedMetricValues: { duration_minutes: 30 },
          actualMetricValues: { duration_minutes: 21 },
          domainDetails: { location: 'Baie' },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-health-overdue',
      title: 'Antrenament la sală · întârziat',
      description: 'Antrenamentul a început, dar un exercițiu a rămas nefăcut.',
      categoryId: '3',
      location: 'Sala Danubius',
      scheduleOffset: -1,
      dueOffset: -1,
      startHour: 17,
      dueHour: 19,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-health-pushups',
          title: 'Flotări',
          dayOffset: -1,
          hour: 17,
          durationMinutes: 2,
          completed: true,
          plannedMetricValues: {
            'healthExercise:demo-scenario-pushups:reps_per_round': 10,
            'healthExercise:demo-scenario-pushups:rounds': 3,
            'healthExercise:demo-scenario-pushups:seconds_per_round': 20,
            'healthExercise:demo-scenario-pushups:pause_seconds': 10,
          },
          actualMetricValues: {
            'healthExercise:demo-scenario-pushups:reps_per_round': 9,
            'healthExercise:demo-scenario-pushups:rounds': 3,
            'healthExercise:demo-scenario-pushups:seconds_per_round': 25,
            'healthExercise:demo-scenario-pushups:pause_seconds': 10,
          },
          domainDetails: {
            location: 'Sala Danubius',
            healthExercises: [{
              id: 'demo-scenario-pushups',
              name: 'Flotări',
              repsPerRound: 10,
              rounds: 3,
              secondsPerRound: 20,
              pauseSeconds: 10,
            }],
          },
        }),
        createScenarioSubTask({
          id: 'demo-scenario-health-squats',
          title: 'Genuflexiuni',
          dayOffset: -1,
          hour: 18,
          durationMinutes: 3,
          completed: false,
          plannedMetricValues: { duration_minutes: 3 },
          domainDetails: {
            location: 'Sala Danubius',
            healthExercises: [{
              id: 'demo-scenario-squats',
              name: 'Genuflexiuni',
              repsPerRound: 12,
              rounds: 2,
              secondsPerRound: 25,
              pauseSeconds: 10,
            }],
          },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-study-partial',
      title: 'Citire · Jurnalul unei călătorii',
      description: 'Lectură în desfășurare, cu pagini și minute comparate cu planul.',
      categoryId: '4',
      location: 'Bibliotecă',
      scheduleOffset: -1,
      dueOffset: 3,
      startHour: 19,
      dueHour: 21,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-study-chapter',
          title: 'Citit capitolul 4',
          dayOffset: -1,
          hour: 19,
          durationMinutes: 40,
          completed: true,
          plannedMetricValues: { pages_read: 20, total_pages: 220, study_minutes: 30 },
          actualMetricValues: { pages_read: 18, total_pages: 220, study_minutes: 40 },
          domainDetails: {
            bookTitle: 'Jurnalul unei călătorii',
            pagesRead: 20,
            totalPages: 220,
            studyMinutes: 30,
          },
        }),
        createScenarioSubTask({
          id: 'demo-scenario-study-summary',
          title: 'Scrie rezumatul capitolului',
          dayOffset: 1,
          hour: 19,
          durationMinutes: 25,
          completed: false,
          plannedMetricValues: { study_minutes: 25 },
          domainDetails: { bookTitle: 'Jurnalul unei călătorii', totalPages: 220 },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-shopping-partial',
      title: 'Cumpărături de weekend',
      description: 'Lista este pregătită; cumpărăturile sunt încă active.',
      categoryId: '5',
      location: 'Carrefour',
      scheduleOffset: -1,
      dueOffset: 1,
      startHour: 10,
      dueHour: 18,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-shopping-list',
          title: 'Pregătire listă de produse',
          dayOffset: -1,
          hour: 10,
          durationMinutes: 12,
          completed: true,
          plannedMetricValues: { items_count: 5, total_cost: 60 },
          actualMetricValues: { items_count: 5, total_cost: 58 },
          domainDetails: {
            location: 'Acasă',
            shoppingItems: [
              { name: 'Mere', quantity: '2 kg', unitPrice: 6, estimatedPrice: 12 },
              { name: 'Roșii', quantity: '3 kg', unitPrice: 8, estimatedPrice: 24 },
              { name: 'Orez', quantity: '2 pachete', unitPrice: 11, estimatedPrice: 22 },
            ],
            plannedTotalCost: 60,
          },
        }),
        createScenarioSubTask({
          id: 'demo-scenario-shopping-store',
          title: 'Cumpără produsele din listă',
          dayOffset: 1,
          hour: 16,
          durationMinutes: 60,
          completed: false,
          plannedMetricValues: { items_count: 5, total_cost: 60 },
          domainDetails: {
            location: 'Carrefour',
            shoppingItems: [
              { name: 'Mere', quantity: '2 kg', unitPrice: 6, estimatedPrice: 12 },
              { name: 'Roșii', quantity: '3 kg', unitPrice: 8, estimatedPrice: 24 },
            ],
            plannedTotalCost: 60,
          },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-travel-overdue',
      title: 'Excursie la Brașov · parțială',
      description: 'Plimbarea este încheiată; vizita la muzeu a rămas nefinalizată.',
      categoryId: '6',
      location: 'Brașov',
      scheduleOffset: -4,
      dueOffset: -3,
      startHour: 9,
      dueHour: 20,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-travel-walk',
          title: 'Plimbare în centrul vechi',
          dayOffset: -4,
          hour: 10,
          durationMinutes: 75,
          completed: true,
          plannedMetricValues: { duration_minutes: 90 },
          actualMetricValues: { duration_minutes: 75 },
          domainDetails: { location: 'Piața Sfatului, Brașov', activities: 'Plimbare și fotografii' },
          rating: 5,
          note: 'Mi-a plăcut centrul vechi; plimbarea a durat mai puțin decât am planificat.',
        }),
        createScenarioSubTask({
          id: 'demo-scenario-travel-museum',
          title: 'Vizită la muzeu',
          dayOffset: -3,
          hour: 14,
          durationMinutes: 120,
          completed: false,
          plannedMetricValues: { duration_minutes: 120 },
          domainDetails: { location: 'Muzeul de Istorie, Brașov', activities: 'Vizită planificată' },
        }),
      ],
    }),
    createScenarioTask({
      id: 'demo-scenario-holiday-partial',
      title: 'Cadou pentru familie · în lucru',
      description: 'Cadoul a fost cumpărat; împachetarea mai trebuie făcută.',
      categoryId: '7',
      location: 'Librărie',
      scheduleOffset: -1,
      dueOffset: 5,
      startHour: 12,
      dueHour: 18,
      completed: false,
      subTasks: [
        createScenarioSubTask({
          id: 'demo-scenario-holiday-gift',
          title: 'Cumpără o carte cadou',
          dayOffset: -1,
          hour: 12,
          durationMinutes: 25,
          completed: true,
          plannedMetricValues: { actual_cost: 60, quantity: 1 },
          actualMetricValues: { actual_cost: 48, quantity: 1 },
          domainDetails: { giftName: 'Carte ilustrată', giftStore: 'Librărie', giftPrice: 60 },
        }),
        createScenarioSubTask({
          id: 'demo-scenario-holiday-wrap',
          title: 'Împachetează cadoul',
          dayOffset: 2,
          hour: 17,
          durationMinutes: 15,
          completed: false,
          domainDetails: { giftName: 'Carte ilustrată' },
        }),
      ],
    }),
  ];
}

export function createDemoRecurringHistoryTasks() {
  const task = (id, title, categoryId, days, subTasks, completed = true) => ({
    id,
    title,
    description: 'Serie demonstrativă repetată pentru compararea progresului.',
    categoryId,
    completed,
    completedAt: completed ? dateAtOffset(days, 18) : null,
    startsAt: dateAtOffset(days, 17),
    dueDate: dateAtOffset(days, 19),
    recurrenceSeriesId: `demo-series-${id}`,
    recurrenceIndex: 0,
    recurrenceAnchorAt: dateAtOffset(days, 17),
    subTasks: subTasks.map((item, index) => ({
      id: `${id}-sub-${index + 1}`,
      title: item.title,
      completed,
      completedAt: completed ? dateAtOffset(days, 18) : null,
      startsAt: dateAtOffset(days, 17),
      endsAt: dateAtOffset(days, 18),
      metricValues: item.metricValues || {},
      actualMetricValues: item.actualMetricValues || item.metricValues || {},
    })),
  });

  return [
    task('demo-history-health-1', 'Antrenament repetat', '3', -45, [
      { title: 'Flotări', metricValues: { duration_minutes: 30, reps: 40 }, actualMetricValues: { duration_minutes: 28, reps: 38 } },
      { title: 'Genuflexiuni', metricValues: { duration_minutes: 20, reps: 30 }, actualMetricValues: { duration_minutes: 18, reps: 32 } },
    ]),
    task('demo-history-health-2', 'Antrenament repetat', '3', -24, [
      { title: 'Flotări', metricValues: { duration_minutes: 30, reps: 45 }, actualMetricValues: { duration_minutes: 27, reps: 44 } },
      { title: 'Genuflexiuni', metricValues: { duration_minutes: 20, reps: 34 }, actualMetricValues: { duration_minutes: 19, reps: 36 } },
    ]),
    task('demo-history-health-3', 'Antrenament repetat', '3', -8, [
      { title: 'Flotări', metricValues: { duration_minutes: 30, reps: 50 }, actualMetricValues: { duration_minutes: 25, reps: 52 } },
      { title: 'Genuflexiuni', metricValues: { duration_minutes: 20, reps: 38 }, actualMetricValues: { duration_minutes: 17, reps: 40 } },
    ]),
    task('demo-history-shopping-1', 'Cumpărături alimentare repetate', '5', -38, [
      { title: 'Cumpără produsele', metricValues: { total_cost: 96, items_count: 7 }, actualMetricValues: { total_cost: 92, items_count: 7 } },
    ]),
    task('demo-history-shopping-2', 'Cumpărături alimentare repetate', '5', -16, [
      { title: 'Cumpără produsele', metricValues: { total_cost: 103, items_count: 8 }, actualMetricValues: { total_cost: 99, items_count: 8 } },
    ]),
    task('demo-history-shopping-3', 'Cumpărături alimentare repetate', '5', -3, [
      { title: 'Cumpără produsele', metricValues: { total_cost: 110, items_count: 9 }, actualMetricValues: { total_cost: 87, items_count: 9 } },
    ]),
    task('demo-history-work-1', 'Raport săptămânal repetat', '1', -35, [
      { title: 'Centralizare date', metricValues: { duration_minutes: 90, tasks_completed: 10 }, actualMetricValues: { duration_minutes: 85, tasks_completed: 12 } },
    ]),
    task('demo-history-work-2', 'Raport săptămânal repetat', '1', -21, [
      { title: 'Centralizare date', metricValues: { duration_minutes: 85, tasks_completed: 12 }, actualMetricValues: { duration_minutes: 78, tasks_completed: 14 } },
    ]),
    task('demo-history-work-3', 'Raport săptămânal repetat', '1', -7, [
      { title: 'Centralizare date', metricValues: { duration_minutes: 80, tasks_completed: 14 }, actualMetricValues: { duration_minutes: 64, tasks_completed: 16 } },
    ]),
    task('demo-history-study-1', 'Citire repetată', '4', -42, [
      { title: 'Citit capitol', metricValues: { pages_read: 24, study_minutes: 75 }, actualMetricValues: { pages_read: 22, study_minutes: 82 } },
    ]),
    task('demo-history-study-2', 'Citire repetată', '4', -20, [
      { title: 'Citit capitol', metricValues: { pages_read: 30, study_minutes: 70 }, actualMetricValues: { pages_read: 28, study_minutes: 65 } },
    ]),
    task('demo-history-study-3', 'Citire repetată', '4', -5, [
      { title: 'Citit capitol', metricValues: { pages_read: 36, study_minutes: 65 }, actualMetricValues: { pages_read: 40, study_minutes: 58 } },
    ]),
    task('demo-history-house-1', 'Curățenie repetată', '2', -30, [
      { title: 'Șters praful', metricValues: { duration_minutes: 35 }, actualMetricValues: { duration_minutes: 32 } },
    ]),
    task('demo-history-house-2', 'Curățenie repetată', '2', -14, [
      { title: 'Șters praful', metricValues: { duration_minutes: 30 }, actualMetricValues: { duration_minutes: 24 } },
    ]),
    task('demo-history-house-3', 'Curățenie repetată', '2', -2, [
      { title: 'Șters praful', metricValues: { duration_minutes: 25 }, actualMetricValues: { duration_minutes: 18 } },
    ]),
    task('demo-history-travel-1', 'Plimbare repetată', '6', -28, [
      { title: 'Plimbare', metricValues: { duration_minutes: 70, rating: 4 }, actualMetricValues: { duration_minutes: 75, rating: 4 } },
    ]),
    task('demo-history-travel-2', 'Plimbare repetată', '6', -12, [
      { title: 'Plimbare', metricValues: { duration_minutes: 80, rating: 4 }, actualMetricValues: { duration_minutes: 88, rating: 5 } },
    ]),
    task('demo-history-travel-3', 'Plimbare repetată', '6', -1, [
      { title: 'Plimbare', metricValues: { duration_minutes: 90, rating: 5 }, actualMetricValues: { duration_minutes: 96, rating: 5 } },
    ]),
  ];
}

export function createDemoMessageSeed(tasks, count = 100, userId = null) {
  const selectableTasks = (tasks || []).filter((task) =>
    task && task.id && task.categoryId
  );
  if (!selectableTasks.length) return [];

  const basePairs = [
    ['demo-account-admin', 'demo-account-tester-one'],
    ['demo-account-tester-one', 'demo-account-admin'],
    ['demo-account-admin', 'demo-account-manager'],
    ['demo-account-tester-two', 'demo-account-admin'],
    ['demo-account-admin', 'demo-account-secretariat'],
    ['demo-account-manager', 'demo-account-secretariat'],
    ['demo-account-secretariat', 'demo-account-hr'],
    ['demo-account-hr', 'demo-account-student'],
    ['demo-account-student', 'demo-account-accountant'],
    ['demo-account-accountant', 'demo-account-admin'],
  ];
  // Includem contul curent în conversații, astfel încât utilizatorul să aibă
  // mesaje atât trimise, cât și primite.
  const accountPairs = userId
    ? [
        [userId, 'demo-account-admin'],
        ['demo-account-admin', userId],
        [userId, 'demo-account-tester-one'],
        ['demo-account-tester-one', userId],
        [userId, 'demo-account-tester-two'],
        ...basePairs,
      ]
    : basePairs;
  const accountById = new Map(DEMO_TEST_ACCOUNTS.map((account) => [account.id, account]));
  const now = Date.now();
  const messageTexts = [
    'Verifică taskul și actualizează subtaskurile.',
    'Am modificat termenul pentru această activitate.',
    'Rezultatul este aproape gata, te rog să confirmi.',
    'Am finalizat partea din care mă ocup.',
    'Această sarcină rămâne nefinalizată pentru astăzi.',
    'Uite comparația cu ultima apariție.',
    'Te rog să verifici valorile efective.',
    'Am trimis o copie pentru data viitoare.',
    'Subtaskul este complet, dar taskul mai necesită confirmare.',
    'Am găsit o diferență față de plan.',
  ];

  return Array.from({ length: count }, (_, index) => {
    const task = selectableTasks[(index * 37) % selectableTasks.length];
    const subTask = (task.subTasks || []).find((item) => typeof item !== 'string');
    const [senderId, recipientId] = accountPairs[index % accountPairs.length];
    const sender = accountById.get(senderId);
    const variant = index % 4;
    const status = variant === 0
      ? 'sent'
      : variant === 1
      ? 'edited'
      : variant === 2
      ? 'progress_updated'
      : 'sent';
    const taskCompleted = variant === 2
      ? index % 2 === 0
      : variant === 3
      ? false
      : !!task.completed;
    const subTasks = (task.subTasks || []).map((item, subIndex) => {
      if (typeof item === 'string') return { title: item, completed: subIndex < (variant === 2 ? 2 : 1) };
      return {
        title: item.title,
        completed: variant === 2
          ? subIndex < 2
          : variant === 3
          ? false
          : !!item.completed,
      };
    });
    const createdAt = new Date(now - (count - index) * 86400000 - index * 3600000).toISOString();
    return {
      id: `demo-message-${index + 1}`,
      senderId,
      senderName: sender?.name || 'Utilizator demo',
      recipientIds: [recipientId],
      text: `${messageTexts[index % messageTexts.length]} Exemplul ${index + 1}.`,
      taskId: task.id,
      subTaskId: subTask?.id || null,
      taskSnapshot: {
        title: task.title,
        completed: taskCompleted,
        subTaskTitle: subTask?.title || '',
        subTaskCompleted: variant === 2,
        subTasks,
      },
      createdAt,
      updatedAt: status === 'edited'
        ? new Date(Date.parse(createdAt) + 3600000).toISOString()
        : status === 'progress_updated'
        ? new Date(Date.parse(createdAt) + 7200000).toISOString()
        : createdAt,
      status,
    };
  });
}

export function createLargeDemoCategoryTasks() {
  const categorySeeds = [
    {
      id: '1',
      name: 'Muncă',
      titles: ['Raport săptămânal', 'Zi de lucru', 'Revizuire documente', 'Planificare proiect', 'Centralizare rezultate'],
      subTasks: ['Planificare', 'Executare sarcini', 'Verificare rezultat'],
    },
    {
      id: '2',
      name: 'Casă',
      titles: ['Curățenie casă', 'Organizare birou', 'Gătit', 'Întreținere baie', 'Spălat rufe'],
      subTasks: ['Pregătire', 'Execuție', 'Aranjare finală'],
    },
    {
      id: '3',
      name: 'Sănătate',
      titles: ['Antrenament', 'Plimbare', 'Ședință fitness', 'Rutina dimineții', 'Recuperare'],
      subTasks: ['Încălzire', 'Exerciții principale', 'Răcire'],
    },
    {
      id: '4',
      name: 'Studiu',
      titles: ['Citire carte', 'Pregătire curs', 'Lucru seminar', 'Recapitulare', 'Temă practică'],
      subTasks: ['Citire', 'Notițe', 'Exerciții'],
    },
    {
      id: '5',
      name: 'Cumpărături',
      titles: ['Cumpărături alimentare', 'Cumpărături săptămânale', 'Aprovizionare casa', 'Produse igienă', 'Fructe și legume'],
      subTasks: ['Lista de produse', 'Cumpărare', 'Organizare acasă'],
    },
    {
      id: '6',
      name: 'Călătorii',
      titles: ['Excursie de o zi', 'Călătorie în oraș', 'Vizită muzeu', 'Drumeție', 'Plecare în weekend'],
      subTasks: ['Plecare', 'Vizitare', 'Întoarcere'],
    },
    {
      id: '7',
      name: 'Sărbători',
      titles: ['Cadou', 'Decorarea casei', 'Reuniune familie', 'Organizare petrecere', 'Felicitări'],
      subTasks: ['Pregătire', 'Achiziție sau decor', 'Finalizare'],
    },
  ];

  const tasks = [];
  categorySeeds.forEach((category, categoryIndex) => {
    for (let index = 0; index < 100; index += 1) {
      const daysAgo = 364 - Math.floor(index * 3.55) - (categoryIndex % 3);
      const titleBase = category.titles[index % category.titles.length];
      const pairIndex = Math.floor(index / 2);
      const taskId = `demo-large-${category.id}-${index + 1}`;
      const completed = index % 5 !== 0;
      const subTasks = category.subTasks.map((subTaskTitle, subIndex) => {
        const subCompleted = completed || subIndex < Math.max(0, index % 3);
        const duration = 15 + ((index * 7 + subIndex * 9) % 105);
        const studyPages = 20 + (pairIndex % 5) * 10;
        const studyMinutes = 45 + (pairIndex % 6) * 8 + (index % 2) * 20;
        const metricValues = category.id === '3'
          ? { duration_minutes: duration, reps: 12 + ((index + subIndex) % 45), rating: 3 + (index % 3) }
          : category.id === '4'
          ? { study_minutes: studyMinutes, pages_read: studyPages, rating: 3 + (index % 3) }
          : category.id === '5'
          ? { duration_minutes: duration, items_count: 3 + (index % 12), total_cost: 18 + ((index * 5 + subIndex * 3) % 180), rating: 3 + (index % 3) }
          : category.id === '6'
          ? { duration_minutes: duration, rating: 3 + (index % 3) }
          : { duration_minutes: duration, tasks_completed: 2 + (index % 10), rating: 3 + (index % 3) };
        return {
          id: `${taskId}-sub-${subIndex + 1}`,
          title: subTaskTitle,
          completed: subCompleted,
          completedAt: subCompleted ? dateAtOffset(-daysAgo, 18) : null,
          startsAt: dateAtOffset(-daysAgo, 9 + subIndex),
          endsAt: dateAtOffset(-daysAgo, 10 + subIndex),
          metricValues,
          actualMetricValues: subCompleted
            ? category.id === '4'
              ? { ...metricValues }
              : Object.fromEntries(Object.entries(metricValues).map(([key, value]) =>
                [key, typeof value === 'number'
                  ? key === 'rating'
                    ? value
                    : Math.max(1, value + ((index + subIndex) % 5) - 2)
                  : value]
              ))
            : {},
        };
      });
      tasks.push({
        id: taskId,
        title: titleBase,
        description: `${category.name}: scenariu demonstrativ ${index + 1}, realizat cu date diferite pentru compararea progresului.`,
        categoryId: category.id,
        completed,
        completedAt: completed ? dateAtOffset(-daysAgo, 18) : null,
        startsAt: dateAtOffset(-daysAgo, 8),
        dueDate: dateAtOffset(-daysAgo, 19),
        subTasks,
        recurrenceSeriesId: `demo-category-pair-${category.id}-${pairIndex}-${titleBase}`,
        recurrenceIndex: index % 2,
        actualMetricValues: {
          duration_minutes: 30 + ((index * 9) % 180),
          tasks_completed: subTasks.filter((item) => item.completed).length,
          rating: 3 + (index % 3),
        },
      });
    }
  });
  return tasks;
}

export function createDemoWorkspaceData(userId) {
  return {
    organizations: [],
    organizationMemberships: [],
    departments: [],
    departmentMemberships: [],
    organizationMembers: [],
    departmentTasks: [],
    taskChangeRequests: [],
    organizationAuditLogs: [],
    platformSuperAdmins: [],
    workspaceAccessRequests: [],
  };
}

/**
 * Set demonstrativ complet: ~100 taskuri pentru fiecare dintre cele 10 zone.
 * Include taskuri vechi/noi, repetitive/nerepetitive, modificate, cu și fără
 * avertismente (întârziate), finalizate/nefinalizate, venituri și cheltuieli
 * în zona Buget, plus valori efective pentru analiza progresului.
 */
export function createDemoSeedTasks() {
  const categorySeeds = [
    {
      id: '1',
      name: 'Serviciu',
      titles: ['Raport săptămânal', 'Ședință de proiect', 'Revizuire documente', 'Planificare sprint', 'Centralizare rezultate'],
      subtaskTitles: ['Planificare', 'Executare sarcini', 'Verificare rezultat'],
      kind: 'work_activity',
      location: 'Birou',
    },
    {
      id: '2',
      name: 'Locuință',
      titles: ['Curățenie generală', 'Organizare birou', 'Gătit pentru familie', 'Întreținere baie', 'Spălat rufe'],
      subtaskTitles: ['Pregătire', 'Execuție', 'Aranjare finală'],
      kind: 'home_activity',
      location: 'Apartament',
    },
    {
      id: '3',
      name: 'Sănătate',
      titles: ['Antrenament forță', 'Plimbare zilnică', 'Ședință fitness', 'Rutina dimineții', 'Recuperare musculară'],
      subtaskTitles: ['Încălzire', 'Exerciții principale', 'Răcire'],
      kind: 'gym',
      location: 'Sală de sport',
    },
    {
      id: '4',
      name: 'Dezvoltare personală',
      titles: ['Citire carte', 'Pregătire curs', 'Lucru seminar', 'Recapitulare notițe', 'Exercițiu practic'],
      subtaskTitles: ['Citire', 'Notițe', 'Exerciții'],
      kind: 'reading',
      location: 'Bibliotecă',
    },
    {
      id: '5',
      name: 'Cumpărături',
      titles: ['Cumpărături alimentare', 'Cumpărături săptămânale', 'Aprovizionare casă', 'Produse igienă', 'Fructe și legume'],
      subtaskTitles: ['Lista de produse', 'Cumpărare', 'Organizare acasă'],
      kind: 'shopping',
      location: 'Supermarket',
    },
    {
      id: '6',
      name: 'Concedii',
      titles: ['Excursie de o zi', 'Călătorie în oraș', 'Vizită muzeu', 'Drumeție montană', 'Weekend la mare'],
      subtaskTitles: ['Plecare', 'Vizitare', 'Întoarcere'],
      kind: 'vacation_plan',
      location: 'Destinație',
    },
    {
      id: '7',
      name: 'Aniversări',
      titles: ['Cadou aniversare', 'Decorarea casei', 'Reuniune familie', 'Organizare petrecere', 'Felicitări personalizate'],
      subtaskTitles: ['Pregătire', 'Achiziție sau decor', 'Finalizare'],
      kind: 'birthday',
      location: 'Acasă',
    },
    {
      id: '8',
      name: 'Buget',
      titles: ['Venit lunar', 'Cheltuieli gospodărie', 'Facturi utilități', 'Economii planificate', 'Buget personal'],
      subtaskTitles: ['Înregistrare sumă', 'Verificare categorie', 'Confirmare'],
      kind: 'income',
      location: 'Online',
    },
    {
      id: '9',
      name: 'Mașini',
      titles: ['Revizie auto', 'Asigurare RCA', 'Schimb cauciucuri', 'Alimentare combustibil', 'Spălare auto'],
      subtaskTitles: ['Programare', 'Intervenție', 'Verificare finală'],
      kind: 'car_service',
      location: 'Service auto',
    },
    {
      id: '10',
      name: 'Taskuri între conturi',
      titles: ['Trimite task colegului', 'Preluare sarcină partajată', 'Confirmare activitate', 'Verificare task primit', 'Finalizare task comun'],
      subtaskTitles: ['Inițiere', 'Executare comună', 'Confirmare'],
      kind: 'work_activity',
      location: 'Online',
    },
  ];

  const incomeTypes = ['salary', 'donation', 'freelance', 'investment', 'gift', 'other_income'];
  const expenseTypes = ['bill', 'food', 'cleaning', 'car', 'rent', 'health', 'education', 'clothing', 'other_expense'];
  const priorities = ['low', 'medium', 'high'];
  const accountIds = DEMO_TEST_ACCOUNTS.map((account) => account.id);
  const tasks = [];
  const now = new Date();

  const buildMetricValues = (categoryId, index, subIndex) => {
    const duration = 15 + ((index * 7 + subIndex * 9) % 105);
    if (categoryId === '3') {
      return { duration_minutes: duration, reps: 10 + ((index + subIndex) % 40), rating: 3 + (index % 3) };
    }
    if (categoryId === '4') {
      return { study_minutes: 40 + ((index * 3 + subIndex * 5) % 90), pages_read: 15 + ((index + subIndex) % 60), rating: 3 + (index % 3) };
    }
    if (categoryId === '5') {
      return { duration_minutes: duration, items_count: 3 + ((index + subIndex) % 10), total_cost: 20 + ((index * 5 + subIndex * 3) % 200) };
    }
    if (categoryId === '6') {
      return { duration_minutes: duration, rating: 3 + (index % 3), total_cost: 50 + ((index + subIndex) % 400) };
    }
    if (categoryId === '7') {
      return { quantity: 1 + ((index + subIndex) % 4), actual_cost: 25 + ((index * 7 + subIndex * 3) % 250) };
    }
    if (categoryId === '9') {
      return { duration_minutes: duration, total_cost: 30 + ((index * 11 + subIndex * 7) % 600) };
    }
    return { duration_minutes: duration, tasks_completed: 2 + ((index + subIndex) % 8), rating: 3 + (index % 3) };
  };

  // Volum redus pentru demo, ca salvarea și sincronizarea să fie rapide pe telefon.
  const tasksPerCategory = 10;
  categorySeeds.forEach((category, categoryIndex) => {
    for (let index = 0; index < tasksPerCategory; index += 1) {
      const dayOffset = 30 - index * 8 - (categoryIndex % 3);
      // Intervale distincte pe zi, ca taskurile din aceeași zi să nu se
      // suprapună: fiecare categorie din ziua respectivă primește o oră de
      // start diferită (8, 11, 14, 17). Ocazional două taskuri se suprapun
      // ~1 oră, pentru a putea observa suprapunerile în calendar.
      const daySlot = Math.floor(categoryIndex / 3); // 0..3
      const baseDate = new Date(now);
      baseDate.setDate(baseDate.getDate() + dayOffset);
      baseDate.setHours(8 + daySlot * 3, 0, 0, 0);
      const startDate = new Date(baseDate);
      const durationHours = index % 3 === 0 && daySlot === 0 ? 4 : 1 + (index % 2);
      const endDate = new Date(baseDate);
      endDate.setHours(baseDate.getHours() + durationHours);
      const isFuture = dayOffset > 0;
      const isPast = dayOffset < 0;
      const completed = isPast && index % 5 !== 0;
      const overdue = isPast && !completed && index % 3 === 0;
      const recurring = index % 3 === 0;
      const modified = index % 5 === 1;
      const titleBase = category.titles[index % category.titles.length];
      const pairIndex = Math.floor(index / 2);
      const taskId = `demo-task-${category.id}-${index + 1}`;
      const isBudget = category.id === '8';
      const budgetKind = index % 2 === 0 ? 'income' : 'expense';
      const amount = isBudget ? 100 + ((index * 37) % 1800) : null;

      let subTasks;
      if (isBudget) {
        // Fiecare perioadă are un venit principal mai mare decât cheltuielile,
        // plus venituri suplimentare din când în când, astfel încât bugetul
        // să fie pe plus, cu venituri distribuite pe perioade diferite.
        const salary = 4500 + ((index * 53) % 1500); // 4500 .. 6000
        const extraIncome = 400 + ((index * 29) % 800); // 400 .. 1200
        const monthExpense = 3000 + ((index * 71) % 1600); // 3000 .. 4600
        const subTasksSpec = [
          {
            kind: 'income',
            title: 'Venit înregistrat',
            label: `Salariu ${index + 1}`,
            amount: salary,
            type: 'salary',
          },
          {
            kind: 'expense',
            title: 'Cheltuială înregistrată',
            label: `Cheltuieli ${index + 1}`,
            amount: monthExpense,
            type: expenseTypes[index % expenseTypes.length],
          },
          ...(index % 3 === 0
            ? [
                {
                  kind: 'income',
                  title: 'Venit suplimentar',
                  label: `Venit suplimentar ${index + 1}`,
                  amount: extraIncome,
                  type: index % 2 === 0 ? 'freelance' : 'other_income',
                },
              ]
            : []),
        ];
        subTasks = subTasksSpec.map((spec, subIndex) => ({
          id: `${taskId}-sub-${subIndex + 1}`,
          title: spec.title,
          completed,
          completedAt: completed ? endDate.toISOString() : null,
          startsAt: startDate.toISOString(),
          endsAt: endDate.toISOString(),
          recurrence: recurring ? 'weekly' : 'none',
          recurrenceDates: [],
          recurrenceIndex: recurring ? index % 4 : 0,
          recurrenceSeriesId: recurring ? `demo-series-${category.id}-${pairIndex}` : null,
          kind: spec.kind,
          details: `${category.name}: înregistrare ${spec.kind === 'income' ? 'venit' : 'cheltuială'} demonstrativă.`,
          metricValues: {},
          domainDetails: {
            budgetKind: spec.kind,
            amount: spec.amount,
            incomeType: spec.kind === 'income' ? spec.type : null,
            expenseType: spec.kind === 'expense' ? spec.type : null,
            financialItems: [
              {
                id: `${taskId}-item-${subIndex + 1}`,
                amount: spec.amount,
                label: spec.label,
                type: spec.type,
              },
            ],
          },
        }));
      } else {
        const subCount = 2 + (index % 3);
        subTasks = Array.from({ length: subCount }, (_, subIndex) => {
          const metricValues = buildMetricValues(category.id, index, subIndex);
          const subCompleted = completed || subIndex < Math.max(0, (index % 4) - 1);
          return {
            id: `${taskId}-sub-${subIndex + 1}`,
            title: category.subtaskTitles[subIndex % category.subtaskTitles.length],
            completed: subCompleted,
            completedAt: subCompleted ? endDate.toISOString() : null,
            startsAt: startDate.toISOString(),
            endsAt: endDate.toISOString(),
            recurrence: recurring ? 'weekly' : 'none',
            recurrenceDates: [],
            recurrenceIndex: recurring ? index % 4 : 0,
            recurrenceSeriesId: recurring ? `demo-series-${category.id}-${pairIndex}` : null,
            kind: category.kind,
            details: `${category.name}: subtask demonstrativ ${index + 1}.${subIndex + 1}.`,
            metricValues,
            actualMetricValues: subCompleted
              ? Object.fromEntries(Object.entries(metricValues).map(([key, value]) => [
                key,
                typeof value === 'number' && key !== 'rating'
                  ? Math.max(1, value + ((index + subIndex) % 7) - 3)
                  : value,
              ]))
              : {},
            domainDetails: {
              location: category.location,
              ...(category.id === '4' ? { bookTitle: `Carte demo ${index + 1}`, totalPages: 120 + (index % 180) } : {}),
              ...(category.id === '7' ? { giftName: `Cadou demo ${index + 1}`, giftStore: 'Magazin demo', gifts: [{ name: `Cadou demo ${index + 1}`, store: 'Magazin demo', plannedPrice: 50 + (index % 200), actualPrice: 55 + (index % 210) }] } : {}),
              ...(category.id === '9' ? { fuelName: 'Benzină', serviceName: 'Service demo', insuranceName: 'RCA demo' } : {}),
              ...(category.id === '10' ? { recipientName: accountIds[(index + 1) % accountIds.length], note: 'Task partajat între conturi demo.' } : {}),
            },
          };
        });
      }

      const taskDomainDetails = {
        notificationMethods: index % 4 === 0 ? ['device', 'email'] : ['device'],
        dailyReminderTime: ['08:30', '12:00', '18:00', '20:00'][index % 4],
        timezone: 'Europe/Bucharest',
        location: category.location,
        ...(isBudget
          ? {
            budgetKind,
            amount,
            budgetAmount: 1500 + ((index * 13) % 2500),
            budgetStart: startDate.toISOString().slice(0, 10),
            budgetEnd: endDate.toISOString().slice(0, 10),
            incomeType: budgetKind === 'income' ? incomeTypes[index % incomeTypes.length] : null,
            expenseType: budgetKind === 'expense' ? expenseTypes[index % expenseTypes.length] : null,
          }
          : {}),
      };

      const createdAt = new Date(startDate);
      createdAt.setDate(createdAt.getDate() - 1);
      const updatedAt = modified
        ? new Date(baseDate.getTime() + 3600000)
        : new Date(createdAt);

      tasks.push({
        id: taskId,
        title: titleBase,
        description: `${category.name}: scenariu demonstrativ ${index + 1} (${dayOffset < 0 ? 'trecut' : 'viitor'}), ${recurring ? 'repetitiv' : 'nerepetitiv'}${modified ? ', modificat' : ''}.`,
        priority: priorities[index % priorities.length],
        categoryId: category.id,
        completed,
        completedAt: completed ? endDate.toISOString() : null,
        startsAt: startDate.toISOString(),
        endsAt: endDate.toISOString(),
        dueDate: endDate.toISOString(),
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
        hasReminder: index % 4 === 0,
        reminderAt: index % 4 === 0 ? new Date(startDate.getTime() + 3600000).toISOString() : null,
        reminderRecurrence: 'none',
        dailyReminderEnabled: !completed,
        dailyReminderTime: ['08:30', '12:00', '18:00', '20:00'][index % 4],
        taskRecurrence: recurring ? 'weekly' : 'none',
        taskRecurrenceInterval: recurring ? 1 : null,
        taskRecurrenceDates: [],
        recurrenceAnchorAt: recurring ? startDate.toISOString() : null,
        recurrenceIndex: recurring ? index % 4 : 0,
        recurrenceSeriesId: recurring ? `demo-series-${category.id}-${pairIndex}` : null,
        recurrenceStopped: recurring && index % 10 === 0,
        taskRecurrenceCount: recurring ? 4 : 1,
        recurrenceUntil: null,
        subTasks,
        attachments: [],
        location: category.location,
        domainDetails: taskDomainDetails,
        visibility: 'personal',
        assignedMemberIds: [],
        targetDepartmentIds: [],
        sharedWithUserIds: category.id === '10' ? [accountIds[(index + 1) % accountIds.length]] : [],
        actualMetricValues: completed
          ? { duration_minutes: 25 + ((index * 9) % 170), tasks_completed: subTasks.filter((item) => item.completed).length, rating: 3 + (index % 3) }
          : {},
        completionReview: completed
          ? {
            rating: 3 + (index % 3),
            note: index % 2 === 0 ? 'Finalizat conform planului.' : 'Finalizat cu mici diferențe față de plan.',
          }
          : null,
        warning: overdue,
        isOverdue: overdue,
        isFuture,
      });
    }
  });

  // ─── Demo cu progres vizibil (Viciuri / Reciclare) ────────────────────────
  // Câte 7 apariții (taskuri) cu perioade diferite; fiecare are un subtask de
  // tip „vice" sau „recycle" cu un tracker și 7 notări zilnice care urcă și
  // coboară, ca progresul să fie vizibil în grafic.
  const isoDay = (value) => value.toISOString().slice(0, 10);

  const buildProgressDemoTasks = ({ categoryId, categoryName, kind, field, label, titlePrefix, presets }) => (
    presets.map((preset, index) => {
      const periodEnd = new Date(now);
      periodEnd.setDate(periodEnd.getDate() - index * 10);
      periodEnd.setHours(20, 0, 0, 0);
      const periodStart = new Date(periodEnd);
      periodStart.setDate(periodStart.getDate() - 6);
      periodStart.setHours(8, 0, 0, 0);

      const entries = preset.amounts.map((amount, entryIndex) => {
        const entryDate = new Date(periodStart);
        entryDate.setDate(entryDate.getDate() + entryIndex);
        return {
          id: `demo-${kind}-${index + 1}-entry-${entryIndex + 1}`,
          date: isoDay(entryDate),
          amount: String(amount),
        };
      });

      const reminderTime = kind === 'vice' ? '19:00' : '18:00';
      const tracker = {
        id: `demo-${kind}-${index + 1}-tracker`,
        name: preset.name,
        startAmount: String(preset.start),
        targetAmount: String(preset.target),
        unit: preset.unit,
        periodStart: isoDay(periodStart),
        periodEnd: isoDay(periodEnd),
        reminderTime,
        entries,
      };

      const taskId = `demo-${kind}-task-${index + 1}`;
      const subTaskId = `${taskId}-sub-1`;
      return {
        id: taskId,
        title: `${titlePrefix} ${index + 1}`,
        description: `${categoryName}: urmărire progres „${preset.name}" (${preset.start} → ${preset.target} ${preset.unit}).`,
        priority: priorities[index % priorities.length],
        categoryId,
        completed: true,
        completedAt: periodEnd.toISOString(),
        startsAt: periodStart.toISOString(),
        endsAt: periodEnd.toISOString(),
        dueDate: periodEnd.toISOString(),
        createdAt: new Date(periodStart.getTime() - 86400000).toISOString(),
        updatedAt: periodEnd.toISOString(),
        hasReminder: false,
        reminderAt: null,
        reminderRecurrence: 'none',
        dailyReminderEnabled: false,
        dailyReminderTime: reminderTime,
        taskRecurrence: 'none',
        taskRecurrenceInterval: null,
        taskRecurrenceDates: [],
        recurrenceAnchorAt: null,
        recurrenceIndex: 0,
        recurrenceSeriesId: null,
        recurrenceStopped: false,
        taskRecurrenceCount: 1,
        recurrenceUntil: null,
        subTasks: [
          {
            id: subTaskId,
            title: label,
            completed: true,
            completedAt: periodEnd.toISOString(),
            startsAt: periodStart.toISOString(),
            endsAt: periodEnd.toISOString(),
            recurrence: 'none',
            recurrenceDates: [],
            recurrenceIndex: 0,
            recurrenceSeriesId: null,
            kind,
            details: `${categoryName}: progres „${preset.name}".`,
            metricValues: {},
            actualMetricValues: {},
            domainDetails: {
              location: categoryName,
              [field]: [tracker],
            },
          },
        ],
        attachments: [],
        location: categoryName,
        domainDetails: {
          notificationMethods: ['device'],
          dailyReminderTime: reminderTime,
          timezone: 'Europe/Bucharest',
        },
        visibility: 'personal',
        assignedMemberIds: [],
        targetDepartmentIds: [],
        sharedWithUserIds: [],
        actualMetricValues: {},
        completionReview: { rating: 4, note: 'Progres urmărit zilnic.' },
        warning: false,
        isOverdue: false,
        isFuture: false,
      };
    })
  );

  tasks.push(...buildProgressDemoTasks({
    categoryId: '3',
    categoryName: 'Sănătate',
    kind: 'vice',
    field: 'vices',
    label: 'Viciuri',
    titlePrefix: 'Monitorizare viciuri',
    presets: [
      { name: 'Fumat', unit: 'țigări', start: 20, target: 4, amounts: [20, 17, 18, 13, 15, 9, 10] },
      { name: 'Alcool', unit: 'pahare', start: 14, target: 2, amounts: [14, 12, 13, 9, 10, 6, 5] },
      { name: 'Cafea', unit: 'cafele', start: 10, target: 3, amounts: [10, 9, 10, 7, 8, 5, 4] },
      { name: 'Zahăr', unit: 'lingurițe', start: 12, target: 3, amounts: [12, 11, 12, 8, 9, 6, 4] },
      { name: 'Fast-food', unit: 'porții', start: 8, target: 1, amounts: [8, 6, 7, 4, 5, 2, 2] },
      { name: 'Timp pe ecrane', unit: 'ore', start: 6, target: 2, amounts: [6, 5, 6, 4, 3, 3, 2] },
      { name: 'Jocuri video', unit: 'ore', start: 5, target: 1, amounts: [5, 4, 5, 3, 2, 1, 1] },
    ],
  }));

  tasks.push(...buildProgressDemoTasks({
    categoryId: '2',
    categoryName: 'Locuință',
    kind: 'recycle',
    field: 'recycleProgress',
    label: 'Reciclare',
    titlePrefix: 'Reciclare selectivă',
    presets: [
      { name: 'PET', unit: 'kg', start: 0, target: 10, amounts: [1, 3, 2, 4, 3, 6, 5] },
      { name: 'Hârtie', unit: 'kg', start: 0, target: 8, amounts: [1, 2, 3, 2, 4, 5, 4] },
      { name: 'Sticlă', unit: 'kg', start: 0, target: 6, amounts: [1, 1, 2, 3, 2, 4, 3] },
      { name: 'Metal', unit: 'kg', start: 0, target: 5, amounts: [0, 1, 1, 2, 2, 3, 3] },
      { name: 'Carton', unit: 'kg', start: 0, target: 7, amounts: [2, 1, 3, 2, 4, 3, 5] },
      { name: 'Plastic', unit: 'kg', start: 0, target: 9, amounts: [1, 2, 1, 3, 4, 3, 5] },
      { name: 'DEEE', unit: 'bucăți', start: 0, target: 12, amounts: [2, 1, 3, 4, 3, 6, 5] },
    ],
  }));

  return tasks;
}
