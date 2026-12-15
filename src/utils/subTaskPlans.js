import { generateId } from './uuid';

function normalizeCategory(value) {
  return String(value || '')
    .toLocaleLowerCase('ro-RO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const SUBTASK_PLAN_FIELDS = {
  munca: [],
  serviciu: [],
  calatorii: [
    { key: 'duration_minutes', label: 'Durată planificată', unit: 'minute' },
  ],
  concedii: [
    { key: 'duration_minutes', label: 'Durată planificată', unit: 'minute' },
  ],
  cumparaturi: [],
  sarbatori: [],
  aniversari: [],
  buget: [],
  casa: [],
  locuinta: [],
  studiu: [],
  dezvoltarepersonala: [],
  sanatate: [],
  masini: [],
  taskuriintreconturi: [],
};

const CATEGORY_PLAN_KEYS = {
  ...Object.fromEntries(
    Object.entries(SUBTASK_PLAN_FIELDS).map(([category, fields]) => [
      category,
      fields.map((field) => field.key),
    ]),
  ),
  sanatate: ['duration_minutes'],
};

const CATEGORY_COMPLETION_KEYS = {
  sanatate: [
    'reps',
    'rounds',
    'reps_per_round',
    'seconds_per_round',
    'pause_seconds',
    'duration_minutes',
    'doses_taken',
    'doses_missed',
  ],
  munca: ['duration_minutes'],
  serviciu: ['duration_minutes'],
  calatorii: ['duration_minutes', 'rating', 'total_cost'],
  concedii: ['duration_minutes', 'rating', 'total_cost'],
  cumparaturi: ['total_cost', 'items_count'],
  casa: ['duration_minutes'],
  locuinta: ['duration_minutes', 'total_cost'],
  studiu: ['pages_read', 'study_minutes', 'rating', 'book_purchase_cost'],
  dezvoltarepersonala: ['pages_read', 'study_minutes', 'rating', 'book_purchase_cost', 'course_total_cost'],
  sarbatori: ['actual_cost', 'quantity'],
  aniversari: ['actual_cost', 'quantity'],
  buget: ['actual_amount', 'amount'],
  masini: ['amount', 'total_cost'],
};

const CATEGORY_DOMAIN_DETAIL_KEYS = {
  munca: ['location'],
  serviciu: ['location'],
  calatorii: ['location', 'hotelName', 'activities', 'hotels', 'plannedTotalCost'],
  concedii: ['location', 'hotelName', 'activities', 'hotels', 'plannedTotalCost'],
  cumparaturi: ['location', 'shoppingItems', 'plannedTotalCost'],
  sarbatori: ['giftName', 'giftStore', 'giftPrice', 'gifts'],
  aniversari: ['giftName', 'giftStore', 'giftPrice', 'gifts'],
  buget: [
    'budgetAmount',
    'budgetStart',
    'budgetEnd',
    'budgetKind',
    'amount',
    'incomeType',
    'expenseType',
    'financialItems',
  ],
  casa: ['location', 'mealName', 'meetingWith', 'recycleItems', 'recycleProgress'],
  locuinta: ['location', 'mealName', 'meetingWith', 'recycleItems', 'recycleProgress'],
  studiu: ['bookTitle', 'pagesRead', 'totalPages', 'studyMinutes', 'books'],
  dezvoltarepersonala: [
    'bookTitle',
    'pagesRead',
    'totalPages',
    'studyMinutes',
    'books',
    'courses',
    'courseTotal',
    'proposalName',
    'proposalTarget',
    'proposalProgress',
    'proposalPeriodStart',
    'proposalPeriodEnd',
    'proposalReminderTime',
    'proposalHistory',
    'proposalRepeatPromptedForEnd',
  ],
  sanatate: ['location', 'healthExercises', 'vices'],
  masini: ['insuranceName', 'serviceName', 'tiresName', 'fuelName', 'price', 'location'],
  taskuriintreconturi: ['location', 'note', 'recipientName'],
};

export function getSubTaskPlanFields(categoryName) {
  const category = normalizeCategory(categoryName);
  return SUBTASK_PLAN_FIELDS[category] || [
    { key: 'duration_minutes', label: 'Durată planificată', unit: 'minute' },
  ];
}

export function getVisibleSubTaskPlanMetrics(categoryName, metrics) {
  const category = normalizeCategory(categoryName);
  const allowedKeys = new Set([
    ...(CATEGORY_PLAN_KEYS[category] || ['duration_minutes']),
    'body_weight_kg',
  ]);
  return Object.fromEntries(
    Object.entries(metrics || {}).filter(([key]) => allowedKeys.has(key)),
  );
}

export function getVisibleSubTaskCompletionMetrics(categoryName, metrics, healthExercises = []) {
  const category = normalizeCategory(categoryName);
  const allowedKeys = new Set([
    ...(CATEGORY_COMPLETION_KEYS[category] || ['duration_minutes']),
    'body_weight_kg',
  ]);
  const healthExerciseKeys = new Set(
    healthExercises.flatMap((exercise) => [
      getHealthExerciseMetricKey(exercise.id, 'reps'),
      getHealthExerciseMetricKey(exercise.id, 'reps_per_round'),
      getHealthExerciseMetricKey(exercise.id, 'rounds'),
      getHealthExerciseMetricKey(exercise.id, 'seconds'),
      getHealthExerciseMetricKey(exercise.id, 'seconds_per_round'),
      getHealthExerciseMetricKey(exercise.id, 'pause_seconds'),
    ]),
  );
  return Object.fromEntries(
    Object.entries(metrics || {}).filter(([key]) =>
      allowedKeys.has(key) || (category === 'sanatate' && healthExerciseKeys.has(key)),
    ),
  );
}

export function getVisibleSubTaskDomainDetails(categoryName, details) {
  const category = normalizeCategory(categoryName);
  const allowedKeys = CATEGORY_DOMAIN_DETAIL_KEYS[category] || [];
  return Object.fromEntries(
    Object.entries(details || {}).filter(([key]) => allowedKeys.includes(key)),
  );
}

export function getHealthExerciseMetricKey(exerciseId, metric) {
  return `healthExercise:${exerciseId}:${metric}`;
}

function getMetricNumber(metrics, key) {
  const value = metrics?.[key];
  if (value === undefined || value === null || value === '') return null;
  const number = Number(String(value).replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

export function getHealthExerciseCompletionDetails(exercise, metrics = {}, forceStructured = false) {
  const repsKey = getHealthExerciseMetricKey(exercise.id, 'reps');
  const repsPerRoundKey = getHealthExerciseMetricKey(exercise.id, 'reps_per_round');
  const roundsKey = getHealthExerciseMetricKey(exercise.id, 'rounds');
  const secondsKey = getHealthExerciseMetricKey(exercise.id, 'seconds');
  const secondsPerRoundKey = getHealthExerciseMetricKey(exercise.id, 'seconds_per_round');
  const pauseKey = getHealthExerciseMetricKey(exercise.id, 'pause_seconds');
  const structured = forceStructured || [repsPerRoundKey, roundsKey, secondsPerRoundKey, pauseKey]
    .some((key) => Object.prototype.hasOwnProperty.call(metrics, key));

  if (!structured) {
    return {
      repetitions: getMetricNumber(metrics, repsKey),
      durationSeconds: getMetricNumber(metrics, secondsKey),
    };
  }

  const repsPerRound = getMetricNumber(metrics, repsPerRoundKey)
    ?? getMetricNumber(metrics, repsKey);
  const rounds = getMetricNumber(metrics, roundsKey);
  const secondsPerRound = getMetricNumber(metrics, secondsPerRoundKey)
    ?? getMetricNumber(metrics, secondsKey);
  const pauseSeconds = getMetricNumber(metrics, pauseKey) ?? 0;
  return {
    repsPerRound,
    rounds,
    secondsPerRound,
    pauseSeconds,
    repetitions: repsPerRound !== null && rounds !== null
      ? repsPerRound * rounds
      : null,
    durationSeconds: rounds !== null && secondsPerRound !== null
      ? rounds * secondsPerRound + Math.max(0, rounds - 1) * pauseSeconds
      : null,
  };
}

export function getHealthExerciseCompletionPlan(exercises = [], metrics = {}, forceStructured = false) {
  return exercises.reduce((total, exercise) => {
    const result = getHealthExerciseCompletionDetails(exercise, metrics, forceStructured);
    return {
      repetitions: total.repetitions + (result.repetitions || 0),
      durationSeconds: total.durationSeconds + (result.durationSeconds || 0),
    };
  }, { repetitions: 0, durationSeconds: 0 });
}

export function getHealthExercisePlan(exercises = []) {
  return exercises.reduce((total, exercise) => {
    const repsPerRound = Number(String(exercise.repsPerRound ?? '').replace(',', '.'));
    const rounds = Number(String(exercise.rounds ?? '').replace(',', '.'));
    const secondsPerRound = Number(String(exercise.secondsPerRound ?? '').replace(',', '.'));
    const pauseSeconds = Number(String(exercise.pauseSeconds || 0).replace(',', '.'));
    if (
      !Number.isInteger(repsPerRound)
      || repsPerRound < 1
      || !Number.isInteger(rounds)
      || rounds < 1
      || !Number.isFinite(secondsPerRound)
      || secondsPerRound <= 0
      || !Number.isFinite(pauseSeconds)
      || pauseSeconds < 0
    ) {
      return total;
    }
    return {
      repetitions: total.repetitions + repsPerRound * rounds,
      durationSeconds: total.durationSeconds
        + rounds * secondsPerRound
        + Math.max(0, rounds - 1) * pauseSeconds,
    };
  }, { repetitions: 0, durationSeconds: 0 });
}

function toNumber(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const number = Number(String(value).replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

// ─── Cursuri (Dezvoltare personală) ──────────────────────────────────────────
// Durata unui curs, în minute (zile × 24h + ore).
export function getCourseDurationMinutes(course) {
  const days = toNumber(course?.days) || 0;
  const hours = toNumber(course?.hours) || 0;
  const total = days * 24 * 60 + hours * 60;
  return total > 0 ? total : 0;
}

export function getCoursesDurationMinutes(courses = []) {
  return courses.reduce((total, course) => total + getCourseDurationMinutes(course), 0);
}

// Prețul unui curs: preț fix dacă e completat, altfel nr. ședințe × preț/ședință.
export function getCourseTotalCost(course) {
  const fixed = toNumber(course?.total);
  if (fixed !== null && fixed > 0) return fixed;
  const sessions = toNumber(course?.sessions);
  const pricePerSession = toNumber(course?.pricePerSession);
  if (sessions === null || sessions <= 0 || pricePerSession === null || pricePerSession < 0) {
    return 0;
  }
  return sessions * pricePerSession;
}

export function getCoursesTotalCost(courses = []) {
  return courses.reduce((total, course) => total + getCourseTotalCost(course), 0);
}

// ─── Viciuri (Sănătate) ───────────────────────────────────────────────────────
// Fiecare viciu are o cantitate de început, o țintă, o unitate și o perioadă.
// În fiecare zi se notează cantitatea curentă în `entries` ([{ id, date, amount }]).
export function normalizeVices(value) {
  const list = Array.isArray(value?.vices)
    ? value.vices
    : Array.isArray(value)
      ? value
      : [];
  const normalizeEntries = (entries) => (Array.isArray(entries)
    ? entries.map((entry) => ({
      id: entry.id || generateId(),
      date: entry.date || '',
      amount: String(entry.amount ?? ''),
    }))
    : []);
  const normalizeCycle = (cycle) => ({
    id: cycle.id || generateId(),
    name: cycle.name || '',
    startAmount: String(cycle.startAmount ?? ''),
    targetAmount: String(cycle.targetAmount ?? ''),
    unit: cycle.unit || '',
    periodStart: cycle.periodStart || '',
    periodEnd: cycle.periodEnd || '',
    reminderTime: cycle.reminderTime || '19:00',
    entries: normalizeEntries(cycle.entries),
  });
  return list.map((vice) => ({
    id: vice.id || generateId(),
    name: vice.name || '',
    startAmount: String(vice.startAmount ?? ''),
    targetAmount: String(vice.targetAmount ?? ''),
    unit: vice.unit || '',
    periodStart: vice.periodStart || '',
    periodEnd: vice.periodEnd || '',
    reminderTime: vice.reminderTime || '19:00',
    entries: normalizeEntries(vice.entries),
    history: Array.isArray(vice.history) ? vice.history.map(normalizeCycle) : [],
    repeatPromptedForEnd: vice.repeatPromptedForEnd || '',
  }));
}

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidVice(vice) {
  const start = Number(String(vice.startAmount).replace(',', '.'));
  const target = Number(String(vice.targetAmount).replace(',', '.'));
  return vice.name.trim().length >= 2
    && Number.isFinite(start)
    && start >= 0
    && Number.isFinite(target)
    && target >= 0
    && vice.unit.trim().length >= 1
    && isCalendarDate(vice.periodStart)
    && isCalendarDate(vice.periodEnd)
    && vice.periodEnd >= vice.periodStart
    && /^([01]\d|2[0-3]):[0-5]\d$/.test(vice.reminderTime || '');
}

// Ultima cantitate înregistrată pentru un viciu (cea mai recentă zi).
export function getViceCurrentAmount(vice) {
  const entries = vice?.entries || [];
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const last = sorted[sorted.length - 1];
  const value = Number(String(last.amount).replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

// Procentul de progres de la cantitatea de început spre țintă.
export function getViceProgressPercent(vice) {
  const start = Number(String(vice?.startAmount).replace(',', '.'));
  const target = Number(String(vice?.targetAmount).replace(',', '.'));
  const current = getViceCurrentAmount(vice);
  if (!Number.isFinite(start) || !Number.isFinite(target) || current === null) return null;
  if (start === target) return 100;
  const towards = start > target ? start - current : current - start;
  const span = Math.abs(start - target);
  return Math.max(0, Math.min(100, Math.round((towards / span) * 100)));
}

// ─── Reciclare (Locuință) ─────────────────────────────────────────────────────
// Urmărire de progres identică cu cea de la Viciuri, dar stocată în `recycleProgress`.
export function normalizeRecycleProgress(value) {
  return normalizeVices({
    vices: Array.isArray(value?.recycleProgress)
      ? value.recycleProgress
      : Array.isArray(value)
        ? value
        : [],
  });
}

export function isValidRecycleTracker(item) {
  return isValidVice(item);
}

export function getRecycleCurrentAmount(item) {
  return getViceCurrentAmount(item);
}

export function getRecycleProgressPercent(item) {
  return getViceProgressPercent(item);
}

// ─── Propuneri (Dezvoltare personală) ────────────────────────────────────────
// Obiectiv unic („citesc N cărți”), cu o perioadă proprie și istoric de cicluri.
// Când perioada se încheie și taskul principal mai continuă, ciclul poate fi
// repetat: progresul se resetează, iar ciclul încheiat se păstrează în `history`.
export function normalizeProposal(value) {
  const source = value || {};
  const normalizeCycle = (cycle) => ({
    id: cycle.id || generateId(),
    name: cycle.name || '',
    target: String(cycle.target ?? ''),
    progress: String(cycle.progress ?? ''),
    periodStart: cycle.periodStart || '',
    periodEnd: cycle.periodEnd || '',
    reminderTime: cycle.reminderTime || '19:00',
  });
  return {
    name: source.proposalName || '',
    target: String(source.proposalTarget ?? ''),
    progress: String(source.proposalProgress ?? ''),
    periodStart: source.proposalPeriodStart || '',
    periodEnd: source.proposalPeriodEnd || '',
    reminderTime: source.proposalReminderTime || '19:00',
    history: Array.isArray(source.proposalHistory)
      ? source.proposalHistory.map(normalizeCycle)
      : [],
    repeatPromptedForEnd: source.proposalRepeatPromptedForEnd || '',
  };
}

export function isValidProposal(proposal) {
  const target = Number(String(proposal.target).replace(',', '.'));
  return proposal.name.trim().length >= 2
    && Number.isFinite(target)
    && target >= 1
    && isCalendarDate(proposal.periodStart)
    && isCalendarDate(proposal.periodEnd)
    && proposal.periodEnd >= proposal.periodStart
    && /^([01]\d|2[0-3]):[0-5]\d$/.test(proposal.reminderTime || '');
}
