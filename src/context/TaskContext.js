import React, { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  DEFAULT_CATEGORIES,
  getCachedData,
  getCacheRevision,
  getPendingChanges,
  queueChange,
  saveCachedData,
} from '../utils/storage';
import {
  createDemoWorkspaceData,
  createDemoSeedTasks,
  createDemoMessageSeed,
} from '../utils/demoTasks';
import { createFullDemoData, createDemoMessages } from '../utils/demoData';
import {
  createNextSubTaskOccurrence,
  createNextTaskOccurrence,
} from '../utils/recurrence';
import { generateId } from '../utils/uuid';
import {
  fetchDemoSnapshot,
  getSyncErrorMessage,
  saveDemoSnapshot,
  saveOfflineChange,
  saveSupportChange,
  syncUserData,
} from '../services/sync';
import {
  scheduleTaskNotification,
  cancelTaskNotifications,
  requestNotificationPermission,
  refreshTaskNotifications,
  getDailyReminderConfig,
  getReminderOffsetConfig,
} from '../services/notifications';
import {
  getHealthExerciseMetricKey,
  getHealthExerciseCompletionDetails,
  getHealthExerciseCompletionPlan,
  getHealthExercisePlan,
  getVisibleSubTaskDomainDetails,
  getVisibleSubTaskPlanMetrics,
  getCoursesTotalCost,
  isValidVice,
  isValidProposal,
  normalizeVices,
  normalizeRecycleProgress,
  normalizeProposal,
} from '../utils/subTaskPlans';
import {
  formatMedicationDose,
  normalizeMedicationPlans,
} from '../utils/medicationPlans';
import {
  DEMO_USER_ID,
  endDemoSession,
  getDemoSessionName,
  getDemoSessionUserId,
  hasDemoSession,
  isDemoUserId,
  isSupabaseConfigured,
  requireSupabase,
  startDemoSession,
  supabase,
} from '../services/supabase';
import {
  authenticateDemoAccount,
  getDemoAccountById,
  DEMO_TEST_ACCOUNTS,
} from '../utils/demoAccounts';

const ACTIONS = {
  SET_DATA: 'SET_DATA',
  ADD_TASK: 'ADD_TASK',
  UPDATE_TASK: 'UPDATE_TASK',
  DELETE_TASK: 'DELETE_TASK',
  ADD_ACTIVITY_ENTRY: 'ADD_ACTIVITY_ENTRY',
  DELETE_ACTIVITY_ENTRY: 'DELETE_ACTIVITY_ENTRY',
  UPDATE_ACTIVITY_ENTRY: 'UPDATE_ACTIVITY_ENTRY',
  ADD_CATEGORY: 'ADD_CATEGORY',
  UPDATE_CATEGORY: 'UPDATE_CATEGORY',
  DELETE_CATEGORY: 'DELETE_CATEGORY',
  SET_USER: 'SET_USER',
  SET_SUPPORT_SESSION: 'SET_SUPPORT_SESSION',
  LOGOUT: 'LOGOUT',
  SET_LOADING: 'SET_LOADING',
  SET_FILTER: 'SET_FILTER',
  SET_SYNC: 'SET_SYNC',
};

const initialState = {
  tasks: [],
  categories: [],
  activityEntries: [],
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
  demoMessages: [],
  supportSession: null,
  user: null,
  loading: true,
  filter: 'all',
  syncStatus: 'idle',
  syncError: '',
  pendingChanges: 0,
};

const ENTITY_CACHE_KEYS = {
  task: 'tasks',
  category: 'categories',
  activityEntry: 'activityEntries',
  departmentTask: 'departmentTasks',
  taskChangeRequest: 'taskChangeRequests',
};

function isDemoWorkspaceAdmin(user) {
  return Boolean(user?.isDemo && user?.demoRole === 'admin');
}

function isDemoWorkspaceEditor(user) {
  return Boolean(user?.isDemo
    && user?.demoRole
    && user.demoRole !== 'demo');
}

function mergeDemoSeedItems(currentItems, seededItems, getKey) {
  const mergedItems = Array.isArray(currentItems) ? [...currentItems] : [];
  const existingKeys = new Set(mergedItems.map(getKey));
  seededItems.forEach((item) => {
    const key = getKey(item);
    if (existingKeys.has(key)) return;
    existingKeys.add(key);
    mergedItems.push(item);
  });
  return mergedItems;
}

const DEMO_DATA_VERSION = 24;
const DEMO_MESSAGE_TARGET = 100;

function mergeDefaultCategories(currentCategories) {
  const current = Array.isArray(currentCategories) ? currentCategories : [];
  const defaultsById = new Map(DEFAULT_CATEGORIES.map((category) => [category.id, category]));
  const merged = current.map((category) => {
    const preset = defaultsById.get(category.id);
    return preset ? { ...category, ...preset } : category;
  });
  DEFAULT_CATEGORIES.forEach((category) => {
    if (!merged.some((item) => item.id === category.id)) {
      merged.push({ ...category });
    }
  });
  return merged;
}

function seedDemoData(data, userId) {
  const currentVersion = Number(data.demoDataVersion) || 0;
  data.categories = mergeDefaultCategories(data.categories);

  if (currentVersion >= DEMO_DATA_VERSION) {
    return;
  }

  const seededTasks = createDemoSeedTasks();
  // Înlocuim integral datele demo (task-uri și mesaje) pentru ca modificările
  // din generator să se reflecte și pentru conturile deja populate.
  data.tasks = (Array.isArray(data.tasks) ? data.tasks : []).filter(
    (task) => !String(task.id || '').startsWith('demo-')
  );
  data.tasks = mergeDemoSeedItems(
    data.tasks,
    seededTasks,
    (task) => task.id,
  );

  const seededMessages = createDemoMessageSeed(seededTasks, DEMO_MESSAGE_TARGET, userId);
  data.demoMessages = (Array.isArray(data.demoMessages) ? data.demoMessages : []).filter(
    (message) => !String(message.id || '').startsWith('demo-message-')
  );
  data.demoMessages = mergeDemoSeedItems(
    data.demoMessages,
    seededMessages,
    (message) => message.id,
  );
  data.activityEntries = Array.isArray(data.activityEntries) ? data.activityEntries : [];

  const workspaceData = createDemoWorkspaceData(userId);
  data.organizations = mergeDemoSeedItems(
    data.organizations,
    workspaceData.organizations,
    (organization) => organization.id,
  );
  data.organizationMemberships = mergeDemoSeedItems(
    data.organizationMemberships,
    workspaceData.organizationMemberships,
    (membership) => `${membership.organizationId}:${membership.userId}`,
  );
  data.departments = mergeDemoSeedItems(
    data.departments,
    workspaceData.departments,
    (department) => department.id,
  );
  data.departmentMemberships = mergeDemoSeedItems(
    data.departmentMemberships,
    workspaceData.departmentMemberships,
    (membership) => `${membership.departmentId}:${membership.userId}`,
  );
  data.organizationMembers = mergeDemoSeedItems(
    data.organizationMembers,
    workspaceData.organizationMembers,
    (member) => member.userId,
  );
  data.departmentTasks = Array.isArray(data.departmentTasks) ? data.departmentTasks : [];
  data.taskChangeRequests = Array.isArray(data.taskChangeRequests) ? data.taskChangeRequests : [];
  data.organizationAuditLogs = Array.isArray(data.organizationAuditLogs) ? data.organizationAuditLogs : [];
  data.workspaceAccessRequests = Array.isArray(data.workspaceAccessRequests) ? data.workspaceAccessRequests : [];

  data.demoDataVersion = DEMO_DATA_VERSION;
  data.demoProgressDataVersion = 2;
  data.demoAnalyticsDataVersion = 3;
}

function hasScheduledSubTaskReminder(task) {
  return (task.subTasks || []).some((item) =>
    typeof item !== 'string'
      && !item.completed
      && (item.kind === 'medication'
        ? normalizeMedicationPlans(item.medication).some((medication) =>
          medication.startDate && medication.endDate && medication.times.length,
        )
        : item.startsAt),
  );
}

function taskUsesDeviceNotifications(task) {
  const methods = task.domainDetails?.notificationMethods || ['device'];
  return methods.some((method) => ['device', 'vibrate'].includes(method));
}

const COMPLETION_METRIC_LABELS = {
  body_weight_kg: ['Greutate actuală', 'kg'],
  weight_kg: ['Greutate', 'kg'],
  reps: ['Repetări', 'repetări'],
  reps_per_round: ['Repetări pe serie', 'repetări'],
  rounds: ['Serii efectuate', 'serii'],
  minutes: ['Durată', 'minute'],
  duration_minutes: ['Durată efectivă', 'minute'],
  minutes_per_round: ['Minute pe serie', 'minute'],
  seconds_per_round: ['Timp pe serie', 'secunde'],
  pause_seconds: ['Pauză între serii', 'secunde'],
  pause_minutes: ['Pauză totală', 'minute'],
  pages_read: ['Pagini citite', 'pagini'],
  pagesRead: ['Pagini citite', 'pagini'],
  total_pages: ['Total pagini', 'pagini'],
  study_minutes: ['Timp de studiu', 'minute'],
  studyMinutes: ['Timp de studiu', 'minute'],
  book_purchase_cost: ['Investiție în carte nouă', 'lei'],
  course_total_cost: ['Preț total cursuri', 'lei'],
  total_cost: ['Cost total', 'lei'],
  actual_cost: ['Cost efectiv', 'lei'],
  items_count: ['Produse cumpărate', 'produse'],
  rating: ['Cât ți-a plăcut', 'din 5'],
  tasks_completed: ['Sarcini realizate', 'sarcini'],
  quantity: ['Cantitate efectivă', ''],
  doses_taken: ['Doze luate', 'doze'],
  doses_missed: ['Doze omise', 'doze'],
};

const CATEGORY_COMPLETION_METRICS = {
  sanatate: ['reps', 'rounds', 'duration_minutes'],
  munca: ['duration_minutes'],
  serviciu: ['duration_minutes'],
  calatorii: ['duration_minutes', 'rating', 'total_cost'],
  concedii: ['duration_minutes', 'rating', 'total_cost'],
  cumparaturi: ['total_cost', 'items_count'],
  casa: ['duration_minutes'],
  locuinta: ['duration_minutes', 'total_cost'],
  studiu: ['pages_read', 'study_minutes', 'rating'],
  dezvoltarepersonala: ['pages_read', 'study_minutes', 'rating'],
  sarbatori: ['actual_cost', 'quantity'],
  aniversari: ['actual_cost', 'quantity'],
  buget: ['actual_amount', 'amount'],
  masini: ['amount', 'total_cost'],
};

function normalizeCompletionCategory(value) {
  return String(value || '')
    .toLocaleLowerCase('ro-RO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getCompletionMetricFields(categoryName, subTask) {
  const category = normalizeCompletionCategory(categoryName);
  const plannedKeys = Object.keys(getVisibleSubTaskPlanMetrics(category, subTask?.metricValues));
  const healthExercises = category === 'sanatate'
    ? subTask?.domainDetails?.healthExercises || []
    : [];
  const healthExerciseFields = healthExercises.flatMap((exercise) => [
    {
      key: getHealthExerciseMetricKey(exercise.id, 'reps_per_round'),
      label: `${exercise.name} — repetări pe serie`,
      unit: 'repetări',
    },
    {
      key: getHealthExerciseMetricKey(exercise.id, 'rounds'),
      label: `${exercise.name} — serii efectuate`,
      unit: 'serii',
    },
    {
      key: getHealthExerciseMetricKey(exercise.id, 'seconds_per_round'),
      label: `${exercise.name} — secunde pe serie`,
      unit: 'secunde',
    },
    {
      key: getHealthExerciseMetricKey(exercise.id, 'pause_seconds'),
      label: `${exercise.name} — pauză între serii`,
      unit: 'secunde',
    },
  ]);
  const keys = subTask?.kind === 'course' && category === 'dezvoltarepersonala'
    ? ['course_total_cost']
    : subTask?.kind === 'medication' && category === 'sanatate'
    ? ['doses_taken', 'doses_missed']
    : healthExerciseFields.length
    ? healthExerciseFields.map((field) => field.key)
    : category === 'sanatate'
    ? ['reps_per_round', 'rounds', 'seconds_per_round', 'pause_seconds']
    : [...(CATEGORY_COMPLETION_METRICS[category] || ['duration_minutes']), ...plannedKeys];
  const tracking = subTask?.trackingMetrics || {};
  if (tracking.weightKg) keys.push('body_weight_kg');
  const dynamicFieldsByKey = new Map(healthExerciseFields.map((field) => [field.key, field]));
  return [...new Set(keys)].map((key) => dynamicFieldsByKey.get(key) || ({
    key,
    label: COMPLETION_METRIC_LABELS[key]?.[0] || key.replace(/[_-]/g, ' '),
    unit: COMPLETION_METRIC_LABELS[key]?.[1] || '',
  }));
}

function parseShoppingCompletionList(value) {
  const lines = value.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines.map((line) => {
    const [name = '', quantity = '', rawUnitPrice = ''] = line.split('|').map((part) => part.trim());
    const amount = Number(quantity.match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
    const unitPrice = Number(rawUnitPrice.replace(/[^\d,.-]/g, '').replace(',', '.'));
    if (!name || !quantity || !rawUnitPrice || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error('Introdu fiecare produs în formatul nume | cantitate | preț/unitate.');
    }
    return {
      name,
      quantity,
      unitPrice,
      estimatedPrice: amount * unitPrice,
    };
  });
}

function getPlannedCompletionMetrics(categoryName, subTask) {
  const category = normalizeCompletionCategory(categoryName);
  const domainDetails = getVisibleSubTaskDomainDetails(categoryName, subTask?.domainDetails);
  const plannedMetrics = { ...getVisibleSubTaskPlanMetrics(categoryName, subTask?.metricValues) };

  const addNumber = (key, value) => {
    if (value === undefined || value === null || value === '') return;
    const number = Number(String(value).replace(',', '.'));
    if (Number.isFinite(number)) plannedMetrics[key] = number;
  };
  const readNumber = (value) => {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const number = Number(String(value).replace(',', '.'));
    return Number.isFinite(number) ? number : null;
  };

  if (category === 'sanatate') {
    for (const key of ['reps_per_round', 'rounds', 'seconds_per_round', 'pause_seconds']) {
      addNumber(key, subTask?.metricValues?.[key]);
    }

    const exercises = domainDetails.healthExercises || [];
    if (exercises.length) {
      exercises.forEach((exercise) => {
        const exercisePlan = getHealthExercisePlan([exercise]);
        const exerciseFields = {
          reps_per_round: exercise.repsPerRound,
          rounds: exercise.rounds,
          seconds_per_round: exercise.secondsPerRound,
          pause_seconds: exercise.pauseSeconds,
        };
        Object.entries(exerciseFields).forEach(([key, value]) => {
          addNumber(getHealthExerciseMetricKey(exercise.id, key), value);
        });
        const repetitionsKey = getHealthExerciseMetricKey(exercise.id, 'reps');
        const durationKey = getHealthExerciseMetricKey(exercise.id, 'seconds');
        if (exercisePlan.repetitions > 0) plannedMetrics[repetitionsKey] = exercisePlan.repetitions;
        if (exercisePlan.durationSeconds > 0) plannedMetrics[durationKey] = exercisePlan.durationSeconds;
      });
      const totals = getHealthExerciseCompletionPlan(exercises, plannedMetrics, true);
      if (totals.repetitions > 0) plannedMetrics.reps = totals.repetitions;
      if (totals.durationSeconds > 0) plannedMetrics.duration_minutes = totals.durationSeconds / 60;
    }
  }

  if (category === 'cumparaturi') {
    const items = domainDetails.shoppingItems || [];
    const itemCount = items.reduce((total, item) => {
      const amount = Number(String(item.quantity || '').match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    if (itemCount > 0) plannedMetrics.items_count = itemCount;
    let hasCompletePrices = items.length > 0;
    const itemTotal = items.reduce((total, item) => {
      const amount = readNumber(String(item.quantity || '').match(/[\d]+(?:[.,]\d+)?/)?.[0]);
      const unitPrice = readNumber(item.unitPrice);
      const estimatedPrice = readNumber(item.estimatedPrice);
      if (estimatedPrice === null && (amount === null || unitPrice === null)) {
        hasCompletePrices = false;
      }
      const price = estimatedPrice !== null
        ? estimatedPrice
        : amount !== null && unitPrice !== null
        ? amount * unitPrice
        : 0;
      return total + price;
    }, 0);
    const plannedTotal = readNumber(domainDetails.plannedTotalCost);
    if (plannedTotal !== null) plannedMetrics.total_cost = plannedTotal;
    else if (hasCompletePrices) plannedMetrics.total_cost = itemTotal;
  }

  if (category === 'dezvoltarepersonala' || category === 'studiu') {
    addNumber('pages_read', domainDetails.pagesRead);
    addNumber('total_pages', domainDetails.totalPages);
    addNumber('study_minutes', domainDetails.studyMinutes);
    if (subTask?.kind === 'course') {
      const coursesTotal = getCoursesTotalCost(domainDetails.courses || []);
      if (coursesTotal > 0) plannedMetrics.course_total_cost = coursesTotal;
    }
  }

  if (category === 'aniversari' || category === 'sarbatori') addNumber('actual_cost', domainDetails.giftPrice);

  if (subTask?.kind === 'medication' && category === 'sanatate') {
    const dosesPerDay = normalizeMedicationPlans(subTask.medication)
      .reduce((total, medication) => total + medication.times.length, 0);
    if (dosesPerDay > 0) {
      plannedMetrics.doses_taken = dosesPerDay;
      plannedMetrics.doses_missed = 0;
    }
  }

  return plannedMetrics;
}

// La finalizarea unui subtask „Cursuri”, prețul total intră în Buget ca cheltuială.
function buildCourseCompletionDomainDetails(subTask, review) {
  if (subTask?.kind !== 'course') return null;
  if (!review?.completed) return { finalAmount: null, finalBudgetKind: null };
  const raw = review.actualMetricValues?.course_total_cost;
  let total = Number(raw);
  if (!Number.isFinite(total) || total <= 0) {
    const courses = getVisibleSubTaskDomainDetails('dezvoltarepersonala', subTask.domainDetails).courses || [];
    total = getCoursesTotalCost(courses);
  }
  if (!Number.isFinite(total) || total <= 0) return { finalAmount: null, finalBudgetKind: null };
  return { finalAmount: total, finalBudgetKind: 'expense', finalType: 'education' };
}

function taskReducer(state, action) {
  switch (action.type) {
    case ACTIONS.SET_DATA:
      return {
        ...state,
        tasks: action.payload.tasks,
        categories: action.payload.categories,
        activityEntries: action.payload.activityEntries || [],
        organizations: action.payload.organizations || [],
        organizationMemberships: action.payload.organizationMemberships || [],
        departments: action.payload.departments || [],
        departmentMemberships: action.payload.departmentMemberships || [],
        organizationMembers: action.payload.organizationMembers || [],
        departmentTasks: action.payload.departmentTasks || [],
        taskChangeRequests: action.payload.taskChangeRequests || [],
        organizationAuditLogs: action.payload.organizationAuditLogs || [],
        platformSuperAdmins: action.payload.platformSuperAdmins || [],
        workspaceAccessRequests: action.payload.workspaceAccessRequests || [],
        demoMessages: action.payload.demoMessages || [],
      };
    case ACTIONS.ADD_TASK:
      return {
        ...state,
        tasks: [...state.tasks.filter((task) => task.id !== action.payload.id), action.payload],
      };
    case ACTIONS.UPDATE_TASK:
      return {
        ...state,
        tasks: state.tasks.map((task) => task.id === action.payload.id ? action.payload : task),
      };
    case ACTIONS.DELETE_TASK:
      return { ...state, tasks: state.tasks.filter((task) => task.id !== action.payload) };
    case ACTIONS.ADD_ACTIVITY_ENTRY:
      return { ...state, activityEntries: [...state.activityEntries, action.payload] };
    case ACTIONS.UPDATE_ACTIVITY_ENTRY:
      return {
        ...state,
        activityEntries: state.activityEntries.map((entry) =>
          entry.id === action.payload.id ? action.payload : entry
        ),
      };
    case ACTIONS.DELETE_ACTIVITY_ENTRY:
      return {
        ...state,
        activityEntries: state.activityEntries.filter((entry) => entry.id !== action.payload),
      };
    case ACTIONS.ADD_CATEGORY:
      return { ...state, categories: [...state.categories, action.payload] };
    case ACTIONS.UPDATE_CATEGORY:
      return {
        ...state,
        categories: state.categories.map((cat) =>
          cat.id === action.payload.id ? action.payload : cat
        ),
      };
    case ACTIONS.DELETE_CATEGORY:
      return {
        ...state,
        categories: state.categories.filter((cat) => cat.id !== action.payload),
        // Dezasociază task-urile din categoria ștearsă
        tasks: state.tasks.map((t) =>
          t.categoryId === action.payload ? { ...t, categoryId: null } : t
        ),
      };
    case ACTIONS.SET_USER:
      return { ...state, user: action.payload };
    case ACTIONS.SET_SUPPORT_SESSION:
      return { ...state, supportSession: action.payload };
    case ACTIONS.LOGOUT:
      return {
        ...state,
        user: null,
        tasks: [],
        categories: [],
        activityEntries: [],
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
        demoMessages: [],
        supportSession: null,
        syncError: '',
        pendingChanges: 0,
      };
    case ACTIONS.SET_LOADING:
      return { ...state, loading: action.payload };
    case ACTIONS.SET_FILTER:
      return { ...state, filter: action.payload };
    case ACTIONS.SET_SYNC:
      return { ...state, ...action.payload };
    default:
      return state;
  }
}

const TaskContext = createContext(null);

const mapUser = (user) => ({
  id: user.id,
  email: user.email || '',
  name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Utilizator',
  createdAt: user.created_at,
});

function toLocalCalendarDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addCalendarDays(value, amount) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + amount);
  return toLocalCalendarDate(date);
}

export const TaskProvider = ({ children }) => {
  const [state, dispatch] = useReducer(taskReducer, initialState);
  const [completionReview, setCompletionReview] = useState(null);
  const [repeatCyclePrompt, setRepeatCyclePrompt] = useState(null);
  const [recurrenceCheck, setRecurrenceCheck] = useState(0);
  const [repeatCycleCheck, setRepeatCycleCheck] = useState(0);
  const repeatCycleLocksRef = useRef(new Set());
  const currentUserId = state.user?.id;
  const currentUserIdRef = useRef(currentUserId);
  const supportSessionRef = useRef(state.supportSession);
  const lastCacheRevisionRef = useRef(undefined);
  const supportAdminRef = useRef(null);
  const taskCreateRef = useRef(null);
  const departmentTaskMutationRef = useRef(null);
  const recurrenceGenerationRef = useRef(new Set());
  // Sincronizarea conturilor demo: ultima versiune publicată în cloud per cont
  // demo, plus coada de publicare cu debounce (evită cereri la fiecare tastă).
  const demoPushedAtRef = useRef(new Map());
  const demoPushTimersRef = useRef(new Map());
  const demoPendingDataRef = useRef(new Map());

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  useEffect(() => {
    supportSessionRef.current = state.supportSession;
  }, [state.supportSession]);

  useEffect(() => {
    if (!currentUserId) return undefined;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;

    let active = true;
    const reloadDemoCache = async () => {
      if (!active || !state.user?.isDemo) return;
      const revision = await getCacheRevision(currentUserId);
      if (revision !== null && revision === lastCacheRevisionRef.current) return;
      lastCacheRevisionRef.current = revision;
      const cached = await getCachedData(currentUserId);
      dispatch({ type: ACTIONS.SET_DATA, payload: cached });
    };
    const handleStorage = (event) => {
      if (event.key && event.key !== `TaskManager_v2_${currentUserId}`) return;
      reloadDemoCache();
    };
    const handleDemoSync = () => reloadDemoCache();

    window.addEventListener('storage', handleStorage);
    window.addEventListener('TaskManagerDemoSync', handleDemoSync);
    const pollTimer = window.setInterval(reloadDemoCache, 3000);
    return () => {
      active = false;
      window.clearInterval(pollTimer);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('TaskManagerDemoSync', handleDemoSync);
    };
  }, [currentUserId, state.user?.isDemo]);

  const assertWritable = () => {
    if (state.supportSession && Date.parse(state.supportSession.expiresAt) <= Date.now()) {
      throw new Error('Sesiunea de suport a expirat. Încheie sesiunea pentru a reveni la contul administratorului.');
    }
  };

  const updatePendingCount = async (userId) => {
    const changes = await getPendingChanges(userId);
    dispatch({ type: ACTIONS.SET_SYNC, payload: { pendingChanges: changes.length } });
  };

  // Aplică în aplicație snapshot-ul demo primit din cloud.
  const adoptDemoSnapshot = useCallback(async (userId, remote) => {
    const remoteData = remote?.data;
    if (!remoteData || !Array.isArray(remoteData.tasks)) return null;
    // Nu suprascriem seed-ul local cu un snapshot generat de o versiune mai veche
    // a datelor demo (ex. după reducerea numărului de task-uri).
    if ((Number(remoteData.demoDataVersion) || 0) < DEMO_DATA_VERSION) return null;
    await saveCachedData(userId, remoteData);
    if (remote?.updatedAt) demoPushedAtRef.current.set(userId, remote.updatedAt);
    if (currentUserIdRef.current === userId) {
      dispatch({ type: ACTIONS.SET_DATA, payload: remoteData });
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: { syncStatus: 'synced', syncError: '', pendingChanges: 0 },
      });
    }
    return remoteData;
  }, []);

  // Publică în cloud starea locală a unui cont demo (cu debounce).
  const scheduleDemoPush = useCallback((userId, data) => {
    if (!isSupabaseConfigured || !isDemoUserId(userId)) return;
    demoPendingDataRef.current.set(userId, data);
    const existing = demoPushTimersRef.current.get(userId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      demoPushTimersRef.current.delete(userId);
      const queued = demoPendingDataRef.current.get(userId);
      demoPendingDataRef.current.delete(userId);
      if (!queued) return;
      try {
        const updatedAt = await saveDemoSnapshot(userId, queued);
        if (!updatedAt) return;
        demoPushedAtRef.current.set(userId, updatedAt);
        if (currentUserIdRef.current === userId) {
          dispatch({
            type: ACTIONS.SET_SYNC,
            payload: { syncStatus: 'synced', syncError: '', pendingChanges: 0 },
          });
        }
      } catch (error) {
        if (currentUserIdRef.current === userId) {
          dispatch({
            type: ACTIONS.SET_SYNC,
            payload: { syncStatus: 'local', syncError: getSyncErrorMessage(error) },
          });
        }
      }
    }, 700);
    demoPushTimersRef.current.set(userId, timer);
  }, []);

  // Salvează local datele unui cont demo și le publică în cloud.
  const commitDemoData = useCallback(async (userId, data) => {
    await saveCachedData(userId, data);
    scheduleDemoPush(userId, data);
    return data;
  }, [scheduleDemoPush]);

  // Trage snapshot-ul demo din cloud (folosit la polling / reconectare / manual).
  const refreshDemoSnapshot = useCallback(async (userId) => {
    if (!userId || !isDemoUserId(userId) || !isSupabaseConfigured) return;
    try {
      const remote = await fetchDemoSnapshot(userId);
      if (!remote?.data || !Array.isArray(remote.data.tasks)) return;
      const remoteAt = remote.updatedAt ? new Date(remote.updatedAt).getTime() : 0;
      const localAt = new Date(demoPushedAtRef.current.get(userId) || 0).getTime();
      if (remoteAt && remoteAt <= localAt) return;
      await adoptDemoSnapshot(userId, remote);
    } catch (error) {
      if (currentUserIdRef.current === userId) {
        dispatch({
          type: ACTIONS.SET_SYNC,
          payload: { syncStatus: 'local', syncError: getSyncErrorMessage(error) },
        });
      }
    }
  }, [adoptDemoSnapshot]);

  // La autentificare: preia snapshot-ul demo din cloud sau publică datele locale.
  const pullDemoSnapshot = useCallback(async (userId, localData = null) => {
    if (!userId || !isDemoUserId(userId) || !isSupabaseConfigured) return;
    try {
      const remote = await fetchDemoSnapshot(userId);
      // Adoptăm snapshot-ul din cloud doar dacă e la o versiune validă; altfel
      // publicăm datele locale proaspăt regenerate peste cel vechi.
      const adopted = await adoptDemoSnapshot(userId, remote);
      if (adopted) return;
      const local = localData || await getCachedData(userId);
      const updatedAt = await saveDemoSnapshot(userId, local);
      if (updatedAt) demoPushedAtRef.current.set(userId, updatedAt);
      if (currentUserIdRef.current === userId) {
        dispatch({
          type: ACTIONS.SET_SYNC,
          payload: { syncStatus: 'synced', syncError: '', pendingChanges: 0 },
        });
      }
    } catch (error) {
      if (currentUserIdRef.current === userId) {
        dispatch({
          type: ACTIONS.SET_SYNC,
          payload: { syncStatus: 'local', syncError: getSyncErrorMessage(error) },
        });
      }
    }
  }, [adoptDemoSnapshot]);

  const refreshData = useCallback(async (userId = currentUserIdRef.current) => {
    if (!userId || !supabase) return;
    if (isDemoUserId(userId)) {
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: { syncStatus: 'syncing', syncError: '' },
      });
      await refreshDemoSnapshot(userId);
      return;
    }
    const supportSession = supportSessionRef.current;
    const isSupportUser = supportSession?.targetUserId === userId;
    if (isSupportUser && Date.parse(supportSession.expiresAt) <= Date.now()) return;
    dispatch({
      type: ACTIONS.SET_SYNC,
      payload: { syncStatus: 'syncing', syncError: '' },
    });
    try {
      const data = await syncUserData(userId, { supportSession: isSupportUser });
      if (currentUserIdRef.current !== userId) return;
      dispatch({ type: ACTIONS.SET_DATA, payload: data });
      const changes = isSupportUser ? [] : await getPendingChanges(userId);
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: {
          syncStatus: changes.length ? 'pending' : 'synced',
          pendingChanges: changes.length,
          syncError: '',
        },
      });
    } catch (error) {
      let syncError = getSyncErrorMessage(error);
      let pendingChanges = 0;
      if (!isSupportUser) {
        try {
          const cached = await getCachedData(userId);
          const changes = await getPendingChanges(userId);
          if (currentUserIdRef.current !== userId) return;
          dispatch({ type: ACTIONS.SET_DATA, payload: cached });
          pendingChanges = changes.length;
        } catch (storageError) {
          syncError = `${syncError} Cache local: ${getSyncErrorMessage(storageError)}`;
        }
      }
      if (currentUserIdRef.current !== userId) return;
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: {
          syncStatus: 'error',
          pendingChanges,
          syncError,
        },
      });
    }
  }, [refreshDemoSnapshot]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        if (supabase) {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          if (!active) return;
          if (data.session?.user) {
            const adminUser = mapUser(data.session.user);
            await endDemoSession();
            let supportRows;
            const { data: activeRows, error: supportLookupError } = await supabase
              .rpc('get_active_user_support');
            if (supportLookupError) {
              if (supportLookupError.code !== 'PGRST202') {
                currentUserIdRef.current = adminUser.id;
                dispatch({ type: ACTIONS.SET_USER, payload: adminUser });
                dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(adminUser.id) });
                dispatch({
                  type: ACTIONS.SET_SYNC,
                  payload: {
                    syncStatus: 'error',
                    syncError: `Sesiunea de suport nu a putut fi verificată: ${getSyncErrorMessage(supportLookupError)}`,
                  },
                });
                return;
              }
              console.warn('Sesiunile de suport nu sunt disponibile până la aplicarea schemei actualizate.');
            } else {
              supportRows = activeRows || [];
            }

            const support = supportRows?.[0];
            if (support && new Date(support.expires_at).getTime() <= Date.now()) {
              const { error } = await supabase.rpc('end_user_support', {
                support_session_id: support.session_id,
              });
              if (error) throw error;
            } else if (support) {
              const supportSession = {
                id: support.session_id,
                adminId: adminUser.id,
                targetUserId: support.target_user_id,
                targetName: support.display_name,
                reason: support.reason,
                expiresAt: support.expires_at,
              };
              const targetUser = {
                id: support.target_user_id,
                name: support.display_name || 'Utilizator',
                email: support.email || '',
                isSupport: true,
              };
              supportAdminRef.current = adminUser;
              supportSessionRef.current = supportSession;
              currentUserIdRef.current = targetUser.id;
              dispatch({ type: ACTIONS.SET_SUPPORT_SESSION, payload: supportSession });
              dispatch({ type: ACTIONS.SET_USER, payload: targetUser });
              dispatch({
                type: ACTIONS.SET_DATA,
                payload: await syncUserData(targetUser.id, { supportSession: true }),
              });
              dispatch({
                type: ACTIONS.SET_SYNC,
                payload: { syncStatus: 'synced', syncError: '', pendingChanges: 0 },
              });
              return;
            }

            currentUserIdRef.current = adminUser.id;
            dispatch({ type: ACTIONS.SET_USER, payload: adminUser });
            dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(adminUser.id) });
            await refreshData(adminUser.id);
            return;
          }
        }

        if (await hasDemoSession()) {
          if (!active) return;
          const userId = await getDemoSessionUserId();
          const account = getDemoAccountById(userId);
          const user = {
            id: userId,
            name: account?.name || await getDemoSessionName(),
            email: account?.email || 'Date demo sincronizate între dispozitive',
            createdAt: new Date().toISOString(),
            isDemo: true,
            demoRole: account?.role || 'demo',
          };
          currentUserIdRef.current = user.id;
          dispatch({ type: ACTIONS.SET_USER, payload: user });
          const data = await getCachedData(user.id);
          seedDemoData(data, user.id);
          await saveCachedData(user.id, data);
          if (!active) return;
          dispatch({ type: ACTIONS.SET_DATA, payload: data });
          dispatch({
            type: ACTIONS.SET_SYNC,
            payload: { syncStatus: 'local', syncError: '', pendingChanges: 0 },
          });
          pullDemoSnapshot(user.id, data).catch(() => {});
          return;
        }
      } catch (error) {
        if (active) {
          dispatch({
            type: ACTIONS.SET_SYNC,
            payload: { syncStatus: 'error', syncError: getSyncErrorMessage(error) },
          });
        }
      } finally {
        if (active) dispatch({ type: ACTIONS.SET_LOADING, payload: false });
      }
    };
    initialize();
    return () => {
      active = false;
    };
  }, [refreshData, pullDemoSnapshot]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setRecurrenceCheck((value) => value + 1);
        setRepeatCycleCheck((value) => value + 1);
        if (currentUserId) refreshData(currentUserId);
        if (!supportSessionRef.current) {
          refreshTaskNotifications(state.tasks).catch((error) =>
            console.warn('Reminder-ele recurente nu au putut fi actualizate:', error.message)
          );
        }
      }
    });
    return () => subscription.remove();
  }, [currentUserId, refreshData, state.tasks]);

  // Sincronizare în timp real între dispozitive (Supabase Realtime).
  // Când alt dispozitiv modifică taskurile / categoriile / activitățile
  // aceluiași cont, datele locale se reîncarcă automat. Se aplică doar
  // conturilor reale (conturile demo nu trec prin Supabase). La reconectare
  // canalul se re-abonează și declanșează o reîncărcare completă.
  useEffect(() => {
    if (!supabase || !currentUserId || state.user?.isDemo || isDemoUserId(currentUserId)) {
      return undefined;
    }
    if (state.supportSession) return undefined;
    let debounceTimer = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        refreshData(currentUserId).catch(() => {});
      }, 600);
    };
    const clearTimer = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    };
    const channel = supabase
      .channel(`sync-${currentUserId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${currentUserId}` },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories', filter: `user_id=eq.${currentUserId}` },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activity_entries', filter: `user_id=eq.${currentUserId}` },
        scheduleRefresh,
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') scheduleRefresh();
      });

    return () => {
      clearTimer();
      supabase.removeChannel(channel);
    };
  }, [currentUserId, state.user?.isDemo, state.supportSession, refreshData]);

  // Sincronizare cont demo între dispozitive: snapshot partajat în cloud
  // (`demo_snapshots`). Realtime acolo unde este disponibil + polling periodic
  // ca plasă de siguranță.
  useEffect(() => {
    if (!supabase || !currentUserId || !state.user?.isDemo || !isDemoUserId(currentUserId)) {
      return undefined;
    }
    let cancelled = false;
    const syncNow = () => {
      if (cancelled) return;
      refreshDemoSnapshot(currentUserId).catch(() => {});
    };
    syncNow();
    const pollTimer = setInterval(syncNow, 10000);
    let channel = null;
    try {
      channel = supabase
        .channel(`demo-sync-${currentUserId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'demo_snapshots',
            filter: `demo_user_id=eq.${currentUserId}`,
          },
          syncNow,
        )
        .subscribe();
    } catch (error) {
      console.warn('Sincronizarea demo în timp real nu este disponibilă:', error?.message);
    }
    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [currentUserId, state.user?.isDemo, refreshDemoSnapshot]);

  const mutate = async (entity, operation, record, action) => {
    if (!state.user) throw new Error('Autentifică-te pentru a modifica datele.');
    assertWritable();
    const key = ENTITY_CACHE_KEYS[entity];
    if (!key) throw new Error(`Entitatea nu poate fi modificată: ${entity}.`);
    if (state.supportSession) {
      await saveSupportChange(state.user.id, entity, operation, record);
      if (currentUserIdRef.current !== state.user.id) return;
      dispatch(action);
      await refreshData(state.user.id);
      return;
    }
    if (state.user.isDemo) {
      const cached = await getCachedData(state.user.id);
      const records = operation === 'delete'
        ? cached[key].filter((item) => item.id !== record.id)
        : [...cached[key].filter((item) => item.id !== record.id), record];
      await commitDemoData(state.user.id, { ...cached, [key]: records });
      if (currentUserIdRef.current !== state.user.id) return;
      dispatch(action);
      return;
    }
    await saveOfflineChange(state.user.id, entity, operation, record);
    if (currentUserIdRef.current !== state.user.id) return;
    dispatch(action);
    await updatePendingCount(state.user.id);
    await refreshData(state.user.id);
  };

  const addTask = (task) => {
    assertWritable();
    const hasSubTaskReminder = hasScheduledSubTaskReminder(task);
    if (!task.completed && taskUsesDeviceNotifications(task) && (
      task.dueDate
      || (task.hasReminder && task.reminderAt)
      || hasSubTaskReminder
      || Boolean(getDailyReminderConfig(task))
      || Boolean(getReminderOffsetConfig(task))
    )) {
      requestNotificationPermission().then((granted) => {
        if (granted) return scheduleTaskNotification(task);
        return null;
      }).catch((error) => console.warn('Reminderul nu a putut fi programat:', error.message));
    }
    return mutate('task', 'upsert', task, {
      type: ACTIONS.ADD_TASK,
      payload: task,
    });
  };

  taskCreateRef.current = addTask;

  const updateTask = (task) => {
    assertWritable();
    cancelTaskNotifications(task.id).then(() => {
      const hasSubTaskReminder = hasScheduledSubTaskReminder(task);
      if (!task.completed && taskUsesDeviceNotifications(task) && (
        task.dueDate
        || (task.hasReminder && task.reminderAt)
        || hasSubTaskReminder
        || Boolean(getDailyReminderConfig(task))
        || Boolean(getReminderOffsetConfig(task))
      )) {
        return requestNotificationPermission().then((granted) => {
          if (granted) return scheduleTaskNotification(task);
          return null;
        });
      }
      return null;
    }).catch((error) => console.warn('Reminderul nu a putut fi actualizat:', error.message));
    return mutate('task', 'upsert', task, {
      type: ACTIONS.UPDATE_TASK,
      payload: task,
    });
  };

  useEffect(() => {
    if (
      !currentUserId
      || state.loading
      || completionReview
      || repeatCyclePrompt
    ) return undefined;

    const today = toLocalCalendarDate(new Date());
    let nextMidnightTimer = null;
    let promptOpened = false;
    for (const task of state.tasks) {
      if (task.completed) continue;
      const parentEndDate = toLocalCalendarDate(task.endsAt || task.dueDate);
      if (!parentEndDate || parentEndDate < today) continue;
      for (const subTask of task.subTasks || []) {
        if (typeof subTask === 'string') continue;
        if (subTask.kind === 'proposal') {
          const proposal = normalizeProposal(subTask.domainDetails);
          if (!proposal.periodEnd || proposal.periodEnd >= today) continue;
          const proposalNextDay = addCalendarDays(proposal.periodEnd, 1);
          if (!proposalNextDay) continue;
          const proposalNextStart = proposalNextDay < today ? today : proposalNextDay;
          if (!proposalNextStart || proposalNextStart > parentEndDate
            || proposal.repeatPromptedForEnd === proposal.periodEnd) continue;
          const proposalLockKey = `${task.id}:${subTask.id}:proposal:${proposal.periodEnd}`;
          if (repeatCycleLocksRef.current.has(proposalLockKey)) continue;
          repeatCycleLocksRef.current.add(proposalLockKey);
          setRepeatCyclePrompt({
            taskId: task.id,
            taskTitle: task.title,
            subTaskId: subTask.id,
            subTaskTitle: subTask.title,
            trackerId: 'proposal',
            kind: 'proposal',
            periodEnd: proposal.periodEnd,
            nextStart: proposalNextStart,
            parentEndDate,
            phase: 'choice',
            draft: {
              name: proposal.name,
              target: proposal.target,
              reminderTime: proposal.reminderTime,
            },
            error: '',
          });
          promptOpened = true;
        }
        if (promptOpened) break;
        if (!['vice', 'recycle'].includes(subTask.kind)) continue;
        const trackers = subTask.kind === 'vice'
          ? normalizeVices(subTask.domainDetails)
          : normalizeRecycleProgress(subTask.domainDetails);
        for (const tracker of trackers) {
          if (!tracker.periodEnd || tracker.periodEnd >= today) continue;
          const firstAvailableDate = addCalendarDays(tracker.periodEnd, 1);
          if (!firstAvailableDate) continue;
          const nextStart = firstAvailableDate < today ? today : firstAvailableDate;
          if (!nextStart || nextStart > parentEndDate
            || tracker.repeatPromptedForEnd === tracker.periodEnd) continue;
          const lockKey = `${task.id}:${subTask.id}:${tracker.id}:${tracker.periodEnd}`;
          if (repeatCycleLocksRef.current.has(lockKey)) continue;
          repeatCycleLocksRef.current.add(lockKey);
          setRepeatCyclePrompt({
            taskId: task.id,
            taskTitle: task.title,
            subTaskId: subTask.id,
            subTaskTitle: subTask.title,
            trackerId: tracker.id,
            kind: subTask.kind,
            periodEnd: tracker.periodEnd,
            nextStart,
            parentEndDate,
            phase: 'choice',
            draft: {
              name: tracker.name,
              startAmount: tracker.startAmount,
              targetAmount: tracker.targetAmount,
              unit: tracker.unit,
                reminderTime: tracker.reminderTime,
            },
            error: '',
          });
          promptOpened = true;
          break;
        }
        if (promptOpened) break;
      }
      if (promptOpened) break;
    }

    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    nextMidnightTimer = setTimeout(
      () => setRepeatCycleCheck((value) => value + 1),
      Math.max(1000, nextMidnight.getTime() - now.getTime()),
    );
    return () => {
      if (nextMidnightTimer) clearTimeout(nextMidnightTimer);
    };
  }, [
    currentUserId,
    state.loading,
    state.tasks,
    completionReview,
    repeatCyclePrompt,
    repeatCycleCheck,
  ]);

  const finishRepeatCyclePrompt = async (repeat, draft = null) => {
    if (!repeatCyclePrompt) return;
    const prompt = repeatCyclePrompt;
    const task = state.tasks.find((item) => item.id === prompt.taskId);
    const subTask = task?.subTasks?.find((item) =>
      typeof item !== 'string' && item.id === prompt.subTaskId,
    );
    if (!task || !subTask) {
      setRepeatCyclePrompt(null);
      return;
    }

    if (prompt.kind === 'proposal') {
      const proposal = normalizeProposal(subTask.domainDetails);
      if (proposal.periodEnd !== prompt.periodEnd) {
        setRepeatCyclePrompt(null);
        return;
      }
      let updatedDetails;
      if (repeat) {
        const parentEndDate = toLocalCalendarDate(task.endsAt || task.dueDate);
        const today = toLocalCalendarDate(new Date());
        const firstAvailableDate = addCalendarDays(proposal.periodEnd, 1);
        if (!firstAvailableDate) {
          setRepeatCyclePrompt((current) => ({
            ...current,
            error: 'Data de sfârșit a ciclului nu este validă.',
          }));
          return;
        }
        const nextStart = firstAvailableDate < today ? today : firstAvailableDate;
        if (!nextStart || nextStart > parentEndDate || parentEndDate < today) {
          setRepeatCyclePrompt((current) => ({
            ...current,
            error: 'Taskul nu mai are zile disponibile pentru un ciclu nou.',
          }));
          return;
        }
        const nextProposal = {
          name: draft?.name ?? proposal.name,
          target: String(draft?.target ?? proposal.target),
          reminderTime: draft?.reminderTime ?? proposal.reminderTime,
          periodStart: nextStart,
          periodEnd: parentEndDate,
        };
        if (!isValidProposal(nextProposal)) {
          setRepeatCyclePrompt((current) => ({
            ...current,
            phase: 'edit',
            error: 'Verifică numele, ținta și ora reminderului înainte de a porni noul ciclu.',
          }));
          return;
        }
        updatedDetails = {
          ...subTask.domainDetails,
          proposalName: nextProposal.name,
          proposalTarget: nextProposal.target,
          proposalProgress: 0,
          proposalPeriodStart: nextStart,
          proposalPeriodEnd: parentEndDate,
          proposalReminderTime: nextProposal.reminderTime,
          proposalHistory: [
            ...(proposal.history || []),
            {
              id: generateId(),
              name: proposal.name,
              target: proposal.target,
              progress: proposal.progress,
              periodStart: proposal.periodStart,
              periodEnd: proposal.periodEnd,
              reminderTime: proposal.reminderTime,
            },
          ],
          proposalRepeatPromptedForEnd: '',
        };
      } else {
        updatedDetails = {
          ...subTask.domainDetails,
          proposalRepeatPromptedForEnd: proposal.periodEnd,
        };
      }
      const subTasks = task.subTasks.map((item) => {
        if (typeof item === 'string' || item.id !== subTask.id) return item;
        return { ...item, domainDetails: updatedDetails };
      });
      try {
        await updateTask({ ...task, subTasks });
        setRepeatCyclePrompt(null);
      } catch (error) {
        setRepeatCyclePrompt((current) => ({
          ...current,
          error: error.message || 'Modificarea ciclului nu a putut fi salvată.',
        }));
      }
      return;
    }

    const field = prompt.kind === 'vice' ? 'vices' : 'recycleProgress';
    const trackers = prompt.kind === 'vice'
      ? normalizeVices(subTask.domainDetails)
      : normalizeRecycleProgress(subTask.domainDetails);
    const tracker = trackers.find((item) => item.id === prompt.trackerId);
    if (!tracker || tracker.periodEnd !== prompt.periodEnd) {
      setRepeatCyclePrompt(null);
      return;
    }

    let updatedTrackers;
    if (repeat) {
      const parentEndDate = toLocalCalendarDate(task.endsAt || task.dueDate);
      const today = toLocalCalendarDate(new Date());
      const firstAvailableDate = addCalendarDays(tracker.periodEnd, 1);
      if (!firstAvailableDate) {
        setRepeatCyclePrompt((current) => ({
          ...current,
          error: 'Data de sfârșit a ciclului nu este validă.',
        }));
        return;
      }
      const nextStart = firstAvailableDate < today ? today : firstAvailableDate;
      if (!nextStart || nextStart > parentEndDate || parentEndDate < today) {
        setRepeatCyclePrompt((current) => ({
          ...current,
          error: 'Taskul nu mai are zile disponibile pentru un ciclu nou.',
        }));
        return;
      }
      const nextTracker = {
        ...tracker,
        ...(draft || {}),
        periodStart: nextStart,
        periodEnd: parentEndDate,
        entries: [],
        history: [
          ...(tracker.history || []),
          {
            id: generateId(),
            name: tracker.name,
            startAmount: tracker.startAmount,
            targetAmount: tracker.targetAmount,
            unit: tracker.unit,
            periodStart: tracker.periodStart,
            periodEnd: tracker.periodEnd,
            reminderTime: tracker.reminderTime,
            entries: tracker.entries || [],
          },
        ],
        repeatPromptedForEnd: '',
      };
      if (!isValidVice(nextTracker)) {
        setRepeatCyclePrompt((current) => ({
          ...current,
          phase: 'edit',
          error: 'Verifică numele, cantitățile și unitatea înainte de a porni noul ciclu.',
        }));
        return;
      }
      updatedTrackers = trackers.map((item) =>
        item.id === tracker.id ? nextTracker : item
      );
    } else {
      updatedTrackers = trackers.map((item) =>
        item.id === tracker.id
          ? { ...item, repeatPromptedForEnd: tracker.periodEnd }
          : item
      );
    }

    const subTasks = task.subTasks.map((item) => {
      if (typeof item === 'string' || item.id !== subTask.id) return item;
      return {
        ...item,
        domainDetails: { ...item.domainDetails, [field]: updatedTrackers },
      };
    });
    try {
      await updateTask({ ...task, subTasks });
      setRepeatCyclePrompt(null);
    } catch (error) {
      setRepeatCyclePrompt((current) => ({
        ...current,
        error: error.message || 'Modificarea ciclului nu a putut fi salvată.',
      }));
    }
  };

  // La editarea unui task dintr-o serie ciclică, modificările se aplică seriei
  // curente și aparițiilor viitoare, nu și celor deja trecute. Aparițiile
  // viitoare se recalculează din versiunea editată (păstrând aceleași id-uri
  // deterministe), astfel încât conținutul nou ajunge în toată continuarea seriei.
  const updateTaskWithSeries = async (task) => {
    await updateTask(task);
    const seriesId = task.recurrenceSeriesId;
    const frequency = task.taskRecurrence || 'none';
    if (!seriesId || frequency === 'none' || task.recurrenceStopped) return;
    const series = state.tasks.filter((item) =>
      (item.recurrenceSeriesId || item.id) === seriesId,
    );
    const maxIndex = series.reduce(
      (max, item) => Math.max(max, Number(item.recurrenceIndex) || 0),
      Number(task.recurrenceIndex) || 0,
    );
    let current = task;
    let guard = 0;
    while ((Number(current.recurrenceIndex) || 0) < maxIndex && guard < 500) {
      const next = createNextTaskOccurrence(current);
      if (!next) break;
      const stale = series.find((item) => item.id === next.id);
      await updateTask({
        ...next,
        createdAt: stale?.createdAt || next.createdAt,
        completed: stale?.completed || false,
        completedAt: stale?.completedAt || null,
      });
      current = next;
      guard += 1;
    }
  };

  const deleteTask = async (id) => {
    assertWritable();
    await cancelTaskNotifications(id);
    return mutate('task', 'delete', { id }, {
      type: ACTIONS.DELETE_TASK,
      payload: id,
    });
  };

  const addActivityEntry = (entry) => mutate('activityEntry', 'upsert', entry, {
    type: ACTIONS.ADD_ACTIVITY_ENTRY,
    payload: entry,
  });

  const updateActivityEntry = (entry) => mutate('activityEntry', 'upsert', entry, {
    type: ACTIONS.UPDATE_ACTIVITY_ENTRY,
    payload: entry,
  });

  const deleteActivityEntry = (id) => mutate('activityEntry', 'delete', { id }, {
    type: ACTIONS.DELETE_ACTIVITY_ENTRY,
    payload: id,
  });

  const finalizeTask = async (task, subTasks = task.subTasks || []) => {
    const completedTask = {
      ...task,
      subTasks,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    await updateTask(completedTask);
    const seriesId = completedTask.recurrenceSeriesId || completedTask.id;
    const series = state.tasks.filter((item) =>
      (item.recurrenceSeriesId || item.id) === seriesId,
    );
    const stopped = series.some((item) => item.recurrenceStopped);
    const hasFutureOccurrence = series.some((item) =>
      Number(item.recurrenceIndex || 0) > Number(completedTask.recurrenceIndex || 0),
    );
    if (!stopped && !hasFutureOccurrence) {
      const nextOccurrence = createNextTaskOccurrence(completedTask);
      if (nextOccurrence) await addTask(nextOccurrence);
    }
  };

  const openCompletionReview = (task, pendingSubTasks, finalizeAfterReview) => {
    setCompletionReview({
      taskId: task.id,
      pendingSubTasks,
      currentIndex: 0,
      actualMetricValues: {},
      actualShoppingList: '',
      note: '',
      error: '',
      saving: false,
      finalizeAfterReview,
    });
  };

  const toggleTask = async (id) => {
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    const completing = !task.completed;
    if (completing) {
      const incompleteSubTasks = (task.subTasks || []).filter(
        (item) => typeof item !== 'string' && !item.completed,
      );
      if (incompleteSubTasks.length) {
        openCompletionReview(task, incompleteSubTasks, true);
        return;
      }
      await finalizeTask(task);
      return;
    }
    await updateTask({
      ...task,
      completed: false,
      completedAt: null,
    });
  };

  const submitCompletionReview = async (didComplete) => {
    if (!completionReview || completionReview.saving) return;
    const currentSubTask = completionReview.pendingSubTasks[completionReview.currentIndex];
    const reviewTask = state.tasks.find((task) => task.id === completionReview.taskId);
    const categoryName = state.categories.find(
      (category) => category.id === reviewTask?.categoryId,
    )?.name;
    const category = normalizeCompletionCategory(categoryName);
    const healthExercises = category === 'sanatate'
      ? currentSubTask?.domainDetails?.healthExercises || []
      : [];
    const metricFields = getCompletionMetricFields(
      categoryName,
      currentSubTask,
    );
    const plannedMetricValues = getPlannedCompletionMetrics(categoryName, currentSubTask);
    const providedMetricKeys = [];
    const actualMetricValues = didComplete ? { ...plannedMetricValues } : {};
    for (const field of metricFields) {
      const rawValue = String(completionReview.actualMetricValues[field.key] ?? '').trim();
      if (!rawValue) continue;
      const value = Number(rawValue.replace(',', '.'));
      const countMetric = ['reps', 'reps_per_round', 'rounds'].includes(field.key)
        || /:reps$|:reps_per_round$|:rounds$/.test(field.key);
      if (!Number.isFinite(value)
        || value < 0
        || (countMetric && !Number.isInteger(value))
        || (field.key === 'rating' && value > 5)) {
        setCompletionReview((current) => ({
          ...current,
          error: field.key === 'rating'
            ? 'Evaluarea trebuie să fie între 0 și 5.'
            : countMetric
            ? `Introdu un număr întreg pentru „${field.label}”.`
            : `Introdu o valoare numerică validă pentru „${field.label}”.`,
        }));
        return;
      }
      actualMetricValues[field.key] = value;
      providedMetricKeys.push(field.key);
    }
    if (didComplete && category === 'sanatate') {
      if (healthExercises.length) {
        const totals = getHealthExerciseCompletionPlan(healthExercises, actualMetricValues, true);
        if (totals.repetitions > 0) actualMetricValues.reps = totals.repetitions;
        if (totals.durationSeconds > 0) {
          actualMetricValues.duration_minutes = totals.durationSeconds / 60;
        }
      } else {
        const repsPerRound = actualMetricValues.reps_per_round;
        const rounds = actualMetricValues.rounds;
        const secondsPerRound = actualMetricValues.seconds_per_round;
        const pauseSeconds = actualMetricValues.pause_seconds || 0;
        if (repsPerRound !== undefined && rounds !== undefined) {
          actualMetricValues.reps = repsPerRound * rounds;
        }
        if (rounds !== undefined && secondsPerRound !== undefined) {
          actualMetricValues.duration_minutes = (
            rounds * secondsPerRound + Math.max(0, rounds - 1) * pauseSeconds
          ) / 60;
        }
      }
    }
    let actualShoppingItems;
    try {
      actualShoppingItems = parseShoppingCompletionList(completionReview.actualShoppingList || '');
    } catch (error) {
      setCompletionReview((current) => ({ ...current, error: error.message }));
      return;
    }
    const hasShoppingInput = !!String(completionReview.actualShoppingList || '').trim();
    if (category === 'cumparaturi') {
      if (didComplete && !hasShoppingInput) {
        actualShoppingItems = getVisibleSubTaskDomainDetails(
          categoryName,
          currentSubTask?.domainDetails,
        ).shoppingItems || [];
      }
      if (hasShoppingInput) {
        const totalCost = actualShoppingItems.reduce(
          (total, item) => total + (Number(item.estimatedPrice) || 0),
          0,
        );
        const itemsCount = actualShoppingItems.reduce((total, item) => {
          const amount = Number(String(item.quantity || '').match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
          return total + (Number.isFinite(amount) ? amount : 0);
        }, 0);
        if (!providedMetricKeys.includes('total_cost')) actualMetricValues.total_cost = totalCost;
        if (!providedMetricKeys.includes('items_count')) actualMetricValues.items_count = itemsCount;
      }
    }
    const hasActualMeasurements = providedMetricKeys.length > 0 || hasShoppingInput;
    const response = {
      completed: didComplete,
      actualMetricValues,
      actualShoppingItems,
      plannedMetricValues,
      completedAsPlanned: didComplete && !hasActualMeasurements,
      note: completionReview.note.trim(),
      reviewedAt: new Date().toISOString(),
    };
    const responses = {
      ...(completionReview.responses || {}),
      [currentSubTask.id]: response,
    };
    const nextIndex = completionReview.currentIndex + 1;
    if (nextIndex < completionReview.pendingSubTasks.length) {
      setCompletionReview((current) => ({
        ...current,
        responses,
        currentIndex: nextIndex,
        actualMetricValues: {},
        actualShoppingList: '',
        note: '',
        error: '',
      }));
      return;
    }

    const task = state.tasks.find((item) => item.id === completionReview.taskId);
    if (!task) {
      setCompletionReview(null);
      throw new Error('Task-ul nu a fost găsit.');
    }
    const taskCategoryName = state.categories.find(
      (category) => category.id === task.categoryId,
    )?.name;
    const allResponses = responses;
    let subTasks = (task.subTasks || []).map((item) => {
      if (typeof item === 'string') return item;
      const review = allResponses[item.id];
      if (!review) return item;
      const courseDomainDetails = buildCourseCompletionDomainDetails(item, review);
      return {
        ...item,
        ...(courseDomainDetails
          ? { domainDetails: { ...item.domainDetails, ...courseDomainDetails } }
          : {}),
        completed: review.completed,
        completedAt: review.completed ? review.reviewedAt : null,
        completionReview: {
          ...review,
          plannedMetricValues: getPlannedCompletionMetrics(
            taskCategoryName,
            item,
          ),
        },
      };
    });
    if (!completionReview.finalizeAfterReview) {
      for (const [subTaskId, review] of Object.entries(allResponses)) {
        if (!review.completed) continue;
        const completedSubTask = subTasks.find((item) =>
          typeof item !== 'string' && item.id === subTaskId,
        );
        if (!completedSubTask || !completedSubTask.recurrence
          || completedSubTask.recurrence === 'none') continue;
        const seriesId = completedSubTask.recurrenceSeriesId || completedSubTask.id;
        const hasNextOccurrence = subTasks.some((item) =>
          typeof item !== 'string'
            && (item.recurrenceSeriesId || item.id) === seriesId
            && Number(item.recurrenceIndex || 0) > Number(completedSubTask.recurrenceIndex || 0),
        );
        if (!hasNextOccurrence) {
          const nextSubTask = createNextSubTaskOccurrence(completedSubTask);
          if (nextSubTask) subTasks = [...subTasks, nextSubTask];
        }
      }
    }

    setCompletionReview((current) => ({ ...current, saving: true, error: '' }));
    try {
      if (completionReview.finalizeAfterReview) await finalizeTask(task, subTasks);
      else await updateTask({ ...task, subTasks });
      setCompletionReview(null);
    } catch (error) {
      setCompletionReview((current) => ({
        ...current,
        saving: false,
        error: error.message || 'Finalizarea taskului nu a putut fi salvată.',
      }));
    }
  };

  const toggleSubTask = async (taskId, subTaskId) => {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) throw new Error('Task-ul nu a fost găsit.');
    const currentSubTask = (task.subTasks || []).find((item) =>
      typeof item !== 'string' && item.id === subTaskId,
    );
    if (!currentSubTask) throw new Error('Subtask-ul nu a fost găsit.');
    if (!currentSubTask.completed) {
      if (currentSubTask.kind === 'proposal') {
        const target = Number(currentSubTask.domainDetails?.proposalTarget) || 0;
        const progress = Number(currentSubTask.domainDetails?.proposalProgress) || 0;
        if (target > 0 && progress < target) {
          throw new Error(`Propunerea nu poate fi finalizată până atingi ținta (${progress}/${target}). Folosește butonul „+1”.`);
        }
      }
      openCompletionReview(task, [currentSubTask], false);
      return;
    }
    const subTasks = (task.subTasks || []).map((item) =>
      item.id === subTaskId
        ? {
          ...item,
          completed: !item.completed,
          completedAt: !item.completed ? new Date().toISOString() : null,
          completionReview: null,
        }
        : item
    );
    await updateTask({ ...task, subTasks });
  };

  const incrementProposalProgress = async (taskId, subTaskId) => {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) throw new Error('Task-ul nu a fost găsit.');
    const targetSubTask = (task.subTasks || []).find((item) =>
      typeof item !== 'string' && item.id === subTaskId,
    );
    if (!targetSubTask) throw new Error('Subtask-ul nu a fost găsit.');
    if (targetSubTask.completed) return;
    const target = Number(targetSubTask.domainDetails?.proposalTarget) || 0;
    const progress = Number(targetSubTask.domainDetails?.proposalProgress) || 0;
    if (target > 0 && progress >= target) return;
    const subTasks = (task.subTasks || []).map((item) =>
      typeof item !== 'string' && item.id === subTaskId
        ? {
          ...item,
          domainDetails: {
            ...item.domainDetails,
            proposalProgress: target > 0 ? Math.min(target, progress + 1) : progress + 1,
          },
        }
        : item
    );
    await updateTask({ ...task, subTasks });
  };

  // Înregistrează cantitatea de azi pentru un viciu (se suprascrie aceeași zi).
  const recordViceEntry = async (taskId, subTaskId, viceId, amount) => {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) throw new Error('Task-ul nu a fost găsit.');
    const targetSubTask = (task.subTasks || []).find((item) =>
      typeof item !== 'string' && item.id === subTaskId,
    );
    if (!targetSubTask) throw new Error('Subtask-ul nu a fost găsit.');
    const numericAmount = Number(String(amount).replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      throw new Error('Introdu o cantitate validă (număr pozitiv).');
    }
    const today = new Date().toISOString().slice(0, 10);
    const vices = normalizeVices(targetSubTask.domainDetails);
    const subTasks = (task.subTasks || []).map((item) => {
      if (typeof item === 'string' || item.id !== subTaskId) return item;
      const updatedVices = vices.map((vice) => {
        if (vice.id !== viceId) return vice;
        const entries = (vice.entries || []).filter((entry) => entry.date !== today);
        entries.push({ id: generateId(), date: today, amount: String(numericAmount) });
        return { ...vice, entries };
      });
      return { ...item, domainDetails: { ...item.domainDetails, vices: updatedVices } };
    });
    await updateTask({ ...task, subTasks });
  };

  // Înregistrează cantitatea de azi reciclată (se suprascrie aceeași zi).
  const recordRecycleEntry = async (taskId, subTaskId, trackerId, amount) => {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) throw new Error('Task-ul nu a fost găsit.');
    const targetSubTask = (task.subTasks || []).find((item) =>
      typeof item !== 'string' && item.id === subTaskId,
    );
    if (!targetSubTask) throw new Error('Subtask-ul nu a fost găsit.');
    const numericAmount = Number(String(amount).replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      throw new Error('Introdu o cantitate validă (număr pozitiv).');
    }
    const today = new Date().toISOString().slice(0, 10);
    const trackers = normalizeRecycleProgress(targetSubTask.domainDetails);
    const subTasks = (task.subTasks || []).map((item) => {
      if (typeof item === 'string' || item.id !== subTaskId) return item;
      const updatedTrackers = trackers.map((tracker) => {
        if (tracker.id !== trackerId) return tracker;
        const entries = (tracker.entries || []).filter((entry) => entry.date !== today);
        entries.push({ id: generateId(), date: today, amount: String(numericAmount) });
        return { ...tracker, entries };
      });
      return { ...item, domainDetails: { ...item.domainDetails, recycleProgress: updatedTrackers } };
    });
    await updateTask({ ...task, subTasks });
  };

  const addCategory = (category) => mutate('category', 'upsert', category, {
    type: ACTIONS.ADD_CATEGORY,
    payload: category,
  });

  const updateCategory = (category) => mutate('category', 'upsert', category, {
    type: ACTIONS.UPDATE_CATEGORY,
    payload: category,
  });

  const deleteCategory = async (id) => {
    // Dezasociază task-urile din categoria ștearsă (persistat local + cloud)
    const catTasks = state.tasks.filter((t) => t.categoryId === id);
    for (const t of catTasks) {
      await mutate('task', 'upsert', { ...t, categoryId: null }, {
        type: ACTIONS.UPDATE_TASK,
        payload: { ...t, categoryId: null },
      });
    }
    return mutate('category', 'delete', { id }, {
      type: ACTIONS.DELETE_CATEGORY,
      payload: id,
    });
  };

  // Importă task-uri și categorii dintr-un fișier JSON exportat anterior,
  // pentru transferul datelor între dispozitive. Se face merge: se adaugă doar
  // înregistrările care nu există deja (după id), astfel încât re-importul
  // aceluiași fișier să nu creeze duplicate.
  const importTasks = async (payload) => {
    assertWritable();
    const incomingTasks = Array.isArray(payload?.tasks) ? payload.tasks : [];
    const incomingCategories = Array.isArray(payload?.categories) ? payload.categories : [];
    const existingCategoryIds = new Set(state.categories.map((item) => String(item.id)));
    const existingTaskIds = new Set(state.tasks.map((item) => String(item.id)));

    let categoriesAdded = 0;
    for (const category of incomingCategories) {
      if (!category || category.id == null) continue;
      if (existingCategoryIds.has(String(category.id))) continue;
      await mutate('category', 'upsert', category, {
        type: ACTIONS.ADD_CATEGORY,
        payload: category,
      });
      existingCategoryIds.add(String(category.id));
      categoriesAdded += 1;
    }

    let tasksAdded = 0;
    let tasksSkipped = 0;
    for (const task of incomingTasks) {
      if (!task || task.id == null) continue;
      if (existingTaskIds.has(String(task.id))) {
        tasksSkipped += 1;
        continue;
      }
      await mutate('task', 'upsert', task, {
        type: ACTIONS.ADD_TASK,
        payload: task,
      });
      existingTaskIds.add(String(task.id));
      tasksAdded += 1;
    }

    return { categoriesAdded, tasksAdded, tasksSkipped };
  };

  const canAccessDepartment = (departmentId) => (
    (!state.user?.isDemo
      && state.platformSuperAdmins.some((admin) => admin.userId === state.user?.id))
    || state.departmentMemberships.some(
      (membership) => membership.departmentId === departmentId
        && membership.userId === state.user?.id
        && membership.status !== 'suspended'
    )
  );

  const appendWorkspaceAudit = (entries, departmentId, action, entityType, entityId, details) => [
    {
      id: generateId(),
      organizationId: state.departments.find((department) => department.id === departmentId)
        ?.organizationId,
      departmentId,
      actorId: state.user?.id,
      actorName: state.user?.name || 'Utilizator',
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    },
    ...entries,
  ];

  const persistWorkspaceChange = async (entity, operation, record, updateCache) => {
    if (!state.user) throw new Error('Autentifică-te pentru a accesa spațiul de lucru.');
    if (state.user.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    assertWritable();
    const user = state.user;
    if (state.supportSession) {
      const currentData = {
        tasks: state.tasks,
        categories: state.categories,
        activityEntries: state.activityEntries,
        organizations: state.organizations,
        organizationMemberships: state.organizationMemberships,
        departments: state.departments,
        departmentMemberships: state.departmentMemberships,
        organizationMembers: state.organizationMembers,
        departmentTasks: state.departmentTasks,
        taskChangeRequests: state.taskChangeRequests,
        organizationAuditLogs: state.organizationAuditLogs,
        platformSuperAdmins: state.platformSuperAdmins,
        workspaceAccessRequests: state.workspaceAccessRequests,
      };
      await saveSupportChange(user.id, entity, operation, record);
      if (currentUserIdRef.current !== user.id) return;
      dispatch({ type: ACTIONS.SET_DATA, payload: updateCache(currentData) });
      await refreshData(user.id);
      return;
    }
    const cached = await getCachedData(user.id);
    if (!user.isDemo) await queueChange(user.id, entity, operation, record);
    const updated = updateCache(cached);
    if (user.isDemo) {
      await commitDemoData(user.id, updated);
    } else {
      await saveCachedData(user.id, updated);
    }
    if (currentUserIdRef.current !== user.id) return;
    dispatch({ type: ACTIONS.SET_DATA, payload: updated });
    if (user.isDemo) return;
    await updatePendingCount(user.id);
    await refreshData(user.id);
  };

  const addDepartmentTask = async (task) => {
    if (state.user?.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    const isPlatformSuperAdmin = isDemoWorkspaceAdmin(state.user)
      || state.platformSuperAdmins.some((admin) => admin.userId === state.user?.id);
    if (!canAccessDepartment(task.departmentId)) {
      throw new Error('Nu ai acces la departamentul selectat.');
    }
    if (task.managerReviewStatus === 'pending' && !isPlatformSuperAdmin) {
      throw new Error('Doar super-adminul poate trimite taskuri noi spre aprobarea managerului.');
    }
    if (task.title.trim().length < 2) {
      throw new Error('Titlul task-ului trebuie să aibă cel puțin 2 caractere.');
    }
    const now = new Date().toISOString();
    const record = {
      ...task,
      id: task.id || generateId(),
      organizationId: task.organizationId || state.departments
        .find((department) => department.id === task.departmentId)?.organizationId,
      createdBy: state.user.id,
      title: task.title.trim(),
      description: (task.description || '').trim(),
      priority: task.priority || 'medium',
      assignedTo: task.assignedTo || null,
      managerReviewStatus: task.managerReviewStatus || 'approved',
      managerReviewedBy: task.managerReviewedBy || null,
      managerReviewedAt: task.managerReviewedAt || null,
      dueDate: task.dueDate || null,
      categoryId: task.categoryId || null,
      status: task.status || (task.completed ? 'completed' : 'pending'),
      completed: Boolean(task.completed),
      completedAt: task.completedAt || null,
      memberConfirmations: task.memberConfirmations || {},
      createdAt: now,
      updatedAt: now,
    };
    if (!record.organizationId) throw new Error('Departamentul nu aparține unei organizații active.');
    await persistWorkspaceChange('departmentTask', 'upsert', record, (cached) => ({
      ...cached,
      departmentTasks: [...cached.departmentTasks.filter((item) => item.id !== record.id), record],
      organizationAuditLogs: state.user?.isDemo
        ? appendWorkspaceAudit(
          cached.organizationAuditLogs,
          record.departmentId,
          'department_task.created',
          'department_task',
          record.id,
          { title: record.title }
        )
        : cached.organizationAuditLogs,
    }));
    const hasSubTaskReminder = hasScheduledSubTaskReminder(record);
    if (record.managerReviewStatus !== 'pending'
      && !record.completed
      && taskUsesDeviceNotifications(record) && (
      record.dueDate
      || (record.hasReminder && record.reminderAt)
      || hasSubTaskReminder
      || Boolean(getDailyReminderConfig(record))
      || Boolean(getReminderOffsetConfig(record))
    )) {
      requestNotificationPermission().then((granted) => {
        if (granted) return scheduleTaskNotification(record);
        return null;
      }).catch((error) =>
        console.warn('Reminderul task-ului de echipă nu a putut fi programat:', error.message)
      );
    }
    return record;
  };

  const updateDepartmentTask = async (task) => {
    if (!state.user || (state.user.isDemo && !isDemoWorkspaceEditor(state.user))) {
      throw new Error('Autentifică-te cu un cont înregistrat pentru a edita taskul.');
    }
    const existing = state.departmentTasks.find((item) => item.id === task.id);
    if (!existing) throw new Error('Taskul de echipă nu mai există.');
    const isPlatformSuperAdmin = isDemoWorkspaceAdmin(state.user)
      || state.platformSuperAdmins.some((admin) => admin.userId === state.user?.id);
    if (existing.createdBy !== state.user.id && !isPlatformSuperAdmin) {
      throw new Error('Poți edita direct doar taskurile create de tine.');
    }
    if (!canAccessDepartment(existing.departmentId)) {
      throw new Error('Nu ai acces la departamentul acestui task.');
    }
    if (task.title.trim().length < 2) {
      throw new Error('Titlul task-ului trebuie să aibă cel puțin 2 caractere.');
    }
    assertWritable();
    const record = {
      ...existing,
      ...task,
      id: existing.id,
      organizationId: existing.organizationId,
      departmentId: existing.departmentId,
      createdBy: existing.createdBy,
      managerReviewStatus: existing.managerReviewStatus || 'approved',
      managerReviewedBy: existing.managerReviewedBy || null,
      managerReviewedAt: existing.managerReviewedAt || null,
      title: task.title.trim(),
      description: (task.description || '').trim(),
      assignedTo: task.assignedTo || null,
      updatedAt: new Date().toISOString(),
    };
    await persistWorkspaceChange('departmentTask', 'upsert', record, (cached) => ({
      ...cached,
      departmentTasks: cached.departmentTasks.map((item) => (
        item.id === record.id ? record : item
      )),
    }));
    return record;
  };

  departmentTaskMutationRef.current = addDepartmentTask;

  useEffect(() => {
    if (!currentUserId) return undefined;
    let active = true;
    let timerId = null;
    const records = [
      ...state.tasks.map((task) => ({ ...task, recurrenceEntity: 'task' })),
      ...state.departmentTasks
        .filter((task) => (
          (!task.createdBy || task.createdBy === currentUserId)
          && task.managerReviewStatus !== 'pending'
        ))
        .map((task) => ({ ...task, recurrenceEntity: 'departmentTask' })),
    ];
    const groups = new Map();
    for (const task of records) {
      const seriesId = task.recurrenceSeriesId || task.id;
      if (!groups.has(`${task.recurrenceEntity}:${seriesId}`)) {
        groups.set(`${task.recurrenceEntity}:${seriesId}`, []);
      }
      groups.get(`${task.recurrenceEntity}:${seriesId}`).push(task);
    }

    const generateDueOccurrences = async () => {
      const now = new Date();
      let nextWakeAt = null;
      for (const [groupKey, series] of groups) {
        if (!active || series.some((task) => task.recurrenceStopped)) continue;
        const recurring = series.filter((task) => task.taskRecurrence && task.taskRecurrence !== 'none');
        if (!recurring.length) continue;
        const latest = recurring.reduce((current, task) =>
          Number(task.recurrenceIndex || 0) > Number(current.recurrenceIndex || 0)
            ? task
            : current,
        recurring[0]);
        const scheduledAt = new Date(latest.startsAt || latest.dueDate);
        if (Number.isNaN(scheduledAt.getTime())) continue;
        // Seriile abandonate nu se mai „recuperează” automat: altfel, după o
        // perioadă lungă de inactivitate (sau la date demo vechi), aplicația ar
        // genera sute de apariții retroactive dintr-o dată.
        const daysBehind = (now.getTime() - scheduledAt.getTime()) / 86400000;
        if (daysBehind > 14) continue;
        const nextOccurrence = createNextTaskOccurrence(latest);
        const nextReminderAt = nextOccurrence?.reminderAt
          ? new Date(nextOccurrence.reminderAt)
          : null;
        const reminderWakeAt = nextReminderAt && !Number.isNaN(nextReminderAt.getTime())
          ? new Date(nextReminderAt.getTime() - 60_000)
          : scheduledAt;
        const generationAt = reminderWakeAt < scheduledAt ? reminderWakeAt : scheduledAt;
        if (generationAt > now) {
          if (!nextWakeAt || generationAt < nextWakeAt) nextWakeAt = generationAt;
          continue;
        }

        const lockKey = `${groupKey}:${latest.recurrenceIndex || 0}`;
        if (recurrenceGenerationRef.current.has(lockKey)) continue;
        recurrenceGenerationRef.current.add(lockKey);
        try {
          let current = latest;
          let generated = 0;
          while (active && generated < 500) {
            const currentSchedule = new Date(current.startsAt || current.dueDate);
            if (Number.isNaN(currentSchedule.getTime())) break;
            const recurrenceEntity = current.recurrenceEntity;
            const currentTask = { ...current };
            delete currentTask.recurrenceEntity;
            const next = createNextTaskOccurrence(currentTask);
            if (!next) break;
            const nextReminderAt = next.reminderAt ? new Date(next.reminderAt) : null;
            const reminderGenerationAt = nextReminderAt && !Number.isNaN(nextReminderAt.getTime())
              ? new Date(nextReminderAt.getTime() - 60_000)
              : currentSchedule;
            const generationAt = reminderGenerationAt < currentSchedule
              ? reminderGenerationAt
              : currentSchedule;
            if (generationAt > new Date()) break;
            if (recurrenceEntity === 'departmentTask') {
              await departmentTaskMutationRef.current({
                ...next,
                organizationId: current.organizationId,
                departmentId: current.departmentId,
                assignedTo: current.assignedTo,
                visibility: current.visibility,
                assignedMemberIds: current.assignedMemberIds || [],
                targetDepartmentIds: current.targetDepartmentIds || [],
                memberConfirmations: {},
                status: 'pending',
                completed: false,
                completedAt: null,
              });
            } else {
              await taskCreateRef.current(next);
            }
            current = { ...next, recurrenceEntity };
            generated += 1;
          }
        } catch (error) {
          console.warn('Următoarea apariție recurentă nu a putut fi creată:', error.message);
        } finally {
          recurrenceGenerationRef.current.delete(lockKey);
        }
      }

      if (active && nextWakeAt) {
        const delay = Math.min(
          Math.max(1000, nextWakeAt.getTime() - Date.now()),
          2147483647,
        );
        timerId = setTimeout(() => {
          generateDueOccurrences().catch((error) =>
            console.warn('Programarea recurenței nu a putut fi actualizată:', error.message)
          );
        }, delay);
      }
    };

    generateDueOccurrences().catch((error) =>
      console.warn('Programarea recurenței nu a putut fi actualizată:', error.message)
    );
    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
    };
  }, [state.tasks, state.departmentTasks, currentUserId, recurrenceCheck]);

  const setDepartmentTaskStatus = async (taskId, status) => {
    if (!state.user) throw new Error('Autentifică-te pentru a actualiza task-ul.');
    if (state.user.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    assertWritable();
    const task = state.departmentTasks.find((item) => item.id === taskId);
    if (!task) throw new Error('Task-ul de echipă nu mai există.');
    if (task.managerReviewStatus === 'pending') {
      throw new Error('Managerul trebuie să accepte sau să respingă taskul înainte de actualizarea statusului.');
    }
    if (!canAccessDepartment(task.departmentId)) {
      throw new Error('Nu ai acces la departamentul acestui task.');
    }
    if (!['pending', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      throw new Error('Statusul selectat nu este valid.');
    }
    if (isDemoWorkspaceEditor(state.user)) {
      const updatedTask = {
        ...task,
        status,
        completed: status === 'completed',
        completedAt: status === 'completed' ? new Date().toISOString() : null,
        updatedAt: new Date().toISOString(),
      };
      await persistWorkspaceChange('departmentTask', 'upsert', updatedTask, (cached) => ({
        ...cached,
        departmentTasks: cached.departmentTasks.map((item) =>
          item.id === taskId ? updatedTask : item
        ),
        organizationAuditLogs: appendWorkspaceAudit(
          cached.organizationAuditLogs,
          task.departmentId,
          'department_task.status_changed',
          'department_task',
          taskId,
          { status }
        ),
      }));
    } else {
      const { error } = await requireSupabase().rpc('set_department_task_status', {
        target_task_id: taskId,
        next_status: status,
      });
      if (error) throw error;
      await refreshData(state.user.id);
    }
    if (status === 'completed') {
      const seriesId = task.recurrenceSeriesId || task.id;
      const series = state.departmentTasks.filter((item) =>
        (item.recurrenceSeriesId || item.id) === seriesId,
      );
      const stopped = series.some((item) => item.recurrenceStopped);
      const hasFutureOccurrence = series.some((item) =>
        Number(item.recurrenceIndex || 0) > Number(task.recurrenceIndex || 0),
      );
      const nextOccurrence = !stopped && !hasFutureOccurrence
        ? createNextTaskOccurrence(task)
        : null;
      if (nextOccurrence) {
        await addDepartmentTask({
          ...nextOccurrence,
          departmentId: task.departmentId,
          organizationId: task.organizationId,
          assignedTo: task.assignedTo,
          status: 'pending',
        });
      }
    }
  };

  const reviewDepartmentTaskSubmission = async (taskId, accepted, note = '') => {
    if (!state.user || (state.user.isDemo && !isDemoWorkspaceEditor(state.user))) {
      throw new Error('Autentifică-te cu un cont de echipă pentru a răspunde.');
    }
    assertWritable();
    const task = state.departmentTasks.find((item) => item.id === taskId);
    if (!task || task.managerReviewStatus !== 'pending') {
      throw new Error('Taskul nu mai așteaptă aprobarea managerului.');
    }
    if (!canAccessDepartment(task.departmentId)) {
      throw new Error('Nu ai acces la departamentul acestui task.');
    }
    if (isDemoWorkspaceEditor(state.user)) {
      const reviewedAt = new Date().toISOString();
      const updatedTask = {
        ...task,
        managerReviewStatus: accepted ? 'approved' : 'rejected',
        managerReviewedBy: state.user.id,
        managerReviewedAt: reviewedAt,
        managerReviewNote: note.trim(),
        updatedAt: reviewedAt,
      };
      await persistWorkspaceChange('departmentTask', 'upsert', updatedTask, (cached) => ({
        ...cached,
        departmentTasks: cached.departmentTasks.map((item) =>
          item.id === taskId ? updatedTask : item
        ),
        organizationAuditLogs: appendWorkspaceAudit(
          cached.organizationAuditLogs,
          task.departmentId,
          accepted ? 'department_task.approved' : 'department_task.rejected',
          'department_task',
          taskId,
          { title: task.title, note: note.trim() }
        ),
      }));
      return;
    }
    const { error } = await requireSupabase().rpc('review_department_task_submission', {
      target_task_id: taskId,
      accept_submission: accepted,
      response_note: note.trim(),
    });
    if (error) throw error;
    await refreshData(state.user.id);
  };

  const confirmDepartmentTaskMember = async (taskId) => {
    if (!state.user) throw new Error('Autentifică-te pentru a confirma activitatea.');
    assertWritable();
    const { data, error } = await requireSupabase().rpc('confirm_department_task_member', {
      target_task_id: taskId,
    });
    if (error) throw error;
    await refreshData(state.user.id);
    return data;
  };

  const submitWorkspaceAccessRequest = async (requestNote = '') => {
    if (!state.user || state.user.isDemo) {
      throw new Error('Autentifică-te cu un cont înregistrat pentru a cere acces la Echipa.');
    }
    assertWritable();
    if (state.departmentMemberships.some((membership) =>
      membership.userId === state.user.id && membership.status === 'active'
    )) {
      throw new Error('Ai deja acces activ la un departament.');
    }
    const { data, error } = await requireSupabase().rpc('submit_workspace_access_request', {
      request_note: requestNote.trim(),
    });
    if (error) throw error;
    await refreshData(state.user.id);
    return data;
  };

  const reviewWorkspaceAccessRequest = async ({
    requestId,
    accepted,
    departmentId = null,
    role = 'member',
  }) => {
    if (!state.user || !state.platformSuperAdmins.some((admin) => admin.userId === state.user.id)) {
      throw new Error('Doar super-administratorul poate procesa cererile de acces.');
    }
    assertWritable();
    const { data, error } = await requireSupabase().rpc('review_workspace_access_request', {
      request_id: requestId,
      accept_request: accepted,
      target_department_id: accepted ? departmentId : null,
      target_role: accepted ? role : null,
    });
    if (error) throw error;
    await refreshData(state.user.id);
    return data;
  };

  const listWorkspaceConversations = async () => {
    if (!state.user || state.user.isDemo) return [];
    const { data, error } = await requireSupabase()
      .from('workspace_conversations')
      .select(`
        id, organization_id, department_id, kind, title, created_by, created_at,
        workspace_conversation_members(user_id, role)
      `)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  };

  const listWorkspaceMessages = async (conversationId) => {
    if (!state.user || state.user.isDemo) return [];
    const { data, error } = await requireSupabase()
      .from('workspace_messages')
      .select('id, conversation_id, sender_id, body, attachments, edited_at, deleted_at, created_at')
      .eq('conversation_id', conversationId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  };

  const sendWorkspaceMessage = async ({ conversationId, body, attachments = [] }) => {
    if (!state.user || state.user.isDemo) throw new Error('Mesajele sunt disponibile doar pentru conturi autentificate.');
    const trimmedBody = String(body || '').trim();
    if (!trimmedBody && !attachments.length) throw new Error('Mesajul nu poate fi gol.');
    const { data, error } = await requireSupabase()
      .from('workspace_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: state.user.id,
        body: trimmedBody,
        attachments,
      })
      .select('*')
      .single();
    if (error) throw error;
    return data;
  };

  const editWorkspaceMessage = async (messageId, body) => {
    if (!state.user || state.user.isDemo) throw new Error('Mesajele nu pot fi editate în modul demo.');
    const trimmedBody = String(body || '').trim();
    if (!trimmedBody) throw new Error('Mesajul nu poate fi gol.');
    const { data, error } = await requireSupabase()
      .from('workspace_messages')
      .update({ body: trimmedBody, edited_at: new Date().toISOString() })
      .eq('id', messageId)
      .eq('sender_id', state.user.id)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  };

  const deleteWorkspaceMessage = async (messageId) => {
    if (!state.user || state.user.isDemo) throw new Error('Mesajele nu pot fi șterse în modul demo.');
    const { error } = await requireSupabase()
      .from('workspace_messages')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', messageId)
      .eq('sender_id', state.user.id);
    if (error) throw error;
  };

  const createWorkspaceConversation = async ({ title, departmentId = null, kind = 'department', memberIds = [] }) => {
    if (!state.user || state.user.isDemo) throw new Error('Conversațiile sunt disponibile doar pentru conturi autentificate.');
    if (title.trim().length < 1) throw new Error('Numele conversației este obligatoriu.');
    const department = state.departments.find((item) => item.id === departmentId);
    const organizationId = department?.organizationId
      || state.organizations[0]?.id;
    if (!organizationId) throw new Error('Alege o organizație și un departament.');
    const client = requireSupabase();
    const { data: conversation, error } = await client
      .from('workspace_conversations')
      .insert({
        organization_id: organizationId,
        department_id: departmentId,
        kind,
        title: title.trim(),
        created_by: state.user.id,
      })
      .select('*')
      .single();
    if (error) throw error;
    const ids = [...new Set([state.user.id, ...memberIds])];
    const { error: memberError } = await client
      .from('workspace_conversation_members')
      .insert(ids.map((userId) => ({
        conversation_id: conversation.id,
        user_id: userId,
        role: userId === state.user.id ? 'owner' : 'member',
      })));
    if (memberError) throw memberError;
    return conversation;
  };

  const scheduleWorkspaceMeeting = async ({ conversationId, departmentId = null, title, scheduledAt = null }) => {
    if (!state.user || state.user.isDemo) throw new Error('Ședințele sunt disponibile doar pentru conturi autentificate.');
    const { data, error } = await requireSupabase()
      .from('workspace_meetings')
      .insert({
        conversation_id: conversationId,
        department_id: departmentId,
        created_by: state.user.id,
        title: title.trim(),
        scheduled_at: scheduledAt,
      })
      .select('*')
      .single();
    if (error) throw error;
    return data;
  };

  const createOrganization = async (name) => {
    if (!state.user) throw new Error('Autentifică-te pentru a crea o organizație.');
    assertWritable();
    if (state.user.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      throw new Error('Numele organizației trebuie să aibă între 2 și 120 de caractere.');
    }

    if (state.user.isDemo) {
      const cached = await getCachedData(state.user.id);
      const organizationId = generateId();
      const departmentNames = ['Secretariat', 'Resurse umane', 'Studenți', 'Finanțare'];
      const newDepartments = departmentNames.map((departmentName) => ({
        id: generateId(),
        organizationId,
        name: departmentName,
        createdAt: new Date().toISOString(),
      }));
      const createdAt = new Date().toISOString();
      const updated = {
        ...cached,
        organizations: [...cached.organizations, {
          id: organizationId,
          name: trimmedName,
          createdBy: state.user.id,
          createdAt,
        }],
        organizationMemberships: [...cached.organizationMemberships, {
          organizationId,
          userId: state.user.id,
          role: 'owner',
          status: 'active',
          createdAt,
        }],
        departments: [...cached.departments, ...newDepartments],
        departmentMemberships: [
          ...cached.departmentMemberships,
          ...newDepartments.map((department) => ({
            organizationId,
            departmentId: department.id,
            userId: state.user.id,
            role: 'manager',
            status: 'active',
            createdAt,
          })),
        ],
        organizationMembers: cached.organizationMembers.map((member) =>
          member.userId === state.user.id
            ? {
              ...member,
              role: 'owner',
              departmentIds: [...member.departmentIds, ...newDepartments.map((item) => item.id)],
            }
            : member
        ),
      };
      await commitDemoData(state.user.id, updated);
      if (currentUserIdRef.current === state.user.id) {
        dispatch({ type: ACTIONS.SET_DATA, payload: updated });
      }
      return updated.organizations.find((item) => item.id === organizationId);
    }

    const client = requireSupabase();
    const { data, error } = await client
      .from('organizations')
      .insert({ name: trimmedName, created_by: state.user.id })
      .select('id, name, created_by, created_at')
      .single();
    if (error) throw error;
    await refreshData(state.user.id);
    return data;
  };

  const addDepartmentMember = async ({ departmentId, email, role = 'member' }) => {
    if (!state.user) throw new Error('Autentifică-te pentru a adăuga membri.');
    if (state.user.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    assertWritable();
    const department = state.departments.find((item) => item.id === departmentId);
    if (!department) throw new Error('Departamentul selectat nu există.');
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Introdu o adresă de email validă.');
    }
    if (!['member', 'employee', 'student', 'manager'].includes(role)) {
      throw new Error('Rolul de departament selectat nu este valid.');
    }

    const organizationMembership = state.organizationMemberships.find(
      (membership) => membership.organizationId === department.organizationId
        && membership.userId === state.user.id
    );
    const isOrganizationAdmin = (
      organizationMembership?.status !== 'suspended'
      && ['owner', 'admin'].includes(organizationMembership?.role)
    )
      || state.platformSuperAdmins.some((admin) => admin.userId === state.user.id);
    const isDepartmentManager = state.departmentMemberships.some(
      (membership) => membership.departmentId === departmentId
        && membership.userId === state.user.id
        && membership.role === 'manager'
        && membership.status !== 'suspended'
    );
    if (!isOrganizationAdmin && !isDepartmentManager) {
      throw new Error('Nu ai permisiunea de a administra membrii acestui departament.');
    }
    if (role === 'manager' && !isOrganizationAdmin) {
      throw new Error('Doar administratorul organizației poate atribui rolul de manager.');
    }

    if (!state.user.isDemo) {
      const { error } = await requireSupabase().rpc('add_user_to_department', {
        target_organization_id: department.organizationId,
        target_department_id: departmentId,
        target_email: normalizedEmail,
        target_role: role,
      });
      if (error) throw error;
      await refreshData(state.user.id);
      return;
    }

    if (!normalizedEmail.endsWith('.invalid')) {
      throw new Error('În modul demo folosește adrese fictive care se termină în .invalid.');
    }
    const cached = await getCachedData(state.user.id);
    const existing = cached.organizationMembers.find(
      (member) => member.email?.toLowerCase() === normalizedEmail
    );
    const member = existing || {
      userId: generateId(),
      displayName: normalizedEmail.split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
      email: normalizedEmail,
      phone: '',
      role: 'member',
      departmentIds: [],
    };
    const departmentIds = [...new Set([...member.departmentIds, departmentId])];
    const createdAt = new Date().toISOString();
    const updated = {
      ...cached,
      organizationMemberships: cached.organizationMemberships.some(
        (membership) => membership.organizationId === department.organizationId
          && membership.userId === member.userId
      ) ? cached.organizationMemberships : [
        ...cached.organizationMemberships,
        {
          organizationId: department.organizationId,
          userId: member.userId,
          role: 'member',
          status: 'active',
          addedBy: state.user.id,
          createdAt,
        },
      ],
      departmentMemberships: [
        ...cached.departmentMemberships.filter(
          (membership) => !(membership.departmentId === departmentId
            && membership.userId === member.userId)
        ),
        {
          organizationId: department.organizationId,
          departmentId,
          userId: member.userId,
          role,
          status: 'active',
          addedBy: state.user.id,
          createdAt,
        },
      ],
      organizationMembers: [
        ...cached.organizationMembers.filter((item) => item.userId !== member.userId),
        { ...member, role, departmentIds },
      ],
      organizationAuditLogs: appendWorkspaceAudit(
        cached.organizationAuditLogs,
        departmentId,
        'department_member.added',
        'department_membership',
        member.userId,
        { role }
      ),
    };
    await commitDemoData(state.user.id, updated);
    if (currentUserIdRef.current === state.user.id) {
      dispatch({ type: ACTIONS.SET_DATA, payload: updated });
    }
  };

  const removeDepartmentMember = async (departmentId, userId) => {
    if (!state.user || userId === state.user.id) {
      throw new Error('Nu îți poți elimina propriul acces din acest ecran.');
    }
    if (state.user.isDemo && !isDemoWorkspaceEditor(state.user)) {
      throw new Error('Contul demo simplu are acces doar pentru vizualizare.');
    }
    assertWritable();
    const department = state.departments.find((item) => item.id === departmentId);
    if (!department) throw new Error('Departamentul selectat nu există.');
    const organizationMembership = state.organizationMemberships.find(
      (membership) => membership.organizationId === department.organizationId
        && membership.userId === state.user.id
    );
    const isOrganizationAdmin = (
      organizationMembership?.status !== 'suspended'
      && ['owner', 'admin'].includes(organizationMembership?.role)
    )
      || state.platformSuperAdmins.some((admin) => admin.userId === state.user.id);
    const isDepartmentManager = state.departmentMemberships.some(
      (membership) => membership.departmentId === departmentId
        && membership.userId === state.user.id
        && membership.role === 'manager'
        && membership.status !== 'suspended'
    );
    if (!isOrganizationAdmin && !isDepartmentManager) {
      throw new Error('Nu ai permisiunea de a administra membrii acestui departament.');
    }

    if (!state.user.isDemo) {
      const { error } = await requireSupabase().rpc('remove_user_from_department', {
        target_organization_id: department.organizationId,
        target_department_id: departmentId,
        target_user_id: userId,
      });
      if (error) throw error;
      await refreshData(state.user.id);
      return;
    }

    const cached = await getCachedData(state.user.id);
    const remainingMemberships = cached.departmentMemberships.filter(
      (membership) => !(membership.departmentId === departmentId && membership.userId === userId)
    );
    const hasOtherDepartment = remainingMemberships.some(
      (membership) => membership.organizationId === department.organizationId
        && membership.userId === userId
        && membership.status !== 'suspended'
    );
    const updated = {
      ...cached,
      organizationMemberships: hasOtherDepartment
        ? cached.organizationMemberships
        : cached.organizationMemberships.filter(
          (membership) => !(membership.organizationId === department.organizationId
            && membership.userId === userId
            && membership.role === 'member')
        ),
      departmentMemberships: remainingMemberships,
      organizationMembers: cached.organizationMembers.flatMap((member) => {
        if (member.userId !== userId) return [member];
        const departmentIds = member.departmentIds.filter((id) => id !== departmentId);
        return departmentIds.length ? [{ ...member, departmentIds }] : [];
      }),
      organizationAuditLogs: appendWorkspaceAudit(
        cached.organizationAuditLogs,
        departmentId,
        'department_member.removed',
        'department_membership',
        userId,
        {}
      ),
    };
    await commitDemoData(state.user.id, updated);
    if (currentUserIdRef.current === state.user.id) {
      dispatch({ type: ACTIONS.SET_DATA, payload: updated });
    }
  };

  const submitDepartmentTaskChange = async ({
    taskId,
    targetUserId,
    proposedChanges,
  }) => {
    if (!state.user) throw new Error('Autentifică-te pentru a propune o modificare.');
    const task = state.departmentTasks.find((item) => item.id === taskId);
    if (!task || !canAccessDepartment(task.departmentId)) {
      throw new Error('Task-ul nu este disponibil în departamentul tău.');
    }
    if (!targetUserId || targetUserId === state.user.id) {
      throw new Error('Alege un alt membru al departamentului pentru aprobare.');
    }
    if (!state.departmentMemberships.some(
      (membership) => membership.departmentId === task.departmentId
        && membership.userId === targetUserId
        && membership.status !== 'suspended'
    )) {
      throw new Error('Persoana aleasă nu este membră a departamentului.');
    }
    const changes = Object.fromEntries(
      Object.entries(proposedChanges).filter(([, value]) => value !== undefined)
    );
    if (!Object.keys(changes).length) throw new Error('Nu ai introdus nicio modificare.');
    const request = {
      id: generateId(),
      organizationId: task.organizationId,
      departmentId: task.departmentId,
      taskId: task.id,
      requesterId: state.user.id,
      targetUserId,
      proposedChanges: changes,
      status: 'pending',
      reviewNote: '',
      createdAt: new Date().toISOString(),
    };
    await persistWorkspaceChange('taskChangeRequest', 'upsert', request, (cached) => ({
      ...cached,
      taskChangeRequests: [request, ...cached.taskChangeRequests],
      organizationAuditLogs: state.user.isDemo
        ? appendWorkspaceAudit(
          cached.organizationAuditLogs,
          task.departmentId,
          'department_task_change.submitted',
          'department_task_change_request',
          request.id,
          { taskTitle: task.title }
        )
        : cached.organizationAuditLogs,
    }));
    return request;
  };

  const respondToDepartmentTaskChange = async (requestId, accepted, note = '') => {
    if (!state.user) throw new Error('Autentifică-te pentru a răspunde la solicitare.');
    const request = state.taskChangeRequests.find((item) => item.id === requestId);
    if (!request || request.targetUserId !== state.user.id) {
      throw new Error('Doar utilizatorul căruia i-a fost trimisă solicitarea poate răspunde.');
    }
    if (request.status !== 'pending') {
      throw new Error('Această solicitare a primit deja un răspuns.');
    }
    const task = state.departmentTasks.find((item) => item.id === request.taskId);
    const status = accepted ? 'accepted' : 'declined';
    const responseRecord = {
      requestId,
      accepted,
      note: note.trim(),
      userId: state.user.id,
      taskId: request.taskId,
      proposedChanges: request.proposedChanges,
      respondedAt: new Date().toISOString(),
    };
    await persistWorkspaceChange(
      'taskChangeDecision',
      'respond',
      responseRecord,
      (cached) => ({
        ...cached,
        departmentTasks: accepted
          ? cached.departmentTasks.map((item) => item.id === request.taskId
            ? { ...item, ...request.proposedChanges, updatedAt: responseRecord.respondedAt }
            : item)
          : cached.departmentTasks,
        taskChangeRequests: cached.taskChangeRequests.map((item) => item.id === requestId
          ? {
            ...item,
            status,
            reviewNote: responseRecord.note,
            respondedBy: state.user.id,
            respondedAt: responseRecord.respondedAt,
          }
          : item),
        organizationAuditLogs: appendWorkspaceAudit(
          cached.organizationAuditLogs,
          request.departmentId,
          `department_task_change.${status}`,
          'department_task_change_request',
          request.id,
          { taskId: request.taskId, taskTitle: task?.title || '' }
        ),
      })
    );
  };

  const login = async ({ email, password }) => {
    const demoAccount = authenticateDemoAccount(email, password);
    if (demoAccount) {
      const user = {
        id: demoAccount.id,
        name: demoAccount.name,
        email: demoAccount.email || demoAccount.username,
        createdAt: new Date().toISOString(),
        isDemo: true,
        demoRole: demoAccount.role,
      };
      await startDemoSession(user.name, user.id);
      const data = await getCachedData(user.id);
      seedDemoData(data, user.id);
      await saveCachedData(user.id, data);
      currentUserIdRef.current = user.id;
      dispatch({ type: ACTIONS.SET_USER, payload: user });
      dispatch({ type: ACTIONS.SET_DATA, payload: data });
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: { syncStatus: 'local', syncError: '', pendingChanges: 0 },
      });
      pullDemoSnapshot(user.id, data).catch(() => {});
      return;
    }

    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase nu a returnat un utilizator autentificat.');
    const user = mapUser(data.user);
    currentUserIdRef.current = user.id;
    dispatch({ type: ACTIONS.SET_USER, payload: user });
    dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(user.id) });
    await refreshData(user.id);
  };

  const continueAsDemo = async () => {
    const account = getDemoAccountById(DEMO_USER_ID);
    const user = {
      id: DEMO_USER_ID,
      name: account?.name || 'Utilizator demo',
      email: account?.email || 'Date demo sincronizate între dispozitive',
      createdAt: new Date().toISOString(),
      isDemo: true,
      demoRole: account?.role || 'demo',
    };
    await startDemoSession(user.name, user.id);
    const data = await getCachedData(user.id);
    seedDemoData(data, user.id);
    await saveCachedData(user.id, data);
    currentUserIdRef.current = user.id;
    dispatch({ type: ACTIONS.SET_USER, payload: user });
    dispatch({ type: ACTIONS.SET_DATA, payload: data });
    dispatch({
      type: ACTIONS.SET_SYNC,
      payload: { syncStatus: 'local', syncError: '', pendingChanges: 0 },
    });
    pullDemoSnapshot(user.id, data).catch(() => {});
  };

  const register = async ({ name, email, password }) => {
    const client = requireSupabase();
    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    if (error) throw error;
    if (!data.session || !data.user) return { confirmationRequired: true };

    const user = mapUser(data.user);
    currentUserIdRef.current = user.id;
    dispatch({ type: ACTIONS.SET_USER, payload: user });
    dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(user.id) });
    await refreshData(user.id);
    return { confirmationRequired: false };
  };

  const searchUsersForSupport = async (searchTerm) => {
    if (!state.user || state.user.isDemo || state.supportSession) {
      throw new Error('Căutarea pentru suport este disponibilă doar administratorilor autentificați.');
    }
    if (!state.platformSuperAdmins.some((admin) => admin.userId === state.user.id)) {
      throw new Error('Nu ai rolul de super-administrator pentru a iniția suport.');
    }
    const { data, error } = await requireSupabase().rpc('search_users_for_support', {
      search_term: searchTerm.trim(),
    });
    if (error) throw error;
    return data || [];
  };

  const startUserSupport = async (targetUser, reason) => {
    if (!state.user || state.user.isDemo || state.supportSession) {
      throw new Error('O sesiune de suport nu poate fi pornită în acest context.');
    }
    if (!state.platformSuperAdmins.some((admin) => admin.userId === state.user.id)) {
      throw new Error('Numai super-administratorul poate porni o sesiune de suport.');
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10 || trimmedReason.length > 500) {
      throw new Error('Descrie problema în cel puțin 10 și cel mult 500 de caractere.');
    }

    const client = requireSupabase();
    const { data: sessionId, error: startError } = await client.rpc('begin_user_support', {
      target_user_id: targetUser.user_id,
      support_reason: trimmedReason,
    });
    if (startError) throw startError;

    const { data: sessions, error: sessionError } = await client.rpc('get_active_user_support');
    const session = (sessions || []).find((item) => item.session_id === sessionId);
    if (sessionError || !session) {
      const { error: endError } = await client.rpc('end_user_support', {
        support_session_id: sessionId,
      });
      if (endError) {
        throw new Error(
          `${sessionError?.message || 'Sesiunea de suport nu a putut fi confirmată.'} ` +
          `Închiderea automată a eșuat: ${endError.message}`
        );
      }
      if (sessionError) throw sessionError;
      throw new Error('Sesiunea de suport nu a fost găsită după creare.');
    }

    const adminUser = state.user;
    const supportSession = {
      id: session.session_id,
      adminId: adminUser.id,
      targetUserId: session.target_user_id,
      targetName: session.display_name,
      reason: session.reason,
      expiresAt: session.expires_at,
    };
    const impersonatedUser = {
      id: session.target_user_id,
      name: session.display_name || 'Utilizator',
      email: session.email || '',
      isSupport: true,
    };
    supportAdminRef.current = adminUser;
    supportSessionRef.current = supportSession;
    currentUserIdRef.current = impersonatedUser.id;
    dispatch({ type: ACTIONS.SET_SUPPORT_SESSION, payload: supportSession });
    dispatch({ type: ACTIONS.SET_USER, payload: impersonatedUser });
    dispatch({ type: ACTIONS.SET_SYNC, payload: { syncStatus: 'syncing', syncError: '' } });

    try {
      const data = await syncUserData(impersonatedUser.id, { supportSession: true });
      if (currentUserIdRef.current !== impersonatedUser.id) return;
      dispatch({ type: ACTIONS.SET_DATA, payload: data });
      dispatch({
        type: ACTIONS.SET_SYNC,
        payload: { syncStatus: 'synced', syncError: '', pendingChanges: 0 },
      });
      return supportSession;
    } catch (error) {
      const { error: endError } = await client.rpc('end_user_support', {
        support_session_id: session.session_id,
      });
      if (endError) {
        throw new Error(
          `${getSyncErrorMessage(error)} Sesiunea a rămas activă deoarece închiderea a eșuat: ${endError.message}`
        );
      }
      supportSessionRef.current = null;
      supportAdminRef.current = null;
      currentUserIdRef.current = adminUser.id;
      dispatch({ type: ACTIONS.SET_SUPPORT_SESSION, payload: null });
      dispatch({ type: ACTIONS.SET_USER, payload: adminUser });
      dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(adminUser.id) });
      await refreshData(adminUser.id);
      throw error;
    }
  };

  const endUserSupport = async () => {
    const supportSession = supportSessionRef.current;
    const adminUser = supportAdminRef.current;
    if (!supportSession || !adminUser) {
      throw new Error('Nu există o sesiune de suport activă pentru acest administrator.');
    }
    const { error } = await requireSupabase().rpc('end_user_support', {
      support_session_id: supportSession.id,
    });
    if (error) throw error;

    supportSessionRef.current = null;
    supportAdminRef.current = null;
    currentUserIdRef.current = adminUser.id;
    dispatch({ type: ACTIONS.SET_SUPPORT_SESSION, payload: null });
    dispatch({ type: ACTIONS.SET_USER, payload: adminUser });
    dispatch({ type: ACTIONS.SET_DATA, payload: await getCachedData(adminUser.id) });
    await refreshData(adminUser.id);
  };

  const getSupportAuditLogs = async (sessionId) => {
    if (!state.user || state.user.isDemo || state.supportSession) {
      throw new Error('Jurnalul sesiunilor poate fi consultat doar din contul administratorului.');
    }
    if (!state.platformSuperAdmins.some((admin) => admin.userId === state.user.id)) {
      throw new Error('Nu ai permisiunea de a consulta jurnalul de suport.');
    }
    const { data, error } = await requireSupabase()
      .from('user_support_audit_logs')
      .select('id, support_session_id, target_user_id, table_name, operation, record_id, before_data, after_data, created_at')
      .eq('support_session_id', sessionId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  };

  const sendAdminPasswordReset = async (email) => {
    if (!state.user || state.user.isDemo) {
      throw new Error('Resetarea parolei necesită un cont administrator.');
    }
    if (!state.platformSuperAdmins.some((admin) => admin.userId === state.user.id)) {
      throw new Error('Doar super-administratorul poate trimite resetarea parolei.');
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Adresa de email pentru resetare nu este validă.');
    }
    const { error } = await requireSupabase().auth.resetPasswordForEmail(normalizedEmail);
    if (error) throw error;
  };

  const uploadTaskAttachment = async (attachment) => {
    if (!state.user || state.user.isDemo) return attachment;
    if (!supabase) throw new Error('Sincronizarea fișierelor necesită un proiect Supabase configurat.');
    const extension = (attachment.name || 'fisier')
      .split('.')
      .pop()
      ?.replace(/[^a-z0-Z0-9]/g, '') || 'bin';
    const path = `${state.user.id}/${generateId()}.${extension}`;
    let uploadBody;
    if (attachment.uri.startsWith('blob:') || attachment.uri.startsWith('http')) {
      uploadBody = await fetch(attachment.uri).then((response) => response.blob());
    } else {
      uploadBody = await fetch(attachment.uri).then((response) => response.blob());
    }
    const { data, error } = await supabase.storage
      .from('task-attachments')
      .upload(path, uploadBody, {
        contentType: attachment.mimeType || 'application/octet-stream',
        upsert: false,
      });
    if (error) throw error;
    const { data: signed } = await supabase.storage
      .from('task-attachments')
      .createSignedUrl(data.path, 60 * 60 * 24 * 7);
    return {
      ...attachment,
      uri: signed?.signedUrl || attachment.uri,
      remotePath: data.path,
      uploadedAt: new Date().toISOString(),
    };
  };

  const updateProfileName = async (name) => {
    assertWritable();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      throw new Error('Numele trebuie să aibă cel puțin 2 caractere.');
    }
    if (!state.user) throw new Error('Autentifică-te pentru a modifica profilul.');

    if (state.user.isDemo) {
      await startDemoSession(trimmedName, state.user.id);
      dispatch({ type: ACTIONS.SET_USER, payload: { ...state.user, name: trimmedName } });
      return;
    }

    const client = requireSupabase();
    if (state.supportSession) {
      const { error } = await client
        .from('user_profiles')
        .update({ display_name: trimmedName })
        .eq('user_id', state.user.id);
      if (error) throw error;
      const updatedUser = { ...state.user, name: trimmedName };
      dispatch({ type: ACTIONS.SET_USER, payload: updatedUser });
      dispatch({
        type: ACTIONS.SET_DATA,
        payload: {
          ...state,
          organizationMembers: state.organizationMembers.map((member) =>
            member.userId === state.user.id
              ? { ...member, displayName: trimmedName }
              : member
          ),
        },
      });
      return;
    }
    const { data, error } = await client.auth.updateUser({
      data: { full_name: trimmedName },
    });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase nu a returnat profilul actualizat.');
    const { error: profileError } = await client.from('user_profiles').upsert({
      user_id: data.user.id,
      display_name: trimmedName,
    }, { onConflict: 'user_id' });
    if (profileError) throw profileError;
    dispatch({ type: ACTIONS.SET_USER, payload: mapUser(data.user) });
    dispatch({
      type: ACTIONS.SET_DATA,
      payload: {
        ...state,
        organizationMembers: state.organizationMembers.map((member) =>
          member.userId === data.user.id ? { ...member, displayName: trimmedName } : member
        ),
      },
    });
  };

  const updateProfileDetails = async ({
    name,
    phone = '',
    address = '',
    avatarUrl = '',
  }) => {
    assertWritable();
    const trimmedName = String(name || '').trim();
    if (trimmedName.length < 2) {
      throw new Error('Numele trebuie să aibă cel puțin 2 caractere.');
    }
    if (phone && phone.length > 32) {
      throw new Error('Numărul de telefon este prea lung.');
    }
    if (address.length > 500) {
      throw new Error('Adresa este prea lungă.');
    }

    if (state.user.isDemo) {
      await startDemoSession(trimmedName, state.user.id);
      dispatch({
        type: ACTIONS.SET_USER,
        payload: { ...state.user, name: trimmedName, phone, address, avatarUrl },
      });
      return;
    }

    const client = requireSupabase();
    const targetUserId = state.supportSession ? state.user.id : state.user.id;
    const { error } = await client.from('user_profiles').upsert({
      user_id: targetUserId,
      display_name: trimmedName,
      phone: phone || null,
      address: address || null,
      avatar_url: avatarUrl || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) throw error;

    const updatedUser = { ...state.user, name: trimmedName, phone, address, avatarUrl };
    dispatch({ type: ACTIONS.SET_USER, payload: updatedUser });
    await refreshData(state.supportSession ? state.user.id : state.user.id);
  };

  const logout = async () => {
    if (state.user?.isDemo) {
      await endDemoSession();
      currentUserIdRef.current = undefined;
      dispatch({ type: ACTIONS.LOGOUT });
      return;
    }
    if (supportSessionRef.current) await endUserSupport();
    const client = requireSupabase();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    currentUserIdRef.current = undefined;
    dispatch({ type: ACTIONS.LOGOUT });
  };

  const setFilter = (filter) => dispatch({ type: ACTIONS.SET_FILTER, payload: filter });

  const shareDemoTask = async (task, recipientIds) => {
    if (!state.user?.isDemo) throw new Error('Taskurile demo pot fi trimise doar între conturi demonstrative.');
    const recipients = [...new Set(recipientIds)].filter((id) =>
      DEMO_TEST_ACCOUNTS.some((account) => account.id === id) && id !== state.user.id
    );
    if (!recipients.length) throw new Error('Alege cel puțin un utilizator.');

    const sharedTask = JSON.parse(JSON.stringify(task));
    const message = {
      id: generateId(),
      senderId: state.user.id,
      senderName: state.user.name,
      recipientIds: recipients,
      text: `Ți-am trimis taskul „${task.title}”.`,
      taskId: task.id,
      subTaskId: null,
      taskSnapshot: {
        title: task.title,
        completed: !!task.completed,
        subTaskTitle: '',
        subTaskCompleted: false,
        subTasks: (task.subTasks || []).map((item) => typeof item === 'string'
          ? { title: item, completed: false }
          : { title: item.title, completed: !!item.completed }),
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'sent',
    };

    for (const account of DEMO_TEST_ACCOUNTS) {
      if (account.id !== state.user.id && !recipients.includes(account.id)) continue;
      const cached = await getCachedData(account.id);
      const tasks = Array.isArray(cached.tasks) ? cached.tasks : [];
      const nextTasks = account.id === state.user.id
        ? tasks
        : [sharedTask, ...tasks.filter((item) => item.id !== sharedTask.id)];
      const demoMessages = [
        message,
        ...(Array.isArray(cached.demoMessages)
          ? cached.demoMessages.filter((item) => item.id !== message.id)
          : []),
      ];
      await commitDemoData(account.id, { ...cached, tasks: nextTasks, demoMessages });
    }

    dispatch({
      type: ACTIONS.SET_DATA,
      payload: {
        ...state,
        demoMessages: [message, ...(state.demoMessages || [])],
      },
    });
    broadcastDemoSync();
  };

  const broadcastDemoSync = () => {
    // Pe Android/Hermes `window` poate exista, dar fără `dispatchEvent`.
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event('TaskManagerDemoSync'));
    }
  };

  const sendDemoMessage = async ({ recipientIds = [], text = '', taskId = null, subTaskId = null }) => {
    if (!state.user?.isDemo) throw new Error('Mesajele demo sunt disponibile pentru conturile demonstrative.');
    const recipients = [...new Set(recipientIds)].filter((id) =>
      DEMO_TEST_ACCOUNTS.some((account) => account.id === id) && id !== state.user.id
    );
    if (!recipients.length) throw new Error('Alege cel puțin un utilizator demo.');
    if (!text.trim() && !taskId) throw new Error('Introdu un mesaj sau atașează un task.');

    const sourceTask = taskId
      ? state.tasks.find((task) => task.id === taskId)
      : null;
    const sharedTask = sourceTask
      ? JSON.parse(JSON.stringify(sourceTask))
      : null;
    const subTask = subTaskId
      ? sharedTask?.subTasks?.find((item) => typeof item !== 'string' && item.id === subTaskId)
      : null;
    const message = {
      id: generateId(),
      senderId: state.user.id,
      senderName: state.user.name,
      recipientIds: recipients,
      text: text.trim(),
      taskId,
      subTaskId,
      taskSnapshot: sharedTask
        ? {
          title: sharedTask.title,
          completed: !!sharedTask.completed,
          subTaskTitle: subTask?.title || '',
          subTaskCompleted: !!subTask?.completed,
          subTasks: (sharedTask.subTasks || []).map((item) => typeof item === 'string'
            ? { title: item, completed: false }
            : { title: item.title, completed: !!item.completed }),
        }
        : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'sent',
    };

    const updatedMessages = [message, ...(state.demoMessages || [])];
    for (const account of DEMO_TEST_ACCOUNTS) {
      if (account.id !== state.user.id && !recipients.includes(account.id)) continue;
      const cached = await getCachedData(account.id);
      let tasks = Array.isArray(cached.tasks) ? cached.tasks : [];
      if (sharedTask) {
        tasks = tasks.filter((task) => task.id !== sharedTask.id);
        tasks = [{ ...sharedTask, id: sharedTask.id }, ...tasks];
      }
      const accountMessages = [
        message,
        ...(Array.isArray(cached.demoMessages)
          ? cached.demoMessages.filter((item) => item.id !== message.id)
          : []),
      ];
      await commitDemoData(account.id, { ...cached, tasks, demoMessages: accountMessages });
    }

    dispatch({
      type: ACTIONS.SET_DATA,
      payload: { ...state, tasks: sourceTask ? state.tasks : state.tasks, demoMessages: updatedMessages },
    });
    broadcastDemoSync();
  };

  const updateDemoSharedTaskStatus = async ({ taskId, subTaskId = null, completed }) => {
    if (!state.user?.isDemo) throw new Error('Această operație este disponibilă în modul demo.');
    const updateTask = (task) => {
      if (!task || task.id !== taskId) return task;
      if (!subTaskId) return {
        ...task,
        completed: !!completed,
        completedAt: completed ? new Date().toISOString() : null,
      };
      const subTasks = (task.subTasks || []).map((item) => typeof item === 'string'
        ? item
        : item.id === subTaskId
        ? { ...item, completed: !!completed, completedAt: completed ? new Date().toISOString() : null }
        : item);
      const allCompleted = subTasks.every((item) => typeof item === 'string' ? false : !!item.completed);
      return {
        ...task,
        subTasks,
        completed: allCompleted,
        completedAt: allCompleted ? new Date().toISOString() : null,
      };
    };

    for (const account of DEMO_TEST_ACCOUNTS) {
      const cached = await getCachedData(account.id);
      const tasks = Array.isArray(cached.tasks)
        ? cached.tasks.map(updateTask)
        : [];
      const demoMessages = (Array.isArray(cached.demoMessages) ? cached.demoMessages : [])
        .map((message) => message.taskId !== taskId
          ? message
          : {
            ...message,
            updatedAt: new Date().toISOString(),
            status: 'progress_updated',
            taskSnapshot: message.taskSnapshot
              ? {
                ...message.taskSnapshot,
                completed: subTaskId
                  ? (tasks.find((task) => task.id === taskId)?.completed || false)
                  : !!completed,
                subTasks: subTaskId
                  ? (tasks.find((task) => task.id === taskId)?.subTasks || []).map((item) => typeof item === 'string'
                    ? { title: item, completed: false }
                    : { title: item.title, completed: !!item.completed })
                  : message.taskSnapshot.subTasks,
              }
              : message.taskSnapshot,
          });
      await commitDemoData(account.id, { ...cached, tasks, demoMessages });
    }

    const updatedTasks = state.tasks.map(updateTask);
    const updatedMessages = (state.demoMessages || []).map((message) => message.taskId !== taskId
      ? message
      : { ...message, status: 'progress_updated', updatedAt: new Date().toISOString() });
    dispatch({
      type: ACTIONS.SET_DATA,
      payload: { ...state, tasks: updatedTasks, demoMessages: updatedMessages },
    });
    broadcastDemoSync();
  };

  const deleteDemoMessage = async (messageId) => {
    if (!state.user?.isDemo) throw new Error('Mesajele demo nu sunt disponibile.');
    for (const account of DEMO_TEST_ACCOUNTS) {
      const cached = await getCachedData(account.id);
      const demoMessages = (Array.isArray(cached.demoMessages) ? cached.demoMessages : [])
        .filter((message) => message.id !== messageId);
      await commitDemoData(account.id, { ...cached, demoMessages });
    }
    const updatedMessages = (state.demoMessages || []).filter((message) => message.id !== messageId);
    dispatch({ type: ACTIONS.SET_DATA, payload: { ...state, demoMessages: updatedMessages } });
    broadcastDemoSync();
  };

  const editDemoMessage = async (messageId, text) => {
    if (!state.user?.isDemo) throw new Error('Mesajele demo nu sunt disponibile.');
    for (const account of DEMO_TEST_ACCOUNTS) {
      const cached = await getCachedData(account.id);
      const demoMessages = (Array.isArray(cached.demoMessages) ? cached.demoMessages : [])
        .map((message) => message.id === messageId
          ? { ...message, text: text.trim(), updatedAt: new Date().toISOString(), status: 'edited' }
          : message);
      await commitDemoData(account.id, { ...cached, demoMessages });
    }
    const updatedMessages = (state.demoMessages || []).map((message) => message.id === messageId
      ? { ...message, text: text.trim(), updatedAt: new Date().toISOString(), status: 'edited' }
      : message);
    dispatch({ type: ACTIONS.SET_DATA, payload: { ...state, demoMessages: updatedMessages } });
    broadcastDemoSync();
  };

  const getFilteredTasks = (categoryId = null) => {
    let tasks = state.tasks;
    if (categoryId) tasks = tasks.filter((task) => task.categoryId === categoryId);
    if (state.filter === 'active') return tasks.filter((task) => !task.completed);
    if (state.filter === 'completed') return tasks.filter((task) => task.completed);
    return tasks;
  };

  const getStats = () => {
    const total = state.tasks.length;
    const completed = state.tasks.filter((task) => task.completed).length;
    const active = total - completed;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const overdue = state.tasks.filter((task) => {
      if (!task.dueDate || task.completed) return false;
      const due = new Date(task.dueDate);
      due.setHours(0, 0, 0, 0);
      return due < now;
    }).length;
    return { total, completed, active, overdue };
  };

  const reviewTask = completionReview
    ? state.tasks.find((task) => task.id === completionReview.taskId)
    : null;
  const reviewSubTask = completionReview?.pendingSubTasks[completionReview.currentIndex];
  const reviewCategoryName = state.categories.find((category) => category.id === reviewTask?.categoryId)?.name
    ?.toLocaleLowerCase('ro-RO') || '';
  const reviewMetricFields = getCompletionMetricFields(reviewCategoryName, reviewSubTask);
  const reviewSubTaskDomainDetails = getVisibleSubTaskDomainDetails(
    reviewCategoryName,
    reviewSubTask?.domainDetails,
  );
  const reviewShoppingItems = reviewSubTaskDomainDetails.shoppingItems || [];
  const reviewPlannedMetrics = getPlannedCompletionMetrics(
    reviewCategoryName,
    reviewSubTask,
  );
  const reviewSubTaskDescription = reviewSubTask?.kind === 'medication'
    && normalizeCompletionCategory(reviewCategoryName) === 'sanatate'
    ? normalizeMedicationPlans(reviewSubTask.medication)
      .map((medication) => `${medication.name} · ${formatMedicationDose(medication)} · ${medication.times.join(', ')} · ${medication.startDate} – ${medication.endDate}`)
      .join(' | ') || 'Adaugă medicamentele și programul lor.'
    : [
      reviewSubTask?.details,
      reviewSubTaskDomainDetails.location && `Locație: ${reviewSubTaskDomainDetails.location}`,
      reviewSubTaskDomainDetails.hotelName && `Cazare: ${reviewSubTaskDomainDetails.hotelName}`,
      reviewSubTaskDomainDetails.bookTitle && `Carte: ${reviewSubTaskDomainDetails.bookTitle}`,
      reviewSubTaskDomainDetails.pagesRead != null
        && `Pagini planificate: ${reviewSubTaskDomainDetails.pagesRead}`,
      reviewSubTaskDomainDetails.activities,
      reviewSubTaskDomainDetails.mealName && `Mâncare: ${reviewSubTaskDomainDetails.mealName}`,
      reviewSubTaskDomainDetails.meetingWith && `Întâlnire: ${reviewSubTaskDomainDetails.meetingWith}`,
      reviewSubTaskDomainDetails.healthExercises?.length
        && `Exerciții planificate: ${reviewSubTaskDomainDetails.healthExercises.map((exercise) => {
          const plan = getHealthExercisePlan([exercise]);
          return `${exercise.name}: ${exercise.repsPerRound} repetări × ${exercise.rounds} serii (${plan.repetitions} în total), ${exercise.secondsPerRound} sec./serie, pauză ${exercise.pauseSeconds} sec. (${plan.durationSeconds} sec. planificate)`;
        }).join('; ')}`,
      reviewSubTaskDomainDetails.giftName && `Cadou: ${reviewSubTaskDomainDetails.giftName}`,
      reviewSubTaskDomainDetails.giftStore && `Magazin: ${reviewSubTaskDomainDetails.giftStore}`,
      reviewSubTaskDomainDetails.giftPrice != null
        && `Preț planificat: ${reviewSubTaskDomainDetails.giftPrice} lei`,
      reviewShoppingItems.length
        && `Produse planificate: ${reviewShoppingItems.map((product) => `${product.name}${product.quantity ? ` (${product.quantity})` : ''}${product.unitPrice != null ? ` — ${product.unitPrice} lei/unitate` : ''}`).join(', ')}`,
      reviewSubTaskDomainDetails.plannedTotalCost != null
        && `Buget planificat: ${Number(reviewSubTaskDomainDetails.plannedTotalCost).toFixed(2)} lei`,
    ].filter(Boolean).join(' · ') || 'Înregistrează rezultatul efectiv al acestei activități pentru progres.';
  const reviewHealthExercises = reviewSubTaskDomainDetails.healthExercises || [];
  const reviewHealthTotals = reviewHealthExercises.length
    ? getHealthExerciseCompletionPlan(
      reviewHealthExercises,
      completionReview?.actualMetricValues || {},
      true,
    )
    : null;
  const genericHealthValues = completionReview?.actualMetricValues || {};
  const genericHealthRounds = Number(genericHealthValues.rounds);
  const genericHealthRepsPerRound = Number(genericHealthValues.reps_per_round);
  const genericHealthSeconds = Number(genericHealthValues.seconds_per_round);
  const genericHealthPause = Number(genericHealthValues.pause_seconds || 0);
  const genericHealthDuration = Number.isFinite(genericHealthRounds)
    && genericHealthRounds > 0
    && Number.isFinite(genericHealthSeconds)
    && genericHealthSeconds > 0
    ? genericHealthRounds * genericHealthSeconds
      + Math.max(0, genericHealthRounds - 1) * genericHealthPause
    : null;

  return (
    <>
      <TaskContext.Provider
        value={{
          ...state,
          addTask,
          updateTask,
          updateTaskWithSeries,
          deleteTask,
          addActivityEntry,
          updateActivityEntry,
          deleteActivityEntry,
          addDepartmentTask,
          updateDepartmentTask,
          setDepartmentTaskStatus,
          reviewDepartmentTaskSubmission,
          confirmDepartmentTaskMember,
          submitWorkspaceAccessRequest,
          reviewWorkspaceAccessRequest,
          listWorkspaceConversations,
          listWorkspaceMessages,
          sendWorkspaceMessage,
          editWorkspaceMessage,
          deleteWorkspaceMessage,
          createWorkspaceConversation,
          scheduleWorkspaceMeeting,
          createOrganization,
          addDepartmentMember,
          removeDepartmentMember,
          submitDepartmentTaskChange,
          respondToDepartmentTaskChange,
          toggleTask,
          toggleSubTask,
          incrementProposalProgress,
          recordViceEntry,
          recordRecycleEntry,
          submitCompletionReview,
          addCategory,
          updateCategory,
          deleteCategory,
          importTasks,
          login,
          continueAsDemo,
          register,
          updateProfileName,
          updateProfileDetails,
          uploadTaskAttachment,
          searchUsersForSupport,
          startUserSupport,
          endUserSupport,
          getSupportAuditLogs,
          sendAdminPasswordReset,
          logout,
          refreshData,
          setFilter,
          getFilteredTasks,
          getStats,
          sendDemoMessage,
          shareDemoTask,
          updateDemoSharedTaskStatus,
          deleteDemoMessage,
          editDemoMessage,
        }}
      >
        {children}
      </TaskContext.Provider>
      <Modal
        visible={!!completionReview && !!reviewSubTask}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!completionReview?.saving) setCompletionReview(null);
        }}
      >
        <View style={completionStyles.overlay}>
          <View style={completionStyles.card}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={completionStyles.eyebrow}>
                {reviewTask?.title || 'Task'} · activitatea {Number(completionReview?.currentIndex || 0) + 1}/{completionReview?.pendingSubTasks.length || 0}
              </Text>
              <Text style={completionStyles.title}>{reviewSubTask?.title}</Text>
              <Text style={completionStyles.prompt}>
                {reviewSubTaskDescription}
              </Text>
              {!!Object.keys(reviewPlannedMetrics).length && (
                <Text style={completionStyles.plan}>
                  Planificat: {Object.entries(reviewPlannedMetrics).map(([key, value]) => {
                    const field = reviewMetricFields.find((item) => item.key === key);
                    const isExercisePlan = normalizeCompletionCategory(reviewCategoryName) === 'sanatate'
                      && reviewHealthExercises.length
                      && key === 'duration_minutes';
                    const label = isExercisePlan
                      ? 'Timp alocat subtaskului'
                      : field?.label || COMPLETION_METRIC_LABELS[key]?.[0] || key;
                    const unit = field?.unit || COMPLETION_METRIC_LABELS[key]?.[1] || '';
                    return `${label}: ${value}${unit ? ` ${unit}` : ''}`;
                  }).join(' · ')}
                </Text>
              )}
              {reviewHealthExercises.length ? (
                reviewHealthExercises.map((exercise) => {
                  const exerciseFields = reviewMetricFields.filter((field) =>
                    field.key.startsWith(`healthExercise:${exercise.id}:`),
                  );
                  const result = getHealthExerciseCompletionDetails(
                    exercise,
                    completionReview?.actualMetricValues || {},
                    true,
                  );
                  return (
                    <View key={exercise.id} style={completionStyles.exerciseGroup}>
                      <Text style={completionStyles.exerciseTitle}>{exercise.name}</Text>
                      {exerciseFields.map((field) => (
                        <View key={field.key} style={completionStyles.metricField}>
                          <Text style={completionStyles.metricLabel}>
                            {field.label}{field.unit ? ` (${field.unit})` : ''}
                          </Text>
                          <TextInput
                            style={completionStyles.input}
                            value={completionReview?.actualMetricValues?.[field.key] || ''}
                            onChangeText={(value) => setCompletionReview((current) => ({
                              ...current,
                              actualMetricValues: { ...current.actualMetricValues, [field.key]: value },
                              error: '',
                            }))}
                            placeholder={`Introdu ${field.label.toLocaleLowerCase('ro-RO')}`}
                            keyboardType="decimal-pad"
                            accessibilityLabel={`Rezultat efectiv: ${field.label}`}
                          />
                        </View>
                      ))}
                      {result.repetitions !== null || result.durationSeconds !== null ? (
                        <Text style={completionStyles.calculation}>
                          {result.repetitions !== null
                            ? `${result.repetitions} repetări în total`
                            : ''}
                          {result.repetitions !== null && result.durationSeconds !== null ? ' · ' : ''}
                          {result.durationSeconds !== null
                            ? `Durată calculată: ${result.durationSeconds} secunde`
                            : ''}
                        </Text>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                reviewMetricFields.map((field) => (
                  <View key={field.key} style={completionStyles.metricField}>
                    <Text style={completionStyles.metricLabel}>
                      {field.label}{field.unit ? ` (${field.unit})` : ''}
                    </Text>
                    <TextInput
                      style={completionStyles.input}
                      value={completionReview?.actualMetricValues?.[field.key] || ''}
                      onChangeText={(value) => setCompletionReview((current) => ({
                        ...current,
                        actualMetricValues: { ...current.actualMetricValues, [field.key]: value },
                        error: '',
                      }))}
                      placeholder={`Introdu ${field.label.toLocaleLowerCase('ro-RO')}`}
                      keyboardType="decimal-pad"
                      accessibilityLabel={`Rezultat efectiv: ${field.label}`}
                    />
                  </View>
                ))
              )}
              {normalizeCompletionCategory(reviewCategoryName) === 'sanatate'
                && !reviewHealthExercises.length
                && (genericHealthDuration !== null
                  || (Number.isFinite(genericHealthRounds)
                    && genericHealthRounds > 0
                    && Number.isFinite(genericHealthRepsPerRound)
                    && genericHealthRepsPerRound > 0)) ? (
                  <Text style={completionStyles.calculation}>
                    {Number.isFinite(genericHealthRounds)
                      && Number.isFinite(genericHealthRepsPerRound)
                      ? `${genericHealthRepsPerRound * genericHealthRounds} repetări în total`
                      : ''}
                    {genericHealthDuration !== null
                      ? `${Number.isFinite(genericHealthRounds)
                        && Number.isFinite(genericHealthRepsPerRound)
                        ? ' · '
                        : ''}Durată calculată: ${genericHealthDuration} secunde`
                      : ''}
                  </Text>
                ) : null}
              {normalizeCompletionCategory(reviewCategoryName) === 'sanatate'
                && reviewHealthTotals
                && (reviewHealthTotals.repetitions > 0 || reviewHealthTotals.durationSeconds > 0) ? (
                  <Text style={completionStyles.calculation}>
                    {reviewHealthTotals.repetitions > 0
                      ? `Total exerciții: ${reviewHealthTotals.repetitions} repetări`
                      : ''}
                    {reviewHealthTotals.repetitions > 0 && reviewHealthTotals.durationSeconds > 0 ? ' · ' : ''}
                    {reviewHealthTotals.durationSeconds > 0
                      ? `${reviewHealthTotals.durationSeconds} secunde`
                      : ''}
                  </Text>
                ) : null}
              <Text style={completionStyles.metricHint}>
                Lasă valorile efective necompletate dacă ai realizat planul; câmpurile goale se vor salva conform planului.
              </Text>
              {normalizeCompletionCategory(reviewCategoryName).includes('cumparaturi') ? (
                <>
                  <Text style={completionStyles.metricLabel}>Produse cumpărate: nume | cantitate | preț/unitate</Text>
                  <TextInput
                    style={[completionStyles.input, completionStyles.notes]}
                    value={completionReview?.actualShoppingList || ''}
                    onChangeText={(value) => setCompletionReview((current) => ({
                      ...current,
                      actualShoppingList: value,
                      error: '',
                    }))}
                    multiline
                    accessibilityLabel="Lista efectivă de cumpărături cu prețuri"
                  />
                </>
              ) : null}
              <TextInput
                style={[completionStyles.input, completionStyles.notes]}
                value={completionReview?.note || ''}
                onChangeText={(value) => setCompletionReview((current) => ({ ...current, note: value, error: '' }))}
                placeholder="Cum a fost? Note despre diferența față de plan."
                multiline
                accessibilityLabel="Note despre finalizarea subtaskului"
              />
              {!!completionReview?.error && (
                <Text style={completionStyles.error}>{completionReview.error}</Text>
              )}
              <TouchableOpacity
                style={[completionStyles.primaryButton, completionReview?.saving && completionStyles.disabledButton]}
                disabled={completionReview?.saving}
                onPress={() => submitCompletionReview(true)}
                accessibilityRole="button"
              >
                <Text style={completionStyles.primaryText}>
                  {completionReview?.saving ? 'Se salvează…' : 'Da, am finalizat'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[completionStyles.secondaryButton, completionReview?.saving && completionStyles.disabledButton]}
                disabled={completionReview?.saving}
                onPress={() => submitCompletionReview(false)}
                accessibilityRole="button"
              >
                <Text style={completionStyles.secondaryText}>Nu l-am finalizat</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={completionStyles.cancelButton}
                disabled={completionReview?.saving}
                onPress={() => setCompletionReview(null)}
                accessibilityRole="button"
              >
                <Text style={completionStyles.cancelText}>
                  {completionReview?.finalizeAfterReview ? 'Anulează finalizarea taskului' : 'Anulează'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={!!repeatCyclePrompt}
        transparent
        animationType="slide"
        onRequestClose={() => {}}
      >
        <View style={completionStyles.overlay}>
          <View style={completionStyles.card}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={completionStyles.eyebrow}>CICLU ÎNCHEIAT</Text>
              <Text style={completionStyles.title}>Repeți activitatea?</Text>
              <Text style={completionStyles.prompt}>
                Perioada pentru „{repeatCyclePrompt?.subTaskTitle} · {repeatCyclePrompt?.draft?.name}”
                s-a încheiat. Taskul „{repeatCyclePrompt?.taskTitle}” mai continuă până la
                {' '}{repeatCyclePrompt?.parentEndDate}. Noul ciclu poate rula între
                {' '}{repeatCyclePrompt?.nextStart} și {repeatCyclePrompt?.parentEndDate}.
              </Text>
              {repeatCyclePrompt?.phase === 'edit' ? (
                <>
                  {repeatCyclePrompt?.kind === 'proposal' ? (
                    <>
                      <Text style={completionStyles.metricLabel}>Nume propunere</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.name || ''}
                        onChangeText={(value) => setRepeatCyclePrompt((current) => ({
                          ...current,
                          draft: { ...current.draft, name: value },
                          error: '',
                        }))}
                        placeholder="ex: Citesc 4 cărți"
                      />
                      <Text style={completionStyles.metricLabel}>Ținta (câte)</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.target || ''}
                        onChangeText={(value) => /^\d*$/.test(value)
                          && setRepeatCyclePrompt((current) => ({
                            ...current,
                            draft: { ...current.draft, target: value },
                            error: '',
                          }))}
                        keyboardType="number-pad"
                      />
                    </>
                  ) : (
                    <>
                      <Text style={completionStyles.metricLabel}>Nume</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.name || ''}
                        onChangeText={(value) => setRepeatCyclePrompt((current) => ({
                          ...current,
                          draft: { ...current.draft, name: value },
                          error: '',
                        }))}
                        placeholder="Nume viciu/material"
                      />
                      <Text style={completionStyles.metricLabel}>Cantitate de început</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.startAmount || ''}
                        onChangeText={(value) => /^\d*[.,]?\d*$/.test(value)
                          && setRepeatCyclePrompt((current) => ({
                            ...current,
                            draft: { ...current.draft, startAmount: value },
                            error: '',
                          }))}
                        keyboardType="decimal-pad"
                      />
                      <Text style={completionStyles.metricLabel}>Cantitate țintă</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.targetAmount || ''}
                        onChangeText={(value) => /^\d*[.,]?\d*$/.test(value)
                          && setRepeatCyclePrompt((current) => ({
                            ...current,
                            draft: { ...current.draft, targetAmount: value },
                            error: '',
                          }))}
                        keyboardType="decimal-pad"
                      />
                      <Text style={completionStyles.metricLabel}>Unitate</Text>
                      <TextInput
                        style={completionStyles.input}
                        value={repeatCyclePrompt?.draft?.unit || ''}
                        onChangeText={(value) => setRepeatCyclePrompt((current) => ({
                          ...current,
                          draft: { ...current.draft, unit: value },
                          error: '',
                        }))}
                        placeholder="ex: țigări, kg, bucăți"
                      />
                    </>
                  )}
                  <Text style={completionStyles.metricLabel}>Ora reminderului</Text>
                  {Platform.OS === 'web' ? (
                    <input
                      type="time"
                      value={repeatCyclePrompt?.draft?.reminderTime || '19:00'}
                      onChange={(event) => setRepeatCyclePrompt((current) => ({
                        ...current,
                        draft: { ...current.draft, reminderTime: event.target.value },
                        error: '',
                      }))}
                      style={{
                        width: '100%',
                        border: '1px solid #DDE4F2',
                        borderRadius: 11,
                        padding: 12,
                        marginTop: 9,
                        backgroundColor: '#fff',
                      }}
                    />
                  ) : (
                    <TextInput
                      style={completionStyles.input}
                      value={repeatCyclePrompt?.draft?.reminderTime || ''}
                      onChangeText={(value) => setRepeatCyclePrompt((current) => ({
                        ...current,
                        draft: { ...current.draft, reminderTime: value },
                        error: '',
                      }))}
                      placeholder="HH:MM"
                      keyboardType="numeric"
                      maxLength={5}
                    />
                  )}
                  <Text style={completionStyles.plan}>
                    Perioada nouă este setată automat la {repeatCyclePrompt?.nextStart} – {repeatCyclePrompt?.parentEndDate}.
                  </Text>
                  {!!repeatCyclePrompt?.error && (
                    <Text style={completionStyles.error}>{repeatCyclePrompt.error}</Text>
                  )}
                  <TouchableOpacity
                    style={completionStyles.primaryButton}
                    onPress={() => finishRepeatCyclePrompt(true, repeatCyclePrompt.draft)}
                    accessibilityRole="button"
                  >
                    <Text style={completionStyles.primaryText}>Pornește ciclul nou</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={completionStyles.cancelButton}
                    onPress={() => setRepeatCyclePrompt((current) => ({
                      ...current,
                      phase: 'choice',
                      error: '',
                    }))}
                    accessibilityRole="button"
                  >
                    <Text style={completionStyles.cancelText}>Înapoi</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  {!!repeatCyclePrompt?.error && (
                    <Text style={completionStyles.error}>{repeatCyclePrompt.error}</Text>
                  )}
                  <TouchableOpacity
                    style={completionStyles.primaryButton}
                    onPress={() => finishRepeatCyclePrompt(true)}
                    accessibilityRole="button"
                  >
                    <Text style={completionStyles.primaryText}>Da, păstrează setările</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={completionStyles.secondaryButton}
                    onPress={() => setRepeatCyclePrompt((current) => ({
                      ...current,
                      phase: 'edit',
                      error: '',
                    }))}
                    accessibilityRole="button"
                  >
                    <Text style={completionStyles.secondaryText}>Da, introdu setări noi</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={completionStyles.cancelButton}
                    onPress={() => finishRepeatCyclePrompt(false)}
                    accessibilityRole="button"
                  >
                    <Text style={completionStyles.cancelText}>Nu, nu repet</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const completionStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(23,34,61,0.5)', justifyContent: 'flex-end' },
  card: { backgroundColor: '#F8FAFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, maxHeight: '85%' },
  eyebrow: { color: '#7B8AB8', fontSize: 12, fontWeight: '700' },
  title: { color: '#2C3E6B', fontSize: 21, fontWeight: '800', marginTop: 7 },
  prompt: { color: '#596A92', fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 12 },
  plan: { color: '#596A92', fontSize: 12, lineHeight: 18, backgroundColor: '#E8EDFF', borderRadius: 10, padding: 10, marginBottom: 10 },
  exerciseGroup: { marginTop: 10, padding: 12, borderWidth: 1, borderColor: '#DDE4F2', borderRadius: 12, backgroundColor: '#fff' },
  exerciseTitle: { color: '#2C3E6B', fontSize: 14, fontWeight: '800', marginBottom: 3 },
  metricField: { marginTop: 7 },
  metricLabel: { color: '#596A92', fontSize: 12, fontWeight: '700' },
  metricHint: { color: '#7B8AB8', fontSize: 11, lineHeight: 16, marginTop: 8 },
  calculation: { color: '#317159', fontSize: 12, lineHeight: 18, fontWeight: '700', marginTop: 8 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#DDE4F2', borderRadius: 11, padding: 12, color: '#2C3E6B', marginTop: 9 },
  notes: { minHeight: 72, textAlignVertical: 'top' },
  error: { color: '#C0392B', fontSize: 12, marginTop: 9 },
  primaryButton: { backgroundColor: '#4A6CF7', borderRadius: 12, padding: 13, alignItems: 'center', marginTop: 14 },
  primaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryButton: { backgroundColor: '#FEF5E7', borderRadius: 12, padding: 12, alignItems: 'center', marginTop: 8 },
  secondaryText: { color: '#8C671E', fontSize: 13, fontWeight: '700' },
  cancelButton: { padding: 11, alignItems: 'center', marginTop: 3 },
  cancelText: { color: '#7B8AB8', fontSize: 12, fontWeight: '600' },
  disabledButton: { opacity: 0.6 },
});

export const useTask = () => {
  const context = useContext(TaskContext);
  if (!context) throw new Error('useTask trebuie folosit în interiorul TaskProvider');
  return context;
};
