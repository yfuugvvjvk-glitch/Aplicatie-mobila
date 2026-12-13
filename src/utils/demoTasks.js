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

export function createDemoMessageSeed(tasks) {
  const selectableTasks = (tasks || []).filter((task) =>
    task && task.id && task.categoryId
  );
  if (!selectableTasks.length) return [];

  const accountPairs = [
    ['demo-account-admin', 'demo-account-tester-one'],
    ['demo-account-tester-one', 'demo-account-tester-two'],
    ['demo-account-tester-two', 'demo-account-manager'],
    ['demo-account-manager', 'demo-account-secretariat'],
    ['demo-account-secretariat', 'demo-account-hr'],
    ['demo-account-hr', 'demo-account-student'],
    ['demo-account-student', 'demo-account-accountant'],
  ];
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

  return Array.from({ length: 20 }, (_, index) => {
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
    const createdAt = new Date(now - (19 - index) * 86400000 - index * 3600000).toISOString();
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
