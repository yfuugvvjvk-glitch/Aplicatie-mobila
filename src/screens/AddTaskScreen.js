/**
 * Ecran pentru adăugarea sau editarea unui task
 * Refolosit atât pentru creare cât și pentru editare
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
  Linking,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { generateId } from "../utils/uuid";
import { useTask } from "../context/TaskContext";
import { DEFAULT_CATEGORIES } from "../utils/storage";
import taskFormSchema from "../config/taskFormSchema.json";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import {
  normalizeTaskFormSchema,
  TASK_FORM_SCHEMA_STORAGE_KEY,
} from "../utils/taskFormSchema";
import { createNextSubTaskOccurrence } from "../utils/recurrence";
import {
  getHealthExercisePlan,
  getSubTaskPlanFields,
  getVisibleSubTaskDomainDetails,
  isValidVice,
  normalizeVices,
  isValidRecycleTracker,
  normalizeRecycleProgress,
  normalizeProposal,
} from "../utils/subTaskPlans";
import { DEMO_TEST_ACCOUNTS } from "../utils/demoAccounts";
import {
  formatMedicationDose,
  isValidMedicationPlan,
  normalizeMedicationPlans,
} from "../utils/medicationPlans";
import { INCOME_TYPES, EXPENSE_TYPES } from "../utils/budgetUtils";
import { getCategoryPresets, SUBTASK_KINDS } from "../utils/categoryDefinitions";
import SubTaskSpecialEditor, { hasSpecialEditor } from "../components/SubTaskSpecialEditor";
import { searchHotels } from "../services/hotelSearch";

const PRIORITIES = [
  { key: "low", label: "Scăzută", color: "#27AE60", icon: "🟢" },
  { key: "medium", label: "Medie", color: "#F5A623", icon: "🟡" },
  { key: "high", label: "Ridicată", color: "#E74C3C", icon: "🔴" },
];

function getTaskDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toLocalDateTimeValue(date) {
  if (!date) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoDateValue(date) {
  if (!date) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Construiește linkuri de rezervare (Booking / Trivago / Google Maps) pentru un
// hotel, cu perioada selectată la subtask (check-in / check-out) când există.
function buildHotelBookingLinks(hotel, checkIn, checkOut) {
  const query = [hotel?.name, hotel?.location].map((part) => String(part || '').trim()).filter(Boolean).join(' ');
  const encoded = encodeURIComponent(query);
  const checkInIso = toIsoDateValue(checkIn);
  const checkOutIso = toIsoDateValue(checkOut);
  const bookingParams = [`ss=${encoded}`];
  if (checkInIso && checkOutIso) {
    bookingParams.push(`checkin=${checkInIso}`, `checkout=${checkOutIso}`, 'group_adults=2', 'no_rooms=1', 'group_children=0');
  }
  return [
    { key: 'booking', label: '🌐 Booking.com', url: `https://www.booking.com/searchresults.ro.html?${bookingParams.join('&')}` },
    { key: 'trivago', label: '🌐 Trivago', url: `https://www.trivago.ro/ro/srl?query=${encoded}` },
    { key: 'maps', label: '🌐 Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${encoded}` },
  ];
}

function normalizeCategory(value) {
  return String(value || '')
    .toLocaleLowerCase('ro-RO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const CATEGORY_SUBTASK_PRESETS = {
  munca: [
    { title: 'Drum (dus)' },
    { title: 'Lucru' },
    { title: 'Drum (întoarcerea acasă)' },
  ],
  calatorii: [
    { title: 'Locație' },
    { title: 'Hotel' },
    { title: 'Plimbare / vizită' },
    { title: 'Întoarcere' },
  ],
  cumparaturi: [
    { title: 'Cumpărături la magazin' },
  ],
  sarbatori: [
    { title: 'Cadou' },
  ],
  casa: [
    { title: 'Dat cu mătura' },
    { title: 'Șters praful' },
    { title: 'Gătit' },
  ],
  studiu: [
    { title: 'Citit' },
  ],
  sanatate: [
    { title: 'Exercițiu' },
    { title: 'Medicamente', kind: 'medication' },
  ],
  buget: [
    { title: 'Venituri', kind: 'income' },
    { title: 'Cheltuieli', kind: 'expense' },
  ],
};

function getLegacySubTaskDomainDetails(categoryName, task) {
  const legacy = task?.domainDetails || {};
  const details = {};
  const location = task?.location || legacy.location;
  if (location) details.location = location;

  const fieldsByCategory = {
    cumparaturi: ['shoppingItems', 'plannedTotalCost'],
    studiu: ['bookTitle', 'pagesRead', 'totalPages', 'studyMinutes'],
    calatorii: ['activities', 'hotelName'],
    casa: ['meetingWith', 'mealName'],
    sarbatori: ['giftName', 'giftStore', 'giftPrice'],
  };
  (fieldsByCategory[categoryName] || []).forEach((field) => {
    if (legacy[field] !== undefined && legacy[field] !== null && legacy[field] !== '') {
      details[field] = legacy[field];
    }
  });
  return details;
}

function parseMetricValues(value) {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.includes('='))
    .reduce((values, entry) => {
      const separator = entry.indexOf('=');
      const key = entry.slice(0, separator).trim();
      const rawValue = entry.slice(separator + 1).trim();
      if (key) values[key] = /^\d+(?:[.,]\d+)?$/.test(rawValue)
        ? Number(rawValue.replace(',', '.'))
        : rawValue;
      return values;
    }, {});
}

function getPlannedDurationMinutes(metricsValue) {
    const metrics = typeof metricsValue === 'string'
      ? parseMetricValues(metricsValue)
      : metricsValue || {};
    const plannedMinutes = Number(metrics.duration_minutes || metrics.study_minutes || 0);
    if (plannedMinutes > 0) return plannedMinutes;
    const rounds = Number(metrics.rounds || metrics.serii || 1);
    const minutesPerRound = Number(metrics.minutes_per_round || metrics.minute_per_serie || 0);
    const pauseMinutes = Number(metrics.pause_minutes || metrics.pauza_minute || 0);
    const secondsPerRound = Number(metrics.seconds_per_round || metrics.seconds || metrics.secunde || 0);
    const pauseSeconds = Number(metrics.pause_seconds || metrics.pauza || 0);
    const durationMinutes = minutesPerRound > 0
      ? rounds * minutesPerRound + Math.max(0, rounds - 1) * pauseMinutes
      : (rounds * secondsPerRound + Math.max(0, rounds - 1) * pauseSeconds) / 60;
    return durationMinutes > 0 ? durationMinutes : null;
}

function getHealthExercisesFromSubTask(item) {
  const savedExercises = item?.domainDetails?.healthExercises;
  if (Array.isArray(savedExercises) && savedExercises.length) {
    return savedExercises.map((exercise) => ({
      id: exercise.id || generateId(),
      name: exercise.name || '',
      repsPerRound: String(exercise.repsPerRound ?? ''),
      rounds: String(exercise.rounds ?? ''),
      secondsPerRound: String(exercise.secondsPerRound ?? ''),
      pauseSeconds: String(exercise.pauseSeconds ?? ''),
    }));
  }
  const legacyMetrics = item?.metricValues || {};
  if (['reps_per_round', 'rounds', 'seconds_per_round', 'pause_seconds']
    .some((key) => legacyMetrics[key] != null)) {
    return [{
      id: `legacy-${item.id || generateId()}`,
      name: item.title || 'Exercițiu',
      repsPerRound: String(legacyMetrics.reps_per_round ?? ''),
      rounds: String(legacyMetrics.rounds ?? ''),
      secondsPerRound: String(legacyMetrics.seconds_per_round ?? ''),
      pauseSeconds: String(legacyMetrics.pause_seconds ?? ''),
    }];
  }
  return [];
}

function getDateOnly(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value ? date : null;
}

function getLocalDateValue(date) {
  if (!date) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getStartOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

// Returnează taskurile care se suprapun ca perioadă cu intervalul [start, end],
// indiferent de categoria din care fac parte.
function findOverlappingTasks(taskList, start, end, ignoreId) {
  if (!start) return [];
  const rangeStart = new Date(start);
  const rangeEnd = end ? new Date(end) : rangeStart;
  return (taskList || []).filter((task) => {
    if (task.id === ignoreId) return false;
    const otherStart = task.startsAt
      ? new Date(task.startsAt)
      : task.dueDate ? new Date(task.dueDate) : null;
    if (!otherStart) return false;
    const otherEnd = task.endsAt
      ? new Date(task.endsAt)
      : task.dueDate ? new Date(task.dueDate) : otherStart;
    return rangeStart <= otherEnd && rangeEnd >= otherStart;
  });
}

export default function AddTaskScreen({ navigation, route }) {
  const {
    user,
    addTask,
    shareDemoTask,
    updateTaskWithSeries,
    addCategory,
    uploadTaskAttachment,
    categories,
    tasks,
  } = useTask();
  const insets = useSafeAreaInsets();
  const editTaskId = route?.params?.taskId;
  const isEdit = !!editTaskId;
  // Când venim din ecranul Buget cu „+ Venit” / „+ Cheltuială”, pornim taskul
  // cu un subtask de buget gata de completat.
  const budgetKindParam = !isEdit
    && (route?.params?.budgetKind === 'income' || route?.params?.budgetKind === 'expense')
    ? route.params.budgetKind
    : null;
  const [taskScope, setTaskScope] = useState(
    'personal'
  );
  const [selectedRecipientIds, setSelectedRecipientIds] = useState([]);
  const categoryOptions = [
    ...categories,
    ...DEFAULT_CATEGORIES.filter((category) =>
      !categories.some((existingCategory) => existingCategory.id === category.id)
    ),
  ];
  // Dacă editare, populăm câmpurile cu datele existente
  const existingTask = isEdit
    ? tasks.find((task) => task.id === editTaskId)
    : null;
  const [draftTaskId] = useState(() => generateId());

  const [title, setTitle] = useState(
    existingTask?.title
    || (budgetKindParam === 'income' ? 'Venit' : budgetKindParam === 'expense' ? 'Cheltuială' : "")
  );
  const [description, setDescription] = useState(existingTask?.description || "");
  const [priority, setPriority] = useState(existingTask?.priority || "medium");
  const [categoryId, setCategoryId] = useState(
    existingTask?.categoryId || route?.params?.categoryId || null,
  );
  const selectedCategoryName = normalizeCategory(
    categoryOptions.find((item) => item.id === categoryId)?.name,
  );
  const subTaskPresets = getCategoryPresets(
    categoryOptions.find((item) => item.id === categoryId)?.name || ''
  );
  // Când venim din calendar (pe un interval liber), pre-populăm ora de început
  // și de sfârșit cu intervalul ales — utilizatorul le poate modifica.
  const presetStartsAt = !isEdit ? getTaskDate(route?.params?.startsAt) : null;
  const presetEndsAt = !isEdit ? getTaskDate(route?.params?.endsAt) : null;
  // dueDate stocat ca obiect Date sau null
  const [dueDate, setDueDate] = useState(() => {
    if (existingTask?.dueDate) {
      const d = new Date(existingTask.dueDate);
      return isNaN(d.getTime()) ? null : d;
    }
    // Dacă venim din calendar cu o oră de început, punem și termenul în aceeași zi.
    if (presetStartsAt) {
      const d = new Date(presetStartsAt);
      d.setHours(12, 0, 0, 0);
      return d;
    }
    return null;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [startsAt, setStartsAt] = useState(
    () => getTaskDate(existingTask?.startsAt) || presetStartsAt
  );
  const [endsAt, setEndsAt] = useState(
    () => getTaskDate(existingTask?.endsAt) || presetEndsAt
  );
  const [schedulePicker, setSchedulePicker] = useState(null);
  const [reminderAt, setReminderAt] = useState(() =>
    getTaskDate(existingTask?.reminderAt)
  );
  const [dailyReminderTime, setDailyReminderTime] = useState(() =>
    existingTask?.dailyReminderTime
    || existingTask?.domainDetails?.dailyReminderTime
    || '18:00'
  );
  const [taskRecurrence, setTaskRecurrence] = useState(
    existingTask?.taskRecurrence === 'every_n_days'
      ? 'selected_dates'
      : existingTask?.taskRecurrence || 'none'
  );
  const [taskRecurrenceDates, setTaskRecurrenceDates] = useState(
    existingTask?.taskRecurrenceDates || [],
  );
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [formSchema, setFormSchema] = useState(taskFormSchema);
  const [schemaLoadError, setSchemaLoadError] = useState("");
  const [subTasks, setSubTasks] = useState(
    () => {
      const current = (existingTask?.subTasks || []).map((item) =>
        typeof item === 'string' ? { id: generateId(), title: item, completed: false } : item
      );
      const legacyDetails = getLegacySubTaskDomainDetails(selectedCategoryName, existingTask);
      const firstSubTaskIndex = current.findIndex((item) => item && typeof item === 'object');
      if (firstSubTaskIndex >= 0 && Object.keys(legacyDetails).length) {
        current[firstSubTaskIndex] = {
          ...current[firstSubTaskIndex],
          domainDetails: {
            ...legacyDetails,
            ...(current[firstSubTaskIndex].domainDetails || {}),
          },
        };
      }
      if (budgetKindParam && current.length === 0) {
        current.push({
          id: generateId(),
          title: budgetKindParam === 'income' ? 'Venituri' : 'Cheltuieli',
          kind: budgetKindParam,
          completed: false,
          domainDetails: { budgetKind: budgetKindParam },
        });
      }
      return current;
    }
  );
  const [subTaskDraft, setSubTaskDraft] = useState("");
  const [editingSubTaskId, setEditingSubTaskId] = useState(null);
  const [editingSubTaskTitle, setEditingSubTaskTitle] = useState("");
  const [editingSubTaskStart, setEditingSubTaskStart] = useState("");
  const [editingSubTaskEnd, setEditingSubTaskEnd] = useState("");
  const [editingSubTaskRecurrence, setEditingSubTaskRecurrence] = useState('none');
  const [editingSubTaskMetricValues, setEditingSubTaskMetricValues] = useState({});
  const [editingSubTaskRecurrenceDates, setEditingSubTaskRecurrenceDates] = useState([]);
  const [editingSubTaskDetails, setEditingSubTaskDetails] = useState('');
  const [editingSubTaskDomainDetails, setEditingSubTaskDomainDetails] = useState({});
  const [editingHealthExercises, setEditingHealthExercises] = useState([]);
  const [editingSubTaskShoppingItems, setEditingSubTaskShoppingItems] = useState([]);
  const [editingStudyBooks, setEditingStudyBooks] = useState([]);
  const [editingTravelHotels, setEditingTravelHotels] = useState([]);
  const [hotelSearchQuery, setHotelSearchQuery] = useState('');
  const [hotelSearchResults, setHotelSearchResults] = useState([]);
  const [hotelSearching, setHotelSearching] = useState(false);
  const [hotelSearchError, setHotelSearchError] = useState('');
  // Sugestia de hotel apăsată, în așteptarea confirmării (Da / Nu) înainte de
  // a completa automat câmpurile cazării.
  const [pendingHotel, setPendingHotel] = useState(null);
  const [editingGifts, setEditingGifts] = useState([]);
  const [editingSubTaskRepeatsWithTask, setEditingSubTaskRepeatsWithTask] = useState(true);
  const [editingSubTaskKind, setEditingSubTaskKind] = useState('standard');
  const [editingTrackingMetric, setEditingTrackingMetric] = useState('none');
  const [editingBaselineWeight, setEditingBaselineWeight] = useState('');
  const [editingMedications, setEditingMedications] = useState([]);
  const [budgetAmount, setBudgetAmount] = useState(
    existingTask?.domainDetails?.budgetAmount != null
      ? String(existingTask.domainDetails.budgetAmount)
      : ''
  );
  const [budgetStart, setBudgetStart] = useState(
    existingTask?.domainDetails?.budgetStart || ''
  );
  const [budgetEnd, setBudgetEnd] = useState(
    existingTask?.domainDetails?.budgetEnd || ''
  );
  const [attachments, setAttachments] = useState(existingTask?.attachments || []);
  const visibility = 'personal';
  const assignedMemberIds = existingTask?.assignedMemberIds || [];
  const targetDepartmentIds = existingTask?.targetDepartmentIds || [];
  const [notificationMethods, setNotificationMethods] = useState(() => {
    const stored = existingTask?.domainDetails?.notificationMethods;
    return Array.isArray(stored) ? stored : ['device'];
  });
  const [reminderMode, setReminderMode] = useState(() => {
    if (existingTask?.reminderOffset) return 'offset';
    if (existingTask && existingTask.dailyReminderEnabled === false) return 'none';
    return 'daily';
  });
  const [reminderOffsetAmount, setReminderOffsetAmount] = useState(() =>
    existingTask?.reminderOffset?.amount != null
      ? String(existingTask.reminderOffset.amount)
      : ''
  );
  const [reminderOffsetUnit, setReminderOffsetUnit] = useState(() =>
    existingTask?.reminderOffset?.unit || 'days'
  );
  const [reminderOffsetAnchor, setReminderOffsetAnchor] = useState(() =>
    existingTask?.reminderOffset?.anchor || 'start'
  );
  const [reminderOffsetTime, setReminderOffsetTime] = useState(() =>
    existingTask?.reminderOffset?.time || '09:00'
  );
  const [reminderWindowStart, setReminderWindowStart] = useState(() =>
    getTaskDate(existingTask?.reminderWindowStart)
  );
  const [reminderWindowEnd, setReminderWindowEnd] = useState(() =>
    getTaskDate(existingTask?.reminderWindowEnd)
  );

  useEffect(() => {
    let active = true;
    const loadSchema = async () => {
      try {
        const storedSchema = await AsyncStorage.getItem(TASK_FORM_SCHEMA_STORAGE_KEY);
        if (storedSchema && active) {
          setFormSchema(normalizeTaskFormSchema(JSON.parse(storedSchema)));
        }
      } catch (error) {
        if (active) {
          setSchemaLoadError(error.message || "Schema formularului nu a putut fi încărcată.");
        }
      }
    };
    loadSchema();
    return () => {
      active = false;
    };
  }, []);

  const configuredFields = formSchema.fields
    .map((field) => field.id === 'category' ? { ...field, visible: true } : field)
    .filter((field) => field.visible)
    .sort((left, right) => left.order - right.order);

  const taskRecurrenceAnchor = startsAt || dueDate;
  const subTaskPlanFields = getSubTaskPlanFields(selectedCategoryName);
  const healthExercisePlan = getHealthExercisePlan(editingHealthExercises);
  const isEditingMedication = selectedCategoryName === 'sanatate'
    && editingSubTaskKind === 'medication';
  const subTaskDetailsField = {
    label: 'Note despre activitate (opțional)',
    placeholder: 'Notează detalii pentru acest subtask',
  };

  const changeTaskRecurrence = (frequency) => setTaskRecurrence(frequency);

  const changeTaskScope = (nextScope) => {
    setTaskScope(nextScope);
  };

  const formatDateDisplay = (date) => {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) return null;
    return date.toLocaleDateString('ro-RO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const validate = () => {
    const newErrors = {};
    const titleField = formSchema.fields.find((field) => field.id === "title");
    if (titleField?.required && title.trim().length < 2) {
      newErrors.title = "Titlul trebuie să aibă minim 2 caractere.";
    }

    // ── Validare dată început — nu se permite dată din trecut ──────────────────
    // Se aplică atât la creare, cât și la editare. La editare permitem păstrarea
    // valorii existente (deja salvată), dar nu și setarea unei date noi din trecut.
    if (startsAt && startsAt < getStartOfToday()) {
      const originalStart = getTaskDate(existingTask?.startsAt);
      const isUnchangedExisting = isEdit
        && originalStart
        && originalStart.getTime() === startsAt.getTime();
      if (!isUnchangedExisting) {
        newErrors.schedule = '⛔ Data de început nu poate fi în trecut. Alege data de azi sau din viitor.';
      }
    }

    if (startsAt && endsAt && endsAt <= startsAt) {
      newErrors.schedule = 'Sfârșitul activității trebuie să fie după început.';
    }
    if (taskRecurrence !== 'none' && !dueDate && !startsAt) {
      newErrors.recurrence = 'Pentru repetare, setează cel puțin un termen sau un început.';
    }
    if (taskRecurrence === 'selected_dates') {
      const startDate = taskRecurrenceAnchor ? getLocalDateValue(taskRecurrenceAnchor) : '';
      const hasFutureDate = taskRecurrenceDates.some((date) =>
        getDateOnly(date) && (!startDate || date > startDate),
      );
      if (!hasFutureDate) {
        newErrors.recurrence = 'Alege cel puțin o dată din calendar, după prima apariție.';
      }
    }
    if (reminderMode === 'daily' && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(dailyReminderTime)) {
      newErrors.reminder = 'Ora reminderului zilnic trebuie să fie în format HH:MM.';
    }
    if (reminderMode === 'offset') {
      const offsetValue = Number(String(reminderOffsetAmount).replace(',', '.'));
      if (!(offsetValue > 0)) {
        newErrors.reminder = 'Setează câte zile/luni înainte să primești reminderul.';
      } else if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(reminderOffsetTime)) {
        newErrors.reminder = 'Ora reminderului personalizat trebuie să fie în format HH:MM.';
      }
    }
    if (taskScope === 'recipients' && selectedRecipientIds.length === 0) {
      newErrors.recipients = 'Selectează cel puțin un utilizator.';
    }
    for (const subTask of subTasks) {
      if (subTask.kind === 'medication') {
        const medications = normalizeMedicationPlans(subTask.medication);
        if (!medications.length || !medications.every(isValidMedicationPlan)) {
          newErrors.subTasks = `Completează numele, doza, orele și perioada pentru „${subTask.title}”.`;
          break;
        }
        const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
        const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
        if (medications.some((medication) => (
          (parentStartDate && medication.startDate < parentStartDate)
          || (parentEndDate && medication.endDate > parentEndDate)
        ))) {
          newErrors.subTasks = `Perioada medicamentului din „${subTask.title}” trebuie să rămână în intervalul taskului principal.`;
          break;
        }
      }
      if (subTask.kind === 'vice') {
        const vices = normalizeVices(subTask.domainDetails);
        if (!vices.length || vices.some((vice) => !isValidVice(vice))) {
          newErrors.subTasks = `Completează numele, cantitățile, unitatea și perioada pentru „${subTask.title}”.`;
          break;
        }
        const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
        const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
        if (vices.some((vice) => (
          (parentStartDate && vice.periodStart < parentStartDate)
          || (parentEndDate && vice.periodEnd > parentEndDate)
        ))) {
          newErrors.subTasks = `Perioada fiecărui viciu din „${subTask.title}” trebuie să rămână în intervalul taskului principal.`;
          break;
        }
      }
      if (subTask.kind === 'recycle') {
        const trackers = normalizeRecycleProgress(subTask.domainDetails);
        if (trackers.length && trackers.some((item) => !isValidRecycleTracker(item))) {
          newErrors.subTasks = `Completează numele, cantitățile, unitatea și perioada pentru urmărirea din „${subTask.title}”.`;
          break;
        }
        const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
        const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
        if (trackers.some((tracker) => (
          (parentStartDate && tracker.periodStart < parentStartDate)
          || (parentEndDate && tracker.periodEnd > parentEndDate)
        ))) {
          newErrors.subTasks = `Perioada fiecărei reciclări din „${subTask.title}” trebuie să rămână în intervalul taskului principal.`;
          break;
        }
      }
      if (subTask.kind === 'proposal') {
        const proposal = normalizeProposal(subTask.domainDetails);
        if (proposal.periodStart && proposal.periodEnd) {
          const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
          const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
          if (
            (parentStartDate && proposal.periodStart < parentStartDate)
            || (parentEndDate && proposal.periodEnd > parentEndDate)
          ) {
            newErrors.subTasks = `Perioada propunerii din „${subTask.title}” trebuie să rămână în intervalul taskului principal.`;
            break;
          }
        }
      }
    }
    // ── Subtaskurile nu au voie să depășească timpul alocat taskului ───────────
    if (!newErrors.subTasks && startsAt && endsAt) {
      const overrunning = subTasks.find((subTask) => {
        if (typeof subTask === 'string') return false;
        const subStart = getTaskDate(subTask.startsAt);
        const subEnd = getTaskDate(subTask.endsAt);
        if (!subStart || !subEnd) return false;
        return subStart < startsAt || subEnd > endsAt;
      });
      if (overrunning) {
        newErrors.subTasks = `Subtaskul „${overrunning.title}” depășește timpul alocat taskului `
          + `(${formatDateDisplay(startsAt)} ${formatTimeDisplay(startsAt)} – ${formatDateDisplay(endsAt)} ${formatTimeDisplay(endsAt)}).`
          + ' Scurtează subtaskul sau extinde intervalul taskului.';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (saving || !validate()) return;
    setSaveError("");

    // Data din trecut blocata — deja verificata in validate(), dar verificam si aici ca siguranta
    if (startsAt && startsAt < getStartOfToday()) {
      const originalStart = getTaskDate(existingTask?.startsAt);
      const isUnchangedExisting = isEdit
        && originalStart
        && originalStart.getTime() === startsAt.getTime();
      if (!isUnchangedExisting) {
        setSaveError('⛔ Data de început nu poate fi în trecut. Alege data de azi sau din viitor.');
        return;
      }
    }

    // Verificare suprapunere cu alte task-uri (si dueDate, nu doar startsAt/endsAt).
    // Se iau in calcul toate taskurile care se suprapun, indiferent de categorie.
    const _taskStart = startsAt || dueDate;
    if (_taskStart) {
      const _taskEnd = endsAt || dueDate;
      const overlappingTasks = findOverlappingTasks(tasks, _taskStart, _taskEnd, existingTask?.id);
      if (overlappingTasks.length) {
        const names = overlappingTasks.map((task) => `„${task.title}”`).join(', ');
        const overlapMsg = overlappingTasks.length === 1
          ? `Intervalul se suprapune cu taskul ${names}. Continuați?`
          : `Intervalul se suprapune cu taskurile ${names}. Continuați?`;
        if (Platform.OS === 'web') {
          if (!window.confirm('\u26a0\ufe0f Suprapunere detectată\n\n' + overlapMsg)) return;
        } else {
          const confirmed = await new Promise((resolve) => {
            Alert.alert(
              '\u26a0\ufe0f Suprapunere detectată',
              overlapMsg,
              [
                { text: 'Nu', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Da', style: 'default', onPress: () => resolve(true) },
              ]
            );
          });
          if (!confirmed) return;
        }
      }
    }
    const domainDetails = {
      ...(subTasks.length ? {} : existingTask?.domainDetails || {}),
      notificationMethods,
      dailyReminderTime,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      ...(selectedCategoryName === 'buget'
        ? {
          budgetAmount: budgetAmount.trim() ? Number(budgetAmount.replace(',', '.')) : null,
          budgetStart: budgetStart || null,
          budgetEnd: budgetEnd || null,
        }
        : {}),
    };

    const recurrenceSeriesId = existingTask?.recurrenceStopped && taskRecurrence !== 'none'
      ? generateId()
      : existingTask?.recurrenceSeriesId || existingTask?.id || draftTaskId;
    const recurrenceStopped = taskRecurrence === 'none'
      && Boolean(existingTask?.recurrenceStopped
        || (existingTask?.taskRecurrence && existingTask.taskRecurrence !== 'none'));
    const taskData = {
      id: existingTask?.id || draftTaskId,
      title: title.trim(),
      description: description.trim(),
      priority,
      categoryId,
      dueDate: dueDate ? dueDate.toISOString() : null,
      startsAt: startsAt ? startsAt.toISOString() : null,
      endsAt: endsAt ? endsAt.toISOString() : null,
      hasReminder: Boolean(reminderAt)
        || (reminderMode === 'offset' && Number(String(reminderOffsetAmount).replace(',', '.')) > 0),
      reminderAt: reminderAt ? reminderAt.toISOString() : null,
      reminderRecurrence: 'none',
      dailyReminderEnabled: reminderMode === 'daily',
      dailyReminderTime,
      reminderOffset: reminderMode === 'offset'
        && Number(String(reminderOffsetAmount).replace(',', '.')) > 0
        ? {
          amount: Number(String(reminderOffsetAmount).replace(',', '.')),
          unit: reminderOffsetUnit,
          anchor: reminderOffsetAnchor,
          time: reminderOffsetTime,
        }
        : null,
      reminderWindowStart: reminderMode === 'daily' && reminderWindowStart
        ? reminderWindowStart.toISOString()
        : null,
      reminderWindowEnd: reminderMode === 'daily' && reminderWindowEnd
        ? reminderWindowEnd.toISOString()
        : null,
      taskRecurrence,
      taskRecurrenceInterval: 1,
      taskRecurrenceDates: taskRecurrence === 'selected_dates' ? taskRecurrenceDates : [],
      recurrenceAnchorAt: taskRecurrence === 'none'
        ? null
        : taskRecurrence === existingTask?.taskRecurrence && existingTask?.recurrenceAnchorAt
        ? existingTask.recurrenceAnchorAt
        : (startsAt || dueDate)?.toISOString() || null,
      recurrenceIndex: existingTask?.recurrenceIndex || 0,
      recurrenceSeriesId,
      recurrenceStopped,
      taskRecurrenceCount: 1,
      recurrenceUntil: null,
      subTasks,
      attachments,
      location: subTasks.length ? '' : existingTask?.location || '',
      domainDetails,
      visibility: taskScope === 'personal' ? 'personal' : visibility,
      assignedMemberIds,
      targetDepartmentIds,
      completed: existingTask?.completed || false,
      createdAt: existingTask?.createdAt || new Date().toISOString(),
      completedAt: existingTask?.completedAt || null,
    };

    try {
      setSaving(true);
      Keyboard.dismiss();
      const selectedCategory = categoryOptions.find((item) => item.id === categoryId);
      if (
        selectedCategory
        && taskScope !== 'team'
        && !categories.some((item) => item.id === selectedCategory.id)
      ) {
        await addCategory(selectedCategory);
      }
      if (taskScope === 'recipients') {
        await addTask({ ...taskData, visibility: 'personal' });
        if (typeof shareDemoTask === 'function') {
          await shareDemoTask(taskData, selectedRecipientIds);
        }
      } else if (isEdit) {
        await updateTaskWithSeries(taskData);
      } else {
        await addTask(taskData);
      }
      navigation.goBack();
    } catch (error) {
      setSaveError(error.message || "Task-ul nu a putut fi salvat.");
    } finally {
      setSaving(false);
    }
  };

  const onDateChange = (event, selectedDate) => {
    if (Platform.OS === "android") setShowDatePicker(false);
    if (event.type === "dismissed") return;
    if (selectedDate instanceof Date && !Number.isNaN(selectedDate.getTime())) {
      const normalized = new Date(selectedDate);
      normalized.setHours(12, 0, 0, 0);
      setDueDate(normalized);
      setSaveError("");
    }
  };

  const openSchedulePicker = (field, mode) => setSchedulePicker({ field, mode });

  const onSchedulePickerChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setSchedulePicker(null);
    if (event.type === 'dismissed' || !selectedDate) return;

    if (schedulePicker.field === 'recurrenceDate') {
      const date = getLocalDateValue(selectedDate);
      setTaskRecurrenceDates((current) => current.includes(date) ? current : [...current, date].sort());
      setSaveError('');
      return;
    }
    if (schedulePicker.field === 'subTaskRecurrenceDate') {
      const date = getLocalDateValue(selectedDate);
      setEditingSubTaskRecurrenceDates((current) =>
        current.includes(date) ? current : [...current, date].sort(),
      );
      setSaveError('');
      return;
    }
    if (schedulePicker.field === 'reminderAt') {
      if (Platform.OS === 'android') setSchedulePicker(null);
      if (selectedDate) setReminderAt(selectedDate);
      setSaveError('');
      return;
    }
    if (schedulePicker.field === 'reminderWindowStart' || schedulePicker.field === 'reminderWindowEnd') {
      if (Platform.OS === 'android') setSchedulePicker(null);
      if (selectedDate) {
        if (schedulePicker.field === 'reminderWindowStart') setReminderWindowStart(selectedDate);
        else setReminderWindowEnd(selectedDate);
      }
      setSaveError('');
      return;
    }
    if (schedulePicker.field === 'subTaskStart' || schedulePicker.field === 'subTaskEnd') {
      const currentValue = schedulePicker.field === 'subTaskStart'
        ? editingSubTaskStart
        : editingSubTaskEnd;
      const nextValue = currentValue ? new Date(currentValue) : new Date();
      if (schedulePicker.mode === 'date') {
        nextValue.setFullYear(
          selectedDate.getFullYear(),
          selectedDate.getMonth(),
          selectedDate.getDate(),
        );
      } else {
        nextValue.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
      }
      if (schedulePicker.field === 'subTaskStart') {
        setEditingSubTaskStart(toLocalDateTimeValue(nextValue));
      } else {
        setEditingSubTaskEnd(toLocalDateTimeValue(nextValue));
      }
      setSaveError('');
      return;
    }
    const currentValue = schedulePicker.field === 'startsAt' ? startsAt : endsAt;
    const nextValue = currentValue ? new Date(currentValue) : new Date();
    if (schedulePicker.mode === 'date') {
      nextValue.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
      );
      if (!currentValue) nextValue.setHours(schedulePicker.field === 'startsAt' ? 9 : 10, 0, 0, 0);
    } else {
      nextValue.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
    }
    if (schedulePicker.field === 'startsAt') setStartsAt(nextValue);
    else setEndsAt(nextValue);
    setSaveError('');
  };

  const formatTimeDisplay = (date) => date?.toLocaleTimeString('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const addSubTask = () => {
    const title = subTaskDraft.trim();
    if (title.length < 2) return;
    setSubTasks((current) => [
      ...current,
      {
        id: generateId(),
        title,
        completed: false,
        startsAt: null,
        endsAt: null,
        recurrence: 'none',
        recurrenceDates: [],
        recurrenceIndex: 0,
        recurrenceSeriesId: null,
        metricValues: {},
        details: '',
        domainDetails: current.length === 0
          ? getLegacySubTaskDomainDetails(selectedCategoryName, existingTask)
          : {},
        kind: 'standard',
        repeatWithTask: true,
      },
    ]);
    setSubTaskDraft("");
  };

  const addPresetSubTask = (preset) => {
    setSubTasks((current) => {
      const medicationCount = current.filter((item) => item.kind === 'medication').length;
      return [
        ...current,
        {
          id: generateId(),
          title: preset.kind === 'medication' && medicationCount
            ? `${preset.title} ${medicationCount + 1}`
            : preset.title,
          completed: false,
          startsAt: null,
          endsAt: null,
          recurrence: 'none',
          recurrenceDates: [],
          recurrenceIndex: 0,
          repeatWithTask: true,
          metricValues: {},
          domainDetails: current.length === 0
            ? getLegacySubTaskDomainDetails(selectedCategoryName, existingTask)
            : {},
          kind: preset.kind || 'standard',
        },
      ];
    });
  };

  const toggleSubTask = (subTaskId) => {
    setSubTasks((current) => current.map((item) =>
      item.id === subTaskId
        ? { ...item, completed: !item.completed, completedAt: !item.completed ? new Date().toISOString() : null }
        : item
    ));
  };

  const openSubTaskEditor = (item) => {
    setEditingSubTaskId(item.id);
    setEditingSubTaskTitle(item.title || '');
    setEditingSubTaskKind(item.kind || 'standard');
    setEditingSubTaskStart(item.startsAt ? toLocalDateTimeValue(getTaskDate(item.startsAt)) : '');
    setEditingSubTaskEnd(item.endsAt ? toLocalDateTimeValue(getTaskDate(item.endsAt)) : '');
    setEditingSubTaskRecurrence(item.recurrence === 'every_n_days'
      ? 'selected_dates'
      : item.recurrence || 'none');
    setEditingSubTaskRecurrenceDates(item.recurrenceDates || []);
    setEditingSubTaskDetails(item.details || '');
    setEditingSubTaskDomainDetails(
      getVisibleSubTaskDomainDetails(selectedCategoryName, item.domainDetails),
    );
    setEditingHealthExercises(
      selectedCategoryName === 'sanatate' ? getHealthExercisesFromSubTask(item) : [],
    );
    setEditingSubTaskShoppingItems((item.domainDetails?.shoppingItems || []).map((product) => ({
      name: product.name || '',
      quantity: product.quantity || '',
      unitPrice: product.unitPrice == null ? '' : String(product.unitPrice),
    })));
    setEditingStudyBooks((item.domainDetails?.books || []).map((book) => ({
      title: book.title || '',
      totalPages: book.totalPages == null ? '' : String(book.totalPages),
      pagesRead: book.pagesRead == null ? '' : String(book.pagesRead),
      studyMinutes: book.studyMinutes == null ? '' : String(book.studyMinutes),
      price: book.price == null ? '' : String(book.price),
      isNewPurchase: book.isNewPurchase !== false,
    })));
    setEditingTravelHotels((item.domainDetails?.hotels || []).map((hotel) => ({
      name: hotel.name || '',
      location: hotel.location || '',
      address: hotel.address || '',
      pricePerNight: hotel.pricePerNight == null ? '' : String(hotel.pricePerNight),
      nights: hotel.nights == null ? '' : String(hotel.nights),
      rating: hotel.rating == null ? '' : String(hotel.rating),
    })));
    setPendingHotel(null);
    setEditingGifts((item.domainDetails?.gifts || []).map((gift) => ({
      name: gift.name || '',
      store: gift.store || '',
      plannedPrice: gift.plannedPrice == null ? '' : String(gift.plannedPrice),
      actualPrice: gift.actualPrice == null ? '' : String(gift.actualPrice),
    })));
    setEditingSubTaskRepeatsWithTask(item.repeatWithTask !== false);
    const allowedPlanKeys = new Set(subTaskPlanFields.map((field) => field.key));
    setEditingSubTaskMetricValues(
      Object.entries(item.metricValues || {})
        .filter(([key]) => allowedPlanKeys.has(key))
        .reduce((values, [key, value]) => ({
        ...values,
        [key]: String(value),
      }), {}),
    );
    setEditingTrackingMetric(item.trackingMetrics?.weightKg ? 'weightKg' : 'none');
    setEditingBaselineWeight(
      item.metricValues?.body_weight_kg == null
        ? ''
        : String(item.metricValues.body_weight_kg),
    );
    setEditingMedications(normalizeMedicationPlans(item.medication));
  };

  const updateSubTaskDomainDetails = (key, value) => {
    setEditingSubTaskDomainDetails((current) => ({ ...current, [key]: value }));
  };

  const updateShoppingItem = (index, key, value) => {
    setEditingSubTaskShoppingItems((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [key]: value } : item
    ));
  };

  const updateHealthExercise = (id, key, value) => {
    setEditingHealthExercises((current) => current.map((exercise) =>
      exercise.id === id ? { ...exercise, [key]: value } : exercise
    ));
  };

  const updateMedication = (id, key, value) => {
    setEditingMedications((current) => current.map((medication) =>
      medication.id === id ? { ...medication, [key]: value } : medication
    ));
  };

  const updateMedicationTime = (id, index, value) => {
    setEditingMedications((current) => current.map((medication) => (
      medication.id === id
        ? {
          ...medication,
          times: medication.times.map((time, timeIndex) => timeIndex === index ? value : time),
        }
        : medication
    )));
  };

  const setMedicationTimesPerDay = (medication, value) => {
    if (!/^\d*$/.test(value)) return;
    const count = Math.min(Number(value || 0), 12);
    setEditingMedications((current) => current.map((item) => item.id === medication.id
      ? {
        ...item,
        timesPerDay: value,
        times: Array.from({ length: count }, (_, index) => item.times[index] || ''),
      }
      : item
    ));
  };

  const extendSubTask = (minutes = 5) => {
    if (!editingSubTaskStart) {
      setSaveError('Setează mai întâi începutul subtaskului.');
      return;
    }
    const startDate = getTaskDate(editingSubTaskStart);
    const endDate = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : new Date(startDate.getTime());
    const nextEnd = new Date(endDate.getTime() + minutes * 60 * 1000);
    if (endsAt && nextEnd > endsAt) {
      setSaveError('Extinderea depășește intervalul taskului principal. Modifică și sfârșitul taskului principal.');
      return;
    }
    setEditingSubTaskEnd(toLocalDateTimeValue(nextEnd));
    setSaveError('');
  };

  const shortenSubTask = (minutes = 5) => {
    if (!editingSubTaskStart) {
      setSaveError('Setează mai întâi începutul subtaskului.');
      return;
    }
    const startDate = getTaskDate(editingSubTaskStart);
    const endDate = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : new Date(startDate.getTime());
    const nextEnd = new Date(endDate.getTime() - minutes * 60 * 1000);
    if (nextEnd <= startDate) {
      setSaveError('Subtaskul nu poate avea o durată negativă sau zero.');
      return;
    }
    setEditingSubTaskEnd(toLocalDateTimeValue(nextEnd));
    setSaveError('');
  };

  const saveSubTaskEdit = async () => {
    const title = editingSubTaskTitle.trim();
    if (title.length < 2) {
      setSaveError('Titlul subtaskului trebuie să aibă cel puțin 2 caractere.');
      return;
    }
    const startDate = editingSubTaskStart ? getTaskDate(editingSubTaskStart) : null;
    const endDate = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : null;
    const originalSubTask = subTasks.find((item) =>
      typeof item !== 'string' && item.id === editingSubTaskId,
    );
    const isLaterRecurrence = Number(originalSubTask?.recurrenceIndex || 0) > 0;
    if (startDate && endDate && endDate <= startDate) {
      setSaveError('Sfârșitul subtaskului trebuie să fie după început.');
      return;
    }
    if (!isLaterRecurrence && startsAt && startDate && startDate < startsAt) {
      setSaveError('Subtaskul începe înainte de intervalul taskului principal.');
      return;
    }
    if (!isLaterRecurrence && endsAt && endDate && endDate > endsAt) {
      setSaveError('Subtaskul depășește intervalul taskului principal. Extinde sau scurtează taskul.');
      return;
    }
    if (editingSubTaskRecurrence !== 'none' && (!startDate || !endDate)) {
      setSaveError('Setează începutul și sfârșitul subtaskului pentru a-l repeta.');
      return;
    }
    if (editingSubTaskRecurrence === 'selected_dates') {
      const startDateValue = startDate ? getLocalDateValue(startDate) : '';
      const hasFutureDate = editingSubTaskRecurrenceDates.some((date) =>
        getDateOnly(date) && (!startDateValue || date > startDateValue),
      );
      if (!hasFutureDate) {
        setSaveError('Alege cel puțin o dată din calendar, după prima apariție a subtaskului.');
        return;
      }
    }
    const parsedMetrics = {};
    const planFieldsByKey = new Map(subTaskPlanFields.map((field) => [field.key, field]));
    for (const [key, rawValue] of Object.entries(editingSubTaskMetricValues)) {
      const value = String(rawValue ?? '').trim();
      const field = planFieldsByKey.get(key);
      if (!field || !value) continue;
      const numericValue = Number(value.replace(',', '.'));
      if (!Number.isFinite(numericValue) || numericValue < 0) {
        setSaveError(`Introdu o valoare numerică validă pentru „${field.label}”.`);
        return;
      }
      parsedMetrics[key] = numericValue;
    }
    const trackingMetrics = {
      weightKg: editingTrackingMetric === 'weightKg',
      calories: false,
    };
    if (trackingMetrics.weightKg) {
      const baselineWeight = Number(editingBaselineWeight.replace(',', '.'));
      if (!Number.isFinite(baselineWeight) || baselineWeight <= 0) {
        setSaveError('Introdu greutatea de referință în kg pentru a o compara la finalizare.');
        return;
      }
      parsedMetrics.body_weight_kg = baselineWeight;
    } else {
      delete parsedMetrics.body_weight_kg;
    }
    let medicationPlans = [];
    if (isEditingMedication) {
      medicationPlans = editingMedications.map((medication) => ({
        ...medication,
        name: medication.name.trim(),
        doseAmount: medication.doseAmount.trim(),
        doseUnit: medication.doseUnit.trim(),
      }));
      if (!medicationPlans.length) {
        setSaveError('Adaugă cel puțin un medicament în acest subtask.');
        return;
      }
      if (!medicationPlans.every(isValidMedicationPlan)) {
        setSaveError('Completează pentru fiecare medicament numele, cantitatea și unitatea, orele zilnice și perioada de administrare.');
        return;
      }
      const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
      const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
      if (medicationPlans.some((medication) => (
        (parentStartDate && medication.startDate < parentStartDate)
        || (parentEndDate && medication.endDate > parentEndDate)
      ))) {
        setSaveError('Perioada medicamentelor trebuie să rămână în intervalul taskului principal.');
        return;
      }
    }
    const parentStartDate = startsAt || dueDate ? getLocalDateValue(startsAt || dueDate) : '';
    const parentEndDate = endsAt || dueDate ? getLocalDateValue(endsAt || dueDate) : '';
    const editingTrackers = editingSubTaskKind === 'vice'
      ? normalizeVices(editingSubTaskDomainDetails)
      : editingSubTaskKind === 'recycle'
        ? normalizeRecycleProgress(editingSubTaskDomainDetails)
        : [];
    if (editingTrackers.some((tracker) => (
      (parentStartDate && tracker.periodStart < parentStartDate)
      || (parentEndDate && tracker.periodEnd > parentEndDate)
    ))) {
      setSaveError('Perioada Vici/Reciclare trebuie să rămână în intervalul taskului principal.');
      return;
    }
    if (editingSubTaskKind === 'proposal') {
      const proposal = normalizeProposal(editingSubTaskDomainDetails);
      if (proposal.periodStart && proposal.periodEnd
        && (
          (parentStartDate && proposal.periodStart < parentStartDate)
          || (parentEndDate && proposal.periodEnd > parentEndDate)
        )) {
        setSaveError('Perioada propunerii trebuie să rămână în intervalul taskului principal.');
        return;
      }
    }
    let healthExercises = [];
    if (selectedCategoryName === 'sanatate' && !isEditingMedication) {
      for (const exercise of editingHealthExercises) {
        const name = exercise.name.trim();
        const repsValue = exercise.repsPerRound.trim();
        const roundsValue = exercise.rounds.trim();
        const secondsValue = exercise.secondsPerRound.trim();
        const pauseValue = exercise.pauseSeconds.trim();
        if (!name && !repsValue && !roundsValue && !secondsValue && !pauseValue) continue;

        const repsPerRound = Number(repsValue);
        const roundsCount = Number(roundsValue);
        const secondsPerRound = Number(secondsValue.replace(',', '.'));
        const pauseSeconds = pauseValue ? Number(pauseValue.replace(',', '.')) : 0;
        if (
          name.length < 2
          || !Number.isInteger(repsPerRound)
          || repsPerRound < 1
          || !Number.isInteger(roundsCount)
          || roundsCount < 1
          || !Number.isFinite(secondsPerRound)
          || secondsPerRound <= 0
          || !Number.isFinite(pauseSeconds)
          || pauseSeconds < 0
        ) {
          setSaveError('Completează pentru fiecare exercițiu numele, repetările pe serie, numărul de serii și timpul; pauza este opțională.');
          return;
        }
        healthExercises.push({
          id: exercise.id,
          name,
          repsPerRound,
          rounds: roundsCount,
          secondsPerRound,
          pauseSeconds,
        });
      }
    }
    const healthPlan = getHealthExercisePlan(healthExercises);
    if (healthExercises.length && healthPlan.durationSeconds > 0) {
      parsedMetrics.duration_minutes = healthPlan.durationSeconds / 60;
    }
    const rounds = Number(parsedMetrics.rounds || parsedMetrics.serii || 1);
    const minutesPerRound = Number(parsedMetrics.minutes_per_round || parsedMetrics.minute_per_serie || 0);
    const pauseMinutes = Number(parsedMetrics.pause_minutes || parsedMetrics.pauza_minute || 0);
    const secondsPerRound = Number(parsedMetrics.seconds_per_round || parsedMetrics.seconds || parsedMetrics.secunde || 0);
    const pauseSeconds = Number(parsedMetrics.pause_seconds || parsedMetrics.pauza || 0);
    const plannedMinutes = Number(parsedMetrics.duration_minutes || parsedMetrics.study_minutes || 0);
    const requiredSeconds = selectedCategoryName === 'sanatate'
      ? healthPlan.durationSeconds
      : plannedMinutes > 0
      ? plannedMinutes * 60
      : minutesPerRound > 0
      ? (rounds * minutesPerRound + Math.max(0, rounds - 1) * pauseMinutes) * 60
      : rounds * secondsPerRound + Math.max(0, rounds - 1) * pauseSeconds;
    if (requiredSeconds > 0 && (!startDate || !endDate)) {
      setSaveError('Setează intervalul subtaskului pentru a verifica dacă planul încape în timpul alocat.');
      return;
    }
    if (requiredSeconds > 0 && startDate && endDate) {
      const availableSeconds = Math.floor((endDate.getTime() - startDate.getTime()) / 1000);
      if (requiredSeconds > availableSeconds) {
        setSaveError(
          `Planul necesită ${Math.ceil(requiredSeconds)} secunde, iar intervalul subtaskului are ${availableSeconds}. Extinde intervalul sau scurtează exercițiile/pauzele.`
        );
        return;
      }
    }
    if (editingSubTaskKind === 'course') {
      const courseMinutes = (editingSubTaskDomainDetails?.courses || []).reduce((total, course) => {
        const days = Number(String(course.days || '').trim()) || 0;
        const hours = Number(String(course.hours || '').trim()) || 0;
        return total + days * 24 * 60 + hours * 60;
      }, 0);
      if (courseMinutes > 0) {
        if (!startDate || !endDate) {
          setSaveError('Setează intervalul subtaskului pentru a verifica dacă durata cursurilor încape în timpul alocat.');
          return;
        }
        const availableMinutes = (endDate.getTime() - startDate.getTime()) / 60000;
        if (courseMinutes > availableMinutes) {
          setSaveError(
            `Durata cursurilor (${Math.round(courseMinutes)} min) depășește intervalul subtaskului (${Math.round(availableMinutes)} min). Extinde intervalul sau scurtează durata cursurilor.`
          );
          return;
        }
      }
    }
    let subTaskDomainDetails = getVisibleSubTaskDomainDetails(
      selectedCategoryName,
      editingSubTaskDomainDetails,
    );
    if (selectedCategoryName === 'sanatate') {
      subTaskDomainDetails = { ...subTaskDomainDetails };
      if (isEditingMedication || !healthExercises.length) {
        delete subTaskDomainDetails.healthExercises;
      } else {
        subTaskDomainDetails.healthExercises = healthExercises;
      }
    }
    if (selectedCategoryName === 'concedii' || selectedCategoryName === 'calatorii') {
      const hotels = editingTravelHotels
        .map((hotel) => {
          const pricePerNight = hotel.pricePerNight.trim()
            ? Number(hotel.pricePerNight.replace(',', '.'))
            : null;
          const nights = hotel.nights.trim()
            ? Number(hotel.nights)
            : null;
          return {
            name: hotel.name.trim(),
            location: (hotel.location || '').trim(),
            address: hotel.address.trim(),
            pricePerNight,
            nights,
            totalCost: pricePerNight != null && nights != null
              ? pricePerNight * nights
              : null,
            rating: hotel.rating.trim() ? Number(hotel.rating) : null,
          };
        })
        .filter((hotel) => hotel.name);
      subTaskDomainDetails = {
        ...subTaskDomainDetails,
        hotels,
        hotelName: hotels.map((hotel) => hotel.name).join(', ') || subTaskDomainDetails.hotelName || '',
        plannedTotalCost: hotels.reduce((total, hotel) => total + (hotel.totalCost || 0), 0),
      };
    }
    if (selectedCategoryName === 'dezvoltarepersonala' || selectedCategoryName === 'studiu') {
      const books = editingStudyBooks
        .map((book) => ({
          title: book.title.trim(),
          totalPages: book.totalPages.trim() ? Number(book.totalPages) : null,
          pagesRead: book.pagesRead.trim() ? Number(book.pagesRead) : null,
          studyMinutes: book.studyMinutes.trim() ? Number(book.studyMinutes.replace(',', '.')) : null,
          price: book.isNewPurchase && book.price.trim() ? Number(book.price.replace(',', '.')) : null,
          isNewPurchase: book.isNewPurchase,
        }))
        .filter((book) => book.title);
      subTaskDomainDetails = {
        ...subTaskDomainDetails,
        books,
        bookTitle: books[0]?.title || subTaskDomainDetails.bookTitle || '',
        pagesRead: books.reduce((total, book) => total + (book.pagesRead || 0), 0),
        totalPages: books.reduce((total, book) => total + (book.totalPages || 0), 0),
        studyMinutes: books.reduce((total, book) => total + (book.studyMinutes || 0), 0),
      };
    }
    if (selectedCategoryName === 'cumparaturi') {
      const shoppingItems = [];
      for (const product of editingSubTaskShoppingItems) {
        const name = product.name.trim();
        const quantity = product.quantity.trim();
        const rawUnitPrice = product.unitPrice.trim();
        if (!name && !quantity && !rawUnitPrice) continue;
        const amount = Number(quantity.match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
        const unitPrice = Number(rawUnitPrice.replace(',', '.'));
        if (
          !name
          || !quantity
          || !Number.isFinite(amount)
          || amount <= 0
          || !rawUnitPrice
          || !Number.isFinite(unitPrice)
          || unitPrice < 0
        ) {
          setSaveError('Completează pentru fiecare produs numele, cantitatea și prețul pe unitate.');
          return;
        }
        shoppingItems.push({
          name,
          quantity,
          unitPrice,
          estimatedPrice: amount * unitPrice,
          bought: false,
        });
      }
      subTaskDomainDetails = {
        ...subTaskDomainDetails,
        shoppingItems,
        plannedTotalCost: shoppingItems.length
          ? shoppingItems.reduce((total, item) => total + item.estimatedPrice, 0)
          : null,
      };
    } else if (selectedCategoryName === 'aniversari' || selectedCategoryName === 'sarbatori') {
      const gifts = editingGifts
        .map((gift) => ({
          name: gift.name.trim(),
          store: gift.store.trim(),
          plannedPrice: gift.plannedPrice.trim()
            ? Number(gift.plannedPrice.replace(',', '.'))
            : null,
          actualPrice: gift.actualPrice.trim()
            ? Number(gift.actualPrice.replace(',', '.'))
            : null,
        }))
        .filter((gift) => gift.name);
      subTaskDomainDetails = {
        ...subTaskDomainDetails,
        gifts,
        giftName: gifts.map((gift) => gift.name).join(', ') || subTaskDomainDetails.giftName || '',
        giftStore: gifts.map((gift) => gift.store).filter(Boolean).join(', ') || subTaskDomainDetails.giftStore || '',
        giftPrice: gifts.reduce((total, gift) => total + (gift.plannedPrice || 0), 0),
      };
    }
    const overlapCandidates = [
      ...subTasks.filter((item) => typeof item !== 'string'),
      ...(tasks || []).filter((task) => task.id !== existingTask?.id)
        .flatMap((task) => (task.subTasks || []).filter((item) => typeof item !== 'string')),
    ].filter((item) => item.id !== editingSubTaskId && item.startsAt && item.endsAt);
    const overlappingSubTasks = startDate && endDate
      ? overlapCandidates.filter((item) => {
        const otherStart = getTaskDate(item.startsAt);
        const otherEnd = getTaskDate(item.endsAt);
        return otherStart && otherEnd && startDate < otherEnd && endDate > otherStart;
      })
      : [];
    if (overlappingSubTasks.length) {
      const names = [...new Set(overlappingSubTasks.map((item) => `„${item.title}”`))].join(', ');
      const message = `Intervalul subtaskului se suprapune cu ${names}. Poți continua, dar activitățile se vor desfășura în același timp.`;
      let confirmed = false;
      if (Platform.OS === 'web') {
        confirmed = window.confirm(`⚠️ Suprapunere detectată\n\n${message}`);
      } else {
        confirmed = await new Promise((resolve) => {
          Alert.alert('⚠️ Suprapunere detectată', message, [
            { text: 'Nu', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Da, continuă', onPress: () => resolve(true) },
          ]);
        });
      }
      if (!confirmed) return;
    }
    setSubTasks((current) => {
      const currentItem = current.find((item) =>
        typeof item !== 'string' && item.id === editingSubTaskId,
      );
      const seriesId = currentItem?.recurrenceSeriesId || currentItem?.id;
      return current.map((item) => {
        if (typeof item === 'string') return item;
        if (item.id === editingSubTaskId) {
          return {
          ...item,
          title,
          kind: isEditingMedication ? 'medication' : (editingSubTaskKind || 'standard'),
          startsAt: startDate ? startDate.toISOString() : null,
          endsAt: endDate ? endDate.toISOString() : null,
          recurrence: editingSubTaskRecurrence,
          recurrenceDates: editingSubTaskRecurrence === 'selected_dates'
            ? editingSubTaskRecurrenceDates
            : [],
          recurrenceAnchorAt: item.recurrenceAnchorAt || (startDate ? startDate.toISOString() : null),
          recurrenceIndex: item.recurrenceIndex || 0,
          recurrenceSeriesId: item.recurrenceSeriesId || item.id,
          details: editingSubTaskDetails.trim(),
          domainDetails: subTaskDomainDetails,
          repeatWithTask: editingSubTaskRepeatsWithTask,
          trackingMetrics,
          metricValues: parsedMetrics,
          ...(isEditingMedication
            ? {
              medication: { medications: medicationPlans },
            }
            : { medication: null }),
          };
        }
        if (editingSubTaskRecurrence === 'none'
          && (item.recurrenceSeriesId || item.id) === seriesId) {
          return { ...item, recurrence: 'none', recurrenceDates: [] };
        }
        return item;
      });
    });
    setEditingSubTaskId(null);
  };

  const deleteSubTask = (subTaskId) => {
    setSubTasks((current) => current.filter((item) => item.id !== subTaskId));
    if (editingSubTaskId === subTaskId) setEditingSubTaskId(null);
  };

  const repeatSubTask = (item) => {
    if (!item.startsAt || !item.endsAt) {
      setSaveError('Setează începutul și sfârșitul subtaskului înainte de repetare.');
      return;
    }
    if (!item.recurrence || item.recurrence === 'none') {
      setSaveError('Alege mai întâi frecvența de repetare a subtaskului.');
      return;
    }
    const seriesId = item.recurrenceSeriesId || item.id;
    const series = subTasks.filter((subTask) =>
      typeof subTask !== 'string'
        && (subTask.recurrenceSeriesId || subTask.id) === seriesId,
    );
    const latest = series.reduce((last, subTask) =>
      Number(subTask.recurrenceIndex || 0) > Number(last.recurrenceIndex || 0)
        ? subTask
        : last,
    item);
    const nextOccurrence = createNextSubTaskOccurrence(latest);
    if (!nextOccurrence) {
      setSaveError('Nu mai există date selectate pentru repetarea acestui subtask.');
      return;
    }
    setSubTasks((current) => [...current, { ...nextOccurrence, recurrenceSeriesId: seriesId }]);
  };

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setSaveError("Permite accesul la galerie pentru a atașa o poză.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.75,
    });
    if (!result.canceled) {
      const nextAttachments = await Promise.all(result.assets.map(async (asset) => {
        const attachment = {
          id: generateId(),
          type: 'image',
          name: asset.fileName || 'Poza',
          uri: asset.uri,
          mimeType: asset.mimeType || 'image/jpeg',
        };
        try {
          return await uploadTaskAttachment(attachment);
        } catch (error) {
          setSaveError(error.message || 'Poza nu a putut fi urcată în cloud.');
          return attachment;
        }
      }));
      setAttachments((current) => [...current, ...nextAttachments]);
    }
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/json'],
      copyToCacheDirectory: true,
      multiple: true,
    });
    if (!result.canceled) {
      const nextAttachments = await Promise.all(result.assets.map(async (asset) => {
        const attachment = {
          id: generateId(),
          type: 'document',
          name: asset.name,
          uri: asset.uri,
          mimeType: asset.mimeType,
          size: asset.size,
        };
        try {
          return await uploadTaskAttachment(attachment);
        } catch (error) {
          setSaveError(error.message || 'Fișierul nu a putut fi urcat în cloud.');
          return attachment;
        }
      }));
      setAttachments((current) => [...current, ...nextAttachments]);
    }
  };

  const renderSubTaskDomainTextField = (key, label, placeholder, options = {}) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={options.multiline ? [styles.input, styles.textArea] : styles.input}
        value={String(editingSubTaskDomainDetails[key] ?? '')}
        onChangeText={(value) => {
          if (options.numeric && !/^\d*(?:[.,]\d{0,2})?$/.test(value)) return;
          updateSubTaskDomainDetails(key, value);
        }}
        placeholder={placeholder}
        keyboardType={options.numeric ? 'decimal-pad' : 'default'}
        multiline={Boolean(options.multiline)}
        textAlignVertical={options.multiline ? 'top' : 'auto'}
        maxLength={options.multiline ? 1000 : 200}
        accessibilityLabel={label}
      />
    </View>
  );

  const renderField = (field) => {
    switch (field.id) {
      case "title":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
            <TextInput
              style={[styles.input, errors.title && styles.inputError]}
              placeholder="Titlul activității"
              value={title}
              onChangeText={(value) => { setTitle(value); setSaveError(""); }}
              maxLength={100}
              accessibilityLabel={field.label}
            />
            {errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
          </View>
        );
      case "description":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Adaugă detalii despre task..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              maxLength={500}
              accessibilityLabel={field.label}
            />
          </View>
        );
      case "priority":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={[
                    styles.priorityChip,
                    priority === item.key && {
                      backgroundColor: item.color,
                      borderColor: item.color,
                    },
                  ]}
                  onPress={() => setPriority(item.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: priority === item.key }}
                >
                  <Text style={styles.priorityIcon}>{item.icon}</Text>
                  <Text
                    style={[
                      styles.priorityLabel,
                      priority === item.key && { color: "#fff" },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {selectedCategoryName === 'buget' ? (
              <View style={styles.field}>
                <Text style={styles.label}>Bugetul perioadei</Text>
                <TextInput
                  style={styles.input}
                  value={budgetAmount}
                  onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setBudgetAmount(value)}
                  keyboardType="decimal-pad"
                  placeholder="Suma alocată (lei)"
                  accessibilityLabel="Suma bugetată"
                />
                <View style={styles.shoppingItemRow}>
                  <TextInput
                    style={[styles.input, styles.shoppingItemInput]}
                    value={budgetStart}
                    onChangeText={setBudgetStart}
                    placeholder="AAAA-LL-ZZ"
                    keyboardType="numbers-and-punctuation"
                    accessibilityLabel="Data de început a bugetului"
                  />
                  <TextInput
                    style={[styles.input, styles.shoppingItemInput]}
                    value={budgetEnd}
                    onChangeText={setBudgetEnd}
                    placeholder="AAAA-LL-ZZ"
                    keyboardType="numbers-and-punctuation"
                    accessibilityLabel="Data de sfârșit a bugetului"
                  />
                </View>
              </View>
            ) : null}
          </View>
        );
      case "category":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <View style={styles.categoryRow}>
              <TouchableOpacity
                style={[styles.categoryChip, !categoryId && styles.categoryActive]}
                onPress={() => setCategoryId(null)}
                accessibilityRole="button"
              >
                <Text style={[styles.categoryText, !categoryId && styles.categoryTextActive]}>
                  Niciuna
                </Text>
              </TouchableOpacity>
              {categoryOptions.map((category) => (
                <TouchableOpacity
                  key={category.id}
                  style={[
                    styles.categoryChip,
                    categoryId === category.id && {
                      backgroundColor: category.color,
                      borderColor: category.color,
                    },
                  ]}
                  onPress={() => setCategoryId(category.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: categoryId === category.id }}
                >
                  <Text style={styles.categoryIcon}>{category.icon}</Text>
                  <Text
                    style={[
                      styles.categoryText,
                      categoryId === category.id && styles.categoryTextActive,
                    ]}
                  >
                    {category.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      case "dueDate":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            {Platform.OS === 'web' ? (
              // Pe web folosim input HTML type=date cu picker nativ din browser
              <View style={styles.dateRow}>
                <View style={[styles.dateBtn, { flex: 1 }]}>
                  <Text style={styles.dateIcon}>📅</Text>
                  <input
                    type="date"
                    value={dueDate ? dueDate.toISOString().substring(0, 10) : ''}
                    min={new Date().toISOString().substring(0, 10)}
                    onChange={(e) => {
                      if (!e.target.value) { setDueDate(null); return; }
                      const d = new Date(e.target.value);
                      if (!isNaN(d.getTime())) {
                        d.setHours(12, 0, 0, 0);
                        setDueDate(d);
                      }
                    }}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      fontSize: 15,
                      color: dueDate ? '#2C3E6B' : '#9BA8C0',
                      backgroundColor: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </View>
                {dueDate && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setDueDate(null)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              // Pe Android/iOS folosim DateTimePicker nativ
              <View style={styles.dateRow}>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => setShowDatePicker(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Alege data scadentă"
                >
                  <Text style={styles.dateIcon}>📅</Text>
                  <Text style={dueDate ? styles.dateBtnText : styles.datePlaceholder}>
                    {dueDate ? formatDateDisplay(dueDate) : "Alege o dată..."}
                  </Text>
                </TouchableOpacity>
                {dueDate && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setDueDate(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Șterge data scadentă"
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            {showDatePicker && Platform.OS !== 'web' && (
              <DateTimePicker
                value={dueDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "default"}
                onChange={onDateChange}
                minimumDate={new Date()}
              />
            )}
            {showDatePicker && Platform.OS === "ios" && (
              <TouchableOpacity
                style={styles.dateConfirmBtn}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={styles.dateConfirmText}>Confirmă data</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.helperText}>
              Termenul-limită stabilește întârzierea: taskul devine întârziat după această zi dacă nu este finalizat. Primești automat un reminder local la 18:00 în ziua termenului dacă ai selectat notificarea pe dispozitiv/vibrația, ai permis notificările, iar ora nu a trecut.
            </Text>
          </View>
        );
      case "startsAt":
      case "endsAt": {
        const isStart = field.id === 'startsAt';
        const value = isStart ? startsAt : endsAt;
        const setValue = isStart ? setStartsAt : setEndsAt;
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            {Platform.OS === 'web' ? (
              <View style={styles.dateRow}>
                <View style={[styles.dateBtn, { flex: 1 }]}>
                  <Text style={styles.dateIcon}>{isStart ? '▶️' : '⏹️'}</Text>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeValue(value)}
                    min={isStart ? toLocalDateTimeValue(getStartOfToday()) : undefined}
                    onChange={(event) => {
                      const nextValue = event.target.value ? getTaskDate(event.target.value) : null;
                      setValue(nextValue);
                      setSaveError('');
                    }}
                    aria-label={field.label}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      fontSize: 15,
                      color: value ? '#2C3E6B' : '#9BA8C0',
                      backgroundColor: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </View>
                {value && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setValue(null)}
                    accessibilityRole="button"
                    accessibilityLabel={`Șterge ${field.label.toLowerCase()}`}
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.dateTimeControls}>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => openSchedulePicker(field.id, 'date')}
                  accessibilityRole="button"
                  accessibilityLabel={`Alege data pentru ${field.label.toLowerCase()}`}
                >
                  <Text style={styles.dateIcon}>📅</Text>
                  <Text style={value ? styles.dateBtnText : styles.datePlaceholder}>
                    {value ? formatDateDisplay(value) : 'Alege data'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => openSchedulePicker(field.id, 'time')}
                  accessibilityRole="button"
                  accessibilityLabel={`Alege ora pentru ${field.label.toLowerCase()}`}
                >
                  <Text style={styles.dateIcon}>🕐</Text>
                  <Text style={value ? styles.dateBtnText : styles.datePlaceholder}>
                    {value ? formatTimeDisplay(value) : 'Alege ora'}
                  </Text>
                </TouchableOpacity>
                {value && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setValue(null)}
                    accessibilityRole="button"
                    accessibilityLabel={`Șterge ${field.label.toLowerCase()}`}
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            <Text style={styles.helperText}>
              {isStart
                ? 'Alege data și ora la care începe activitatea.'
                : 'Aceasta este ora până la care ar trebui să se termine activitatea. Depășirea ei nu marchează taskul ca întârziat; acest lucru îl face termenul-limită.'}
            </Text>
            {errors.schedule ? <Text style={styles.errorText}>{errors.schedule}</Text> : null}
          </View>
        );
      }
      case "reminder":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <Text style={styles.reminderOptionLabel}>Modalitate notificare</Text>
            <View style={styles.reminderTimeRow}>
              {[
                { key: 'device', label: '🔔 Telefon/Tabletă' },
                { key: 'email', label: '📧 Email' },
                { key: 'sms', label: '📱 SMS' },
              ].map((opt) => {
                const isActive = (notificationMethods || []).includes(opt.key);
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[styles.reminderTimeChip, isActive && styles.reminderTimeChipActive]}
                    onPress={() => {
                      const current = notificationMethods || [];
                      const updated = current.includes(opt.key)
                        ? current.filter((m) => m !== opt.key)
                        : [...current, opt.key];
                      setNotificationMethods(updated);
                      setSaveError('');
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isActive }}
                    accessibilityLabel={opt.label}
                  >
                    <Text style={[styles.reminderTimeText, isActive && styles.reminderTimeTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.helperText}>
              {notificationMethods.length === 0
                ? 'Nicio modalitate selectată — nu vei primi nicio notificare pentru acest task.'
                : 'Poți selecta mai multe modalități (apasă din nou ca să deselectezi). Email și SMS necesită date de contact configurate în profil.'}
            </Text>

            {notificationMethods.length > 0 ? (
              <>
                <Text style={[styles.reminderOptionLabel, { marginTop: 10 }]}>Tip reminder</Text>
                <View style={styles.reminderTimeRow}>
                  {[
                    { key: 'none', label: '🔕 Fără reminder' },
                    { key: 'daily', label: '🔁 Zilnic' },
                    { key: 'offset', label: '⏳ Personalizat' },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.reminderTimeChip, reminderMode === opt.key && styles.reminderTimeChipActive]}
                      onPress={() => {
                        setReminderMode(opt.key);
                        setSaveError('');
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: reminderMode === opt.key }}
                      accessibilityLabel={opt.label}
                    >
                      <Text style={[styles.reminderTimeText, reminderMode === opt.key && styles.reminderTimeTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {reminderMode === 'daily' ? (
                  <>
                    <Text style={styles.reminderOptionLabel}>Ora la care vrei să fii notificat zilnic</Text>
                    {Platform.OS === 'web' ? (
                      <input
                        type="time"
                        value={dailyReminderTime}
                        onChange={(event) => {
                          setDailyReminderTime(event.target.value || '18:00');
                          setSaveError('');
                        }}
                        aria-label="Ora reminderului zilnic"
                        style={{
                          width: '100%',
                          border: '1px solid #D0D8F0',
                          borderRadius: 12,
                          padding: '12px',
                          fontSize: 15,
                          color: '#2C3E6B',
                          backgroundColor: '#fff',
                        }}
                      />
                    ) : (
                      <TextInput
                        style={styles.input}
                        value={dailyReminderTime}
                        onChangeText={(value) => setDailyReminderTime(value)}
                        placeholder="HH:MM"
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                        accessibilityLabel="Ora reminderului zilnic"
                      />
                    )}
                    <Text style={styles.helperText}>
                      {startsAt || dueDate
                        ? `Reminder activ ${startsAt ? `de la ${formatDateDisplay(startsAt)}` : 'de azi'} ${dueDate ? `până la ${formatDateDisplay(dueDate)}` : 'timp de 30 de zile'}, în fiecare zi la ora ${dailyReminderTime}${taskRecurrence !== 'none' ? ', la fiecare apariție a seriei' : ''}.`
                        : 'Taskul nu are date setate. Alege mai jos perioada personalizată a reminderului.'}
                    </Text>
                    {(!startsAt && !dueDate) ? (
                      <>
                        <Text style={styles.reminderOptionLabel}>Perioadă reminder (de la / până la)</Text>
                        {Platform.OS === 'web' ? (
                          <View style={styles.dateTimeControls}>
                            <input
                              type="date"
                              value={getLocalDateValue(reminderWindowStart)}
                              onChange={(event) => {
                                setReminderWindowStart(event.target.value ? getTaskDate(event.target.value) : null);
                                setSaveError('');
                              }}
                              aria-label="Început perioadă reminder"
                              style={{ flex: 1, border: '1px solid #D0D8F0', borderRadius: 12, padding: '10px', fontSize: 15, color: '#2C3E6B', backgroundColor: '#fff' }}
                            />
                            <input
                              type="date"
                              value={getLocalDateValue(reminderWindowEnd)}
                              onChange={(event) => {
                                setReminderWindowEnd(event.target.value ? getTaskDate(event.target.value) : null);
                                setSaveError('');
                              }}
                              aria-label="Sfârșit perioadă reminder"
                              style={{ flex: 1, border: '1px solid #D0D8F0', borderRadius: 12, padding: '10px', fontSize: 15, color: '#2C3E6B', backgroundColor: '#fff' }}
                            />
                          </View>
                        ) : (
                          <View style={styles.dateTimeControls}>
                            <TouchableOpacity
                              style={styles.dateBtn}
                              onPress={() => setSchedulePicker({ field: 'reminderWindowStart', mode: 'date' })}
                            >
                              <Text style={styles.dateBtnText}>
                                {reminderWindowStart ? `De la ${formatDateDisplay(reminderWindowStart)}` : 'De la'}
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.dateBtn}
                              onPress={() => setSchedulePicker({ field: 'reminderWindowEnd', mode: 'date' })}
                            >
                              <Text style={styles.dateBtnText}>
                                {reminderWindowEnd ? `Până la ${formatDateDisplay(reminderWindowEnd)}` : 'Până la'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                        {(reminderWindowStart || reminderWindowEnd) ? (
                          <TouchableOpacity
                            style={styles.dateClearBtn}
                            onPress={() => {
                              setReminderWindowStart(null);
                              setReminderWindowEnd(null);
                            }}
                          >
                            <Text style={styles.dateClearText}>✕ Șterge perioada</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}

                {reminderMode === 'offset' ? (
                  <>
                    <Text style={styles.reminderOptionLabel}>Cu cât timp înainte</Text>
                    <View style={styles.reminderTimeRow}>
                      <TextInput
                        style={[styles.input, { width: 100, marginRight: 8 }]}
                        value={reminderOffsetAmount}
                        onChangeText={(value) => {
                          setReminderOffsetAmount(value);
                          setSaveError('');
                        }}
                        placeholder="7"
                        keyboardType="number-pad"
                        maxLength={3}
                        accessibilityLabel="Numărul de zile/luni/ani înainte"
                      />
                      {[
                        { key: 'days', label: 'Zile' },
                        { key: 'weeks', label: 'Săptămâni' },
                        { key: 'months', label: 'Luni' },
                        { key: 'years', label: 'Ani' },
                      ].map((opt) => (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.reminderTimeChip, reminderOffsetUnit === opt.key && styles.reminderTimeChipActive]}
                          onPress={() => {
                            setReminderOffsetUnit(opt.key);
                            setSaveError('');
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: reminderOffsetUnit === opt.key }}
                        >
                          <Text style={[styles.reminderTimeText, reminderOffsetUnit === opt.key && styles.reminderTimeTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={styles.reminderOptionLabel}>Față de</Text>
                    <View style={styles.reminderTimeRow}>
                      {[
                        { key: 'start', label: 'Începutul taskului' },
                        { key: 'end', label: 'Termenul taskului' },
                      ].map((opt) => (
                        <TouchableOpacity
                          key={opt.key}
                          style={[styles.reminderTimeChip, reminderOffsetAnchor === opt.key && styles.reminderTimeChipActive]}
                          onPress={() => {
                            setReminderOffsetAnchor(opt.key);
                            setSaveError('');
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: reminderOffsetAnchor === opt.key }}
                        >
                          <Text style={[styles.reminderTimeText, reminderOffsetAnchor === opt.key && styles.reminderTimeTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={styles.reminderOptionLabel}>Ora notificării</Text>
                    {Platform.OS === 'web' ? (
                      <input
                        type="time"
                        value={reminderOffsetTime}
                        onChange={(event) => {
                          setReminderOffsetTime(event.target.value || '09:00');
                          setSaveError('');
                        }}
                        aria-label="Ora reminderului personalizat"
                        style={{
                          width: '100%',
                          border: '1px solid #D0D8F0',
                          borderRadius: 12,
                          padding: '12px',
                          fontSize: 15,
                          color: '#2C3E6B',
                          backgroundColor: '#fff',
                        }}
                      />
                    ) : (
                      <TextInput
                        style={styles.input}
                        value={reminderOffsetTime}
                        onChangeText={(value) => setReminderOffsetTime(value)}
                        placeholder="HH:MM"
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                        accessibilityLabel="Ora reminderului personalizat"
                      />
                    )}
                    <Text style={styles.helperText}>
                      {(() => {
                        const amount = Number(String(reminderOffsetAmount).replace(',', '.'));
                        const unitLabels = { days: 'zile', weeks: 'săptămâni', months: 'luni', years: 'ani' };
                        const anchorLabel = reminderOffsetAnchor === 'end' ? 'termenul' : 'începutul';
                        if (!(amount > 0)) {
                          return 'Exemplu: 7 zile înainte de început → primești reminder cu o săptămână mai devreme.';
                        }
                        const base = reminderOffsetAnchor === 'end'
                          ? (dueDate || endsAt)
                          : (startsAt || dueDate);
                        const recurrenceNote = taskRecurrence !== 'none'
                          ? ', la fiecare apariție a seriei'
                          : '';
                        if (!base) {
                          return `Vei fi notificat cu ${amount} ${unitLabels[reminderOffsetUnit]} înainte de ${anchorLabel}${recurrenceNote}. Adaugă un început sau un termen pentru a vedea data exactă.`;
                        }
                        const d = new Date(base);
                        if (reminderOffsetUnit === 'days') d.setDate(d.getDate() - amount);
                        else if (reminderOffsetUnit === 'weeks') d.setDate(d.getDate() - 7 * amount);
                        else if (reminderOffsetUnit === 'months') {
                          const day = d.getDate();
                          d.setDate(1);
                          d.setMonth(d.getMonth() - amount);
                          const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
                          d.setDate(Math.min(day, last));
                        } else if (reminderOffsetUnit === 'years') {
                          const month = d.getMonth();
                          const day = d.getDate();
                          d.setDate(1);
                          d.setFullYear(d.getFullYear() - amount);
                          d.setMonth(month);
                          const last = new Date(d.getFullYear(), month + 1, 0).getDate();
                          d.setDate(Math.min(day, last));
                        }
                        return `Reminder automat pe ${d.toLocaleDateString('ro-RO')} la ora ${reminderOffsetTime} — cu ${amount} ${unitLabels[reminderOffsetUnit]} înainte de ${anchorLabel}${recurrenceNote}.`;
                      })()}
                    </Text>
                  </>
                ) : null}
              </>
            ) : null}

            <Text style={[styles.reminderOptionLabel, { marginTop: 10 }]}>Data și ora exactă (opțional)</Text>
            {Platform.OS === 'web' ? (
              <input
                type="datetime-local"
                value={toLocalDateTimeValue(reminderAt)}
                onChange={(event) => {
                  setReminderAt(event.target.value ? getTaskDate(event.target.value) : null);
                  setSaveError('');
                }}
                aria-label="Data și ora exactă pentru notificare"
                style={{
                  width: '100%',
                  border: '1px solid #D0D8F0',
                  borderRadius: 12,
                  padding: '12px',
                  fontSize: 15,
                  color: '#2C3E6B',
                  backgroundColor: '#fff',
                }}
              />
            ) : (
              <View style={styles.dateTimeControls}>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => setSchedulePicker({ field: 'reminderAt', mode: 'datetime' })}
                >
                  <Text style={styles.dateBtnText}>
                    {reminderAt
                      ? `${formatDateDisplay(reminderAt)} · ${formatTimeDisplay(reminderAt)}`
                      : 'Alege data și ora'}
                  </Text>
                </TouchableOpacity>
                {reminderAt ? (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setReminderAt(null)}
                    accessibilityLabel="Șterge notificarea programată"
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
            {errors.reminder ? <Text style={styles.errorText}>{errors.reminder}</Text> : null}
            <Text style={styles.reminderRecurrenceNote}>
              {reminderAt
                ? `Notificarea este programată pentru ${reminderAt.toLocaleString('ro-RO')}.`
                : 'Alege momentul exact; notificarea nu se trimite înainte.'}
            </Text>
          </View>
        );
      default:
        return null;
    }
  };

  const runHotelSearch = useCallback(async (rawQuery) => {
    const query = String(rawQuery || '').trim();
    if (query.length < 3) {
      setHotelSearchError('Scrie cel puțin 3 caractere (oraș sau nume de hotel).');
      setHotelSearchResults([]);
      return;
    }
    setHotelSearching(true);
    setHotelSearchError('');
    try {
      const results = await searchHotels(query);
      setHotelSearchResults(results);
      if (!results.length) {
        setHotelSearchError('Nu am găsit hoteluri în această locație. Încearcă altă destinație.');
      }
    } catch (error) {
      setHotelSearchResults([]);
      setHotelSearchError(error.message || 'Căutarea hotelurilor a eșuat.');
    } finally {
      setHotelSearching(false);
    }
  }, []);

  const handleSearchHotels = () => runHotelSearch(hotelSearchQuery);

  // Numărul de nopți dedus din perioada selectată (început/sfârșit subtask sau perioada taskului).
  const getTripNights = () => {
    const start = editingSubTaskStart ? getTaskDate(editingSubTaskStart) : (startsAt || null);
    const end = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : (endsAt || dueDate || null);
    if (start && end) {
      const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
      return nights > 0 ? nights : 1;
    }
    return 0;
  };

  // Destinația + bugetul completate în planificarea călătoriei, folosite pentru căutarea țintită.
  const travelDestination = String(editingSubTaskDomainDetails.location ?? '').trim();
  const isTravelCategory = selectedCategoryName === 'concedii' || selectedCategoryName === 'calatorii';
  const tripNights = getTripNights();
  const travelBudget = Number(String(editingSubTaskDomainDetails.allocatedBudget ?? '').replace(',', '.')) || 0;
  const travelBudgetPerNight = travelBudget > 0 && tripNights > 0 ? travelBudget / tripNights : 0;

  // Nopțile deja alocate hotelurilor din circuit (opțional, excluzând un hotel anume în timpul editării).
  const getAllocatedNights = (excludeIndex = -1) =>
    editingTravelHotels.reduce(
      (sum, hotel, index) => (index === excludeIndex ? sum : sum + (Number(hotel.nights) || 0)),
      0,
    );

  // Nopțile rămase nealocate din perioada subtask-ului (0 dacă perioada nu e setată).
  const getRemainingNights = (excludeIndex = -1) =>
    tripNights > 0 ? Math.max(0, tripNights - getAllocatedNights(excludeIndex)) : 0;

  // Căutare automată a hotelurilor imediat după completarea destinației.
  useEffect(() => {
    if (!editingSubTaskId || !isTravelCategory) return undefined;
    const query = travelDestination;
    const timer = setTimeout(() => {
      if (query.length < 3) {
        setHotelSearchResults([]);
        setHotelSearchError('');
        return;
      }
      setHotelSearchQuery(query);
      runHotelSearch(query);
    }, 800);
    return () => clearTimeout(timer);
  }, [travelDestination, isTravelCategory, editingSubTaskId, runHotelSearch]);

  // Adaugă un hotel în circuitul de călătorie, cu datele deja setate (nopți rămase din perioadă, preț estimat din buget).
  const addTravelHotel = (hotel = {}) => {
    setEditingTravelHotels((current) => {
      const allocated = current.reduce((sum, item) => sum + (Number(item.nights) || 0), 0);
      const nightsLeft = tripNights > 0 ? Math.max(0, tripNights - allocated) : 0;
      return [
        ...current,
        {
          name: hotel.name || '',
          location: hotel.location || travelDestination,
          address: hotel.address || '',
          pricePerNight: hotel.pricePerNight
            || (travelBudgetPerNight > 0 ? travelBudgetPerNight.toFixed(2) : ''),
          nights: hotel.nights || (nightsLeft > 0 ? String(nightsLeft) : ''),
          rating: hotel.rating || '',
        },
      ];
    });
  };

  // Locația căutată în caseta de căutare (ex: Mamaia). Când apeși o sugestie, hotelul preia această locație.
  const applyHotelSuggestion = (result) => {
    addTravelHotel({
      name: result.name,
      address: result.address,
      location: hotelSearchQuery.trim() || travelDestination,
    });
    setHotelSearchResults([]);
    setHotelSearchError('');
  };

  // Perioada selectată la subtask (check-in / check-out), folosită la rezervare.
  const tripStartDate = editingSubTaskStart ? getTaskDate(editingSubTaskStart) : (startsAt || null);
  const tripEndDate = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : (endsAt || dueDate || null);

  const openExternalUrl = (url) => {
    if (!url) return;
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    Linking.openURL(url).catch(() => {
      Alert.alert('Nu am putut deschide linkul', 'Verifică dacă ai un browser instalat.');
    });
  };

  // Apăsarea unei sugestii NU completează automat câmpurile: deschide site-ul de
  // rezervare (Booking/Trivago) cu hotelul și perioada selectată, apoi extinde
  // cardul cu confirmarea Da / Nu.
  const handleHotelSuggestionPress = (result) => {
    const [booking] = buildHotelBookingLinks(result, tripStartDate, tripEndDate);
    openExternalUrl(booking?.url);
    setPendingHotel(result);
  };

  const confirmHotelSuggestion = () => {
    if (!pendingHotel) return;
    applyHotelSuggestion(pendingHotel);
    setPendingHotel(null);
  };

  const dismissHotelSuggestion = () => {
    setPendingHotel(null);
  };

  // Locațiile distincte din circuit (în ordinea adăugării), afișate ca traseu.
  const travelLocations = [
    ...new Set(editingTravelHotels.map((hotel) => String(hotel.location || '').trim()).filter(Boolean)),
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.screenTitle}>
          {isEdit ? "Editare task" : "Task nou"}
        </Text>
        {schemaLoadError ? <Text style={styles.saveError}>{schemaLoadError}</Text> : null}

        {configuredFields.map((field) => (
          <React.Fragment key={field.id}>{renderField(field)}</React.Fragment>
        ))}

        <View style={styles.field}>
          <Text style={styles.label}>Repetarea task-ului</Text>
          <Text style={styles.helperText}>
            Repetarea nu se oprește la sfârșitul activității. O poți opri ulterior editând taskul și selectând „O singură dată”.
          </Text>
          <View style={styles.categoryRow}>
            {[
              { key: 'none', label: 'O singură dată' },
              { key: 'daily', label: 'Zilnic' },
              { key: 'selected_dates', label: 'La interval' },
              { key: 'weekly', label: 'Săptămânal' },
              { key: 'monthly', label: 'Lunar' },
              { key: 'yearly', label: 'Anual' },
            ].map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.scopeChip,
                  taskRecurrence === option.key && styles.scopeChipActive,
                ]}
                onPress={() => changeTaskRecurrence(option.key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: taskRecurrence === option.key }}
              >
                <Text style={[
                  styles.scopeChipText,
                  taskRecurrence === option.key && styles.scopeChipTextActive,
                ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {taskRecurrence === 'selected_dates' ? (
            <View style={styles.recurrenceControl}>
              <Text style={styles.recurrenceControlLabel}>Alege datele exacte din calendar</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  min={taskRecurrenceAnchor
                    ? getLocalDateValue(new Date(taskRecurrenceAnchor.getTime() + 86400000))
                    : undefined}
                  onChange={(event) => {
                    if (event.target.value) {
                      setTaskRecurrenceDates((current) =>
                        current.includes(event.target.value)
                          ? current
                          : [...current, event.target.value].sort(),
                      );
                    }
                  }}
                  aria-label="Adaugă o dată exactă pentru repetarea taskului"
                  style={{
                    width: '100%',
                    border: '1px solid #D0D8F0',
                    borderRadius: 12,
                    padding: 12,
                    fontSize: 15,
                    color: '#2C3E6B',
                    backgroundColor: '#fff',
                    marginTop: 8,
                  }}
                />
              ) : (
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => setSchedulePicker({ field: 'recurrenceDate', mode: 'date' })}
                  accessibilityLabel="Adaugă o dată exactă pentru repetarea taskului"
                >
                  <Text style={styles.dateBtnText}>＋ Alege o dată din calendar</Text>
                </TouchableOpacity>
              )}
              {taskRecurrenceDates.map((date) => (
                <View key={date} style={styles.dateTimeControls}>
                  <Text style={styles.dateBtnText}>
                    {getDateOnly(date)?.toLocaleDateString('ro-RO') || date}
                  </Text>
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setTaskRecurrenceDates((current) => current.filter((value) => value !== date))}
                    accessibilityLabel={`Elimină data ${date}`}
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={styles.helperText}>
                Taskul reapare numai în datele selectate. Adaugă date suplimentare oricând editezi taskul.
              </Text>
            </View>
          ) : null}
          {taskRecurrence !== 'none' ? (
            <Text style={styles.helperText}>
              Zilnic = în fiecare zi; săptămânal = la 7 zile; lunar = în aceeași zi a lunii; anual = în aceeași zi și lună. Aceste recurențe continuă până le oprești manual.
            </Text>
          ) : null}
          {errors.recurrence ? <Text style={styles.errorText}>{errors.recurrence}</Text> : null}
        </View>

        {schedulePicker && Platform.OS !== 'web' && (
          <>
            <DateTimePicker
              value={
                (schedulePicker.field === 'startsAt'
                  ? startsAt
                  : schedulePicker.field === 'reminderAt'
                  ? reminderAt
                  : schedulePicker.field === 'reminderWindowStart'
                  ? reminderWindowStart
                  : schedulePicker.field === 'reminderWindowEnd'
                  ? reminderWindowEnd
                  : schedulePicker.field === 'recurrenceDate'
                  ? new Date()
                  : schedulePicker.field === 'subTaskRecurrenceDate'
                  ? new Date()
                  : schedulePicker.field === 'subTaskStart'
                  ? getTaskDate(editingSubTaskStart)
                  : schedulePicker.field === 'subTaskEnd'
                  ? getTaskDate(editingSubTaskEnd)
                  : endsAt) || new Date()
              }
              mode={schedulePicker.field === 'reminderAt' ? 'datetime' : schedulePicker.mode}
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minimumDate={(() => {
                // Data de început nu poate fi în trecut; subtaskurile nu pot începe
                // înainte de începutul taskului, iar sfârșitul nu poate precede începutul.
                switch (schedulePicker.field) {
                  case 'startsAt':
                    return getStartOfToday();
                  case 'endsAt':
                  case 'subTaskStart':
                    return startsAt || getStartOfToday();
                  case 'subTaskEnd':
                    return getTaskDate(editingSubTaskStart) || startsAt || getStartOfToday();
                  default:
                    return undefined;
                }
              })()}
              maximumDate={
                // Subtaskul (și finalul taskului) nu pot depăși sfârșitul taskului principal.
                (schedulePicker.field === 'subTaskStart' || schedulePicker.field === 'subTaskEnd')
                  ? (endsAt || undefined)
                  : schedulePicker.field === 'startsAt'
                  ? (endsAt || undefined)
                  : undefined
              }
              onChange={onSchedulePickerChange}
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={styles.dateConfirmBtn}
                onPress={() => setSchedulePicker(null)}
              >
                <Text style={styles.dateConfirmText}>Confirmă</Text>
              </TouchableOpacity>
            )}
          </>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Subtask-uri / activități din cadrul taskului</Text>
          {!!subTaskPresets.length && (
            <>
              <Text style={styles.helperText}>
                Activități uzuale pentru {categoryOptions.find((item) => item.id === categoryId)?.name}. Le poți personaliza sau adăuga și altele.
              </Text>
              <View style={styles.categoryRow}>
                {subTaskPresets.map((preset) => (
                  <TouchableOpacity
                    key={preset.title}
                    style={styles.scopeChip}
                    onPress={() => addPresetSubTask(preset)}
                    accessibilityRole="button"
                    accessibilityLabel={`Adaugă subtask ${preset.title}`}
                  >
                    <Text style={styles.scopeChipText}>＋ {preset.title}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
          <View style={styles.subTaskRow}>
            <TextInput
              style={[styles.input, styles.subTaskInput]}
              value={subTaskDraft}
              onChangeText={setSubTaskDraft}
              placeholder="Numele activității"
              maxLength={100}
              accessibilityLabel="Nume subtask"
            />
            <TouchableOpacity
              style={styles.scopeChipActive}
              onPress={addSubTask}
              accessibilityRole="button"
            >
              <Text style={styles.scopeChipTextActive}>+ Adaugă</Text>
            </TouchableOpacity>
          </View>
          {errors.subTasks ? <Text style={styles.errorText}>{errors.subTasks}</Text> : null}
          {subTasks.map((item) => (
            <View key={item.id}>
              {editingSubTaskId === item.id ? (
                <View style={styles.subTaskItem}>
                  <TextInput
                    style={styles.input}
                    value={editingSubTaskTitle}
                    onChangeText={setEditingSubTaskTitle}
                    placeholder="Titlul subtaskului"
                    maxLength={100}
                  />
                  {Platform.OS === 'web' && selectedCategoryName !== 'buget' ? (
                    <>
                      <Text style={styles.label}>Începutul subtaskului — dată și oră</Text>
                      <input
                        type="datetime-local"
                        value={editingSubTaskStart}
                        onChange={(event) => setEditingSubTaskStart(event.target.value)}
                        aria-label="Început subtask"
                        style={{ width: '100%', marginTop: 8, border: '1px solid #D0D8F0', borderRadius: 10, padding: 10 }}
                      />
                      <Text style={styles.label}>Sfârșitul subtaskului — dată și oră</Text>
                      <input
                        type="datetime-local"
                        value={editingSubTaskEnd}
                        onChange={(event) => setEditingSubTaskEnd(event.target.value)}
                        aria-label="Sfârșit subtask"
                        style={{ width: '100%', marginTop: 8, border: '1px solid #D0D8F0', borderRadius: 10, padding: 10 }}
                      />
                    </>
                  ) : selectedCategoryName !== 'buget' ? (
                    <View style={styles.subTaskActions}>
                      {[
                        ['subTaskStart', 'Început'],
                        ['subTaskEnd', 'Sfârșit'],
                      ].map(([field, label]) => {
                        const value = getTaskDate(
                          field === 'subTaskStart' ? editingSubTaskStart : editingSubTaskEnd,
                        );
                        return (
                          <View key={field} style={styles.subTaskDateGroup}>
                            <Text style={styles.helperText}>{label}</Text>
                            <View style={styles.subTaskActions}>
                              <TouchableOpacity
                                style={styles.scopeChip}
                                onPress={() => setSchedulePicker({ field, mode: 'date' })}
                              >
                                <Text style={styles.scopeChipText}>
                                  📅 {value ? formatDateDisplay(value) : 'Data'}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.scopeChip}
                                onPress={() => setSchedulePicker({ field, mode: 'time' })}
                              >
                                <Text style={styles.scopeChipText}>
                                  🕒 {value ? formatTimeDisplay(value) : 'Ora'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                  {editingSubTaskStart && editingSubTaskEnd ? (
                    <View style={styles.subTaskActions}>
                      <TouchableOpacity style={styles.scopeChip} onPress={() => extendSubTask(5)}>
                        <Text style={styles.scopeChipText}>Extinde cu 5 minute</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.scopeChip} onPress={() => shortenSubTask(5)}>
                        <Text style={styles.scopeChipText}>Scurtează cu 5 minute</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                  <Text style={styles.label}>{subTaskDetailsField.label}</Text>
                  <TextInput
                    style={[styles.input, styles.recurrenceInput]}
                    value={editingSubTaskDetails}
                    onChangeText={setEditingSubTaskDetails}
                    placeholder={subTaskDetailsField.placeholder}
                    maxLength={500}
                    accessibilityLabel={subTaskDetailsField.label}
                  />
                  {selectedCategoryName === 'serviciu'
                  || selectedCategoryName === 'munca'
                  || selectedCategoryName === 'sanatate' ? (
                    renderSubTaskDomainTextField(
                      'location',
                      selectedCategoryName === 'sanatate' ? 'Sală / locație' : 'Loc de muncă / traseu',
                      'Locație',
                    )
                  ) : null}
                  {selectedCategoryName === 'concedii' || selectedCategoryName === 'calatorii' ? (
                    <>
                      {renderSubTaskDomainTextField('location', 'Destinație / adresă', 'Locație')}
                      <Text style={styles.label}>Circuit: hoteluri / cazări în această călătorie</Text>
                      <View style={styles.shoppingItemRow}>
                        <TextInput
                          style={[styles.input, styles.shoppingItemInput]}
                          value={hotelSearchQuery}
                          onChangeText={setHotelSearchQuery}
                          placeholder="Caută cazare în orice locație (ex: Mamaia)"
                          returnKeyType="search"
                          onSubmitEditing={handleSearchHotels}
                          accessibilityLabel="Caută cazare după oraș sau nume"
                        />
                        <TouchableOpacity
                          style={styles.scopeChip}
                          onPress={handleSearchHotels}
                          disabled={hotelSearching}
                          accessibilityRole="button"
                        >
                          <Text style={styles.scopeChipText}>
                            {hotelSearching ? '...' : '🔍 Caută'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.helperText}>
                        Poți face un circuit cu mai multe locații: scrie alt oraș aici (ex: Mamaia, Sinaia) și apasă „Caută”, apoi adaugă cazarea — fiecare hotel primește locația lui. Căutarea pornește automat și după ce completezi destinația. Bugetul și perioada sunt opționale — din ele pre-completăm prețul/noapte și nopțile. Sugestii gratuite din OpenStreetMap.
                      </Text>
                      {hotelSearchError ? <Text style={styles.errorText}>{hotelSearchError}</Text> : null}
                      {hotelSearchResults.map((result) => (
                        <View key={result.id}>
                          <TouchableOpacity
                            style={[styles.hotelSuggestion, pendingHotel?.id === result.id && styles.hotelSuggestionActive]}
                            onPress={() => handleHotelSuggestionPress(result)}
                            accessibilityRole="button"
                          >
                            <Text style={styles.hotelSuggestionName}>{result.name}</Text>
                            <Text style={styles.hotelSuggestionAddress} numberOfLines={2}>{result.address}</Text>
                          </TouchableOpacity>
                          {pendingHotel?.id === result.id ? (
                            <View style={styles.hotelConfirmCard}>
                              <Text style={styles.hotelConfirmTitle}>Adaugi această cazare în circuit?</Text>
                              <Text style={styles.hotelConfirmText}>
                                {result.name}
                                {tripStartDate && tripEndDate
                                  ? ` · ${toIsoDateValue(tripStartDate)} → ${toIsoDateValue(tripEndDate)}`
                                  : ''}
                              </Text>
                              <View style={styles.hotelConfirmLinks}>
                                {buildHotelBookingLinks(result, tripStartDate, tripEndDate).map((link) => (
                                  <TouchableOpacity
                                    key={link.key}
                                    style={styles.hotelConfirmLink}
                                    onPress={() => openExternalUrl(link.url)}
                                    accessibilityRole="button"
                                  >
                                    <Text style={styles.hotelConfirmLinkText}>{link.label}</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                              <View style={styles.hotelConfirmActions}>
                                <TouchableOpacity
                                  style={[styles.hotelConfirmButton, styles.hotelConfirmAccept]}
                                  onPress={confirmHotelSuggestion}
                                  accessibilityRole="button"
                                >
                                  <Text style={styles.hotelConfirmAcceptText}>Da, completează</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.hotelConfirmButton, styles.hotelConfirmDecline]}
                                  onPress={dismissHotelSuggestion}
                                  accessibilityRole="button"
                                >
                                  <Text style={styles.hotelConfirmDeclineText}>Nu</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          ) : null}
                        </View>
                      ))}
                      {editingTravelHotels.map((hotel, index) => (
                        <View key={`travel-hotel-${index}`} style={styles.shoppingItemEditor}>
                          <View style={styles.subTaskActions}>
                            <Text style={styles.subTaskMetricLabel}>Cazarea {index + 1}</Text>
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingTravelHotels((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge cazarea ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                          <TextInput
                            style={styles.input}
                            value={hotel.location}
                            onChangeText={(value) => setEditingTravelHotels((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, location: value } : item)
                            )}
                            placeholder="Locație (oraș, ex: Mamaia)"
                          />
                          <TextInput
                            style={styles.input}
                            value={hotel.name}
                            onChangeText={(value) => setEditingTravelHotels((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, name: value } : item)
                            )}
                            placeholder="Numele hotelului"
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={hotel.pricePerNight}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setEditingTravelHotels((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, pricePerNight: value } : item)
                              )}
                              placeholder="Lei / noapte"
                              keyboardType="decimal-pad"
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={hotel.nights}
                              onChangeText={(value) => {
                                if (!/^\d*$/.test(value)) return;
                                const maxNights = getRemainingNights(index);
                                const capped = tripNights > 0 && value !== '' && Number(value) > maxNights
                                  ? String(maxNights)
                                  : value;
                                setEditingTravelHotels((current) =>
                                  current.map((item, itemIndex) => itemIndex === index ? { ...item, nights: capped } : item)
                                );
                              }}
                              placeholder="Număr nopți"
                              keyboardType="number-pad"
                            />
                          </View>
                          <TextInput
                            style={styles.input}
                            value={hotel.address}
                            onChangeText={(value) => setEditingTravelHotels((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, address: value } : item)
                            )}
                            placeholder="Adresă completă (opțional)"
                          />
                          <View style={styles.ratingRow}>
                            {[1, 2, 3, 4, 5].map((rating) => (
                              <TouchableOpacity
                                key={rating}
                                style={[styles.ratingButton, Number(hotel.rating) >= rating && styles.ratingButtonActive]}
                                onPress={() => setEditingTravelHotels((current) =>
                                  current.map((item, itemIndex) => itemIndex === index ? { ...item, rating: String(rating) } : item)
                                )}
                                accessibilityRole="radio"
                                accessibilityState={{ checked: Number(hotel.rating) === rating }}
                              >
                                <Text style={[styles.ratingText, Number(hotel.rating) >= rating && styles.ratingTextActive]}>
                                  ★
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => addTravelHotel()}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă hotel</Text>
                      </TouchableOpacity>
                      {editingTravelHotels.some((hotel) => Number(hotel.pricePerNight) >= 0 && Number(hotel.nights) > 0) ? (
                        (() => {
                          const totalCost = editingTravelHotels.reduce((total, hotel) => {
                            const price = Number(String(hotel.pricePerNight).replace(',', '.'));
                            const nights = Number(hotel.nights);
                            return Number.isFinite(price) && Number.isFinite(nights) ? total + price * nights : total;
                          }, 0);
                          const overBudget = travelBudget > 0 && totalCost > travelBudget;
                          return (
                            <Text style={[styles.helperText, overBudget && styles.errorText]}>
                              Total cazare: {totalCost.toFixed(2)} lei
                              {overBudget ? ` ⚠️ Depășești bugetul cu ${(totalCost - travelBudget).toFixed(2)} lei!` : ''}
                            </Text>
                          );
                        })()
                      ) : null}
                      {tripNights > 0 ? (
                        (() => {
                          const allocated = getAllocatedNights();
                          const over = allocated > tripNights;
                          const remaining = Math.max(0, tripNights - allocated);
                          return (
                            <Text style={[styles.helperText, over && styles.errorText]}>
                              🧭 Circuit: {allocated} / {tripNights} nopți alocate
                              {over
                                ? ` ⚠️ Depășești perioada cu ${allocated - tripNights} nopți!`
                                : remaining > 0 ? ` · rămân ${remaining} nopți` : ' · perioadă completă'}
                            </Text>
                          );
                        })()
                      ) : null}
                      {travelLocations.length ? (
                        <Text style={styles.helperText}>
                          📍 Locații în circuit: {travelLocations.join('  →  ')}
                        </Text>
                      ) : null}
                      {travelBudget > 0 || tripNights > 0 ? (
                        <Text style={styles.helperText}>
                          🎯 {[
                            travelBudget > 0 ? `Buget alocat: ${travelBudget.toFixed(2)} lei` : null,
                            tripNights > 0 ? `${tripNights} nopți (perioada selectată)` : null,
                            travelBudgetPerNight > 0 ? `≈ ${travelBudgetPerNight.toFixed(2)} lei/noapte` : null,
                          ].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                      {renderSubTaskDomainTextField('activities', 'Activitate în această locație', 'Detalii activitate', {
                        multiline: true,
                      })}
                    </>
                  ) : null}
                  {selectedCategoryName === 'cumparaturi' ? (
                    <View style={styles.field}>
                      {renderSubTaskDomainTextField('location', 'Magazin / adresă', 'Locația cumpărăturilor')}
                      <Text style={styles.label}>Produse pentru acest magazin</Text>
                      {editingSubTaskShoppingItems.map((product, index) => (
                        <View key={index} style={styles.shoppingItemEditor}>
                          <TextInput
                            style={styles.input}
                            value={product.name}
                            onChangeText={(value) => updateShoppingItem(index, 'name', value)}
                            placeholder="Numele produsului"
                            accessibilityLabel={`Produs ${index + 1}`}
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={product.quantity}
                              onChangeText={(value) => updateShoppingItem(index, 'quantity', value)}
                              placeholder="Cantitate (kg/buc.)"
                              accessibilityLabel={`Cantitate produs ${index + 1}`}
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={product.unitPrice}
                              onChangeText={(value) => /^\d*(?:[.,]\d{0,2})?$/.test(value)
                                && updateShoppingItem(index, 'unitPrice', value)}
                              keyboardType="decimal-pad"
                              placeholder="Preț / unitate (lei)"
                              accessibilityLabel={`Preț pe unitate produs ${index + 1}`}
                            />
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingSubTaskShoppingItems((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge produsul ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => setEditingSubTaskShoppingItems((current) => [
                          ...current,
                          { name: '', quantity: '', unitPrice: '' },
                        ])}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă produs</Text>
                      </TouchableOpacity>
                      {editingSubTaskShoppingItems.some((product) => {
                        const amount = Number(product.quantity.match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
                        const price = Number(product.unitPrice.replace(',', '.'));
                        return product.name.trim()
                          && Number.isFinite(amount)
                          && amount > 0
                          && Number.isFinite(price)
                          && price >= 0;
                      }) ? (
                        <Text style={styles.helperText}>
                          Total planificat: {editingSubTaskShoppingItems.reduce((total, product) => {
                            const amount = Number(product.quantity.match(/[\d]+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'));
                            const price = Number(product.unitPrice.replace(',', '.'));
                            return Number.isFinite(amount) && Number.isFinite(price)
                              ? total + amount * price
                              : total;
                          }, 0).toFixed(2)} lei
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                  {selectedCategoryName === 'dezvoltarepersonala' || selectedCategoryName === 'studiu' ? (
                    <View style={styles.field}>
                      <Text style={styles.label}>Cărți citite în acest subtask</Text>
                      {editingStudyBooks.map((book, index) => (
                        <View key={`study-book-${index}`} style={styles.shoppingItemEditor}>
                          <View style={styles.subTaskActions}>
                            <Text style={styles.subTaskMetricLabel}>Cartea {index + 1}</Text>
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingStudyBooks((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge cartea ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                          <TextInput
                            style={styles.input}
                            value={book.title}
                            onChangeText={(value) => setEditingStudyBooks((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, title: value } : item)
                            )}
                            placeholder="Titlul cărții"
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={book.pagesRead}
                              onChangeText={(value) => /^\d*$/.test(value) && setEditingStudyBooks((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, pagesRead: value } : item)
                              )}
                              placeholder="Pagini citite"
                              keyboardType="number-pad"
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={book.studyMinutes}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setEditingStudyBooks((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, studyMinutes: value } : item)
                              )}
                              placeholder="Minute"
                              keyboardType="decimal-pad"
                            />
                          </View>
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={book.totalPages}
                              onChangeText={(value) => /^\d*$/.test(value) && setEditingStudyBooks((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, totalPages: value } : item)
                              )}
                              placeholder="Total pagini"
                              keyboardType="number-pad"
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={book.price}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setEditingStudyBooks((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, price: value } : item)
                              )}
                              placeholder="Preț carte nouă (lei)"
                              keyboardType="decimal-pad"
                            />
                          </View>
                          <TouchableOpacity
                            style={styles.scopeChip}
                            onPress={() => setEditingStudyBooks((current) =>
                              current.map((item, itemIndex) => itemIndex === index
                                ? { ...item, isNewPurchase: !item.isNewPurchase }
                                : item
                              )
                            )}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: book.isNewPurchase }}
                          >
                            <Text style={styles.scopeChipText}>
                              {book.isNewPurchase ? '☑ Carte nouă / achiziție' : '□ Aceeași carte deja cumpărată'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => setEditingStudyBooks((current) => [
                          ...current,
                          { title: '', totalPages: '', pagesRead: '', studyMinutes: '', price: '', isNewPurchase: true },
                        ])}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă carte</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                  {selectedCategoryName === 'locuinta' || selectedCategoryName === 'casa' ? (
                    <>
                      {renderSubTaskDomainTextField('location', 'Locație / adresă', 'Locul activității')}
                      {renderSubTaskDomainTextField('mealName', 'Mâncare pregătită (opțional)', 'Numele preparatului')}
                      {renderSubTaskDomainTextField('meetingWith', 'Persoană întâlnită (opțional)', 'Numele persoanei')}
                    </>
                  ) : null}
                  {selectedCategoryName === 'aniversari' || selectedCategoryName === 'sarbatori' ? (
                    <>
                      <Text style={styles.label}>Cadouri / produse cumpărate</Text>
                      {editingGifts.map((gift, index) => (
                        <View key={`gift-${index}`} style={styles.shoppingItemEditor}>
                          <View style={styles.subTaskActions}>
                            <Text style={styles.subTaskMetricLabel}>Cadoul {index + 1}</Text>
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingGifts((current) =>
                                current.filter((_, itemIndex) => itemIndex !== index)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge cadoul ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                          <TextInput
                            style={styles.input}
                            value={gift.name}
                            onChangeText={(value) => setEditingGifts((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, name: value } : item)
                            )}
                            placeholder="Cadou / produs"
                          />
                          <TextInput
                            style={styles.input}
                            value={gift.store}
                            onChangeText={(value) => setEditingGifts((current) =>
                              current.map((item, itemIndex) => itemIndex === index ? { ...item, store: value } : item)
                            )}
                            placeholder="Magazin / locație"
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={gift.plannedPrice}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setEditingGifts((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, plannedPrice: value } : item)
                              )}
                              placeholder="Preț planificat (lei)"
                              keyboardType="decimal-pad"
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={gift.actualPrice}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value) && setEditingGifts((current) =>
                                current.map((item, itemIndex) => itemIndex === index ? { ...item, actualPrice: value } : item)
                              )}
                              placeholder="Preț efectiv (lei)"
                              keyboardType="decimal-pad"
                            />
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => setEditingGifts((current) => [
                          ...current,
                          { name: '', store: '', plannedPrice: '', actualPrice: '' },
                        ])}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă cadou / produs</Text>
                      </TouchableOpacity>
                      {editingGifts.length ? (
                        <Text style={styles.helperText}>
                          Preț planificat total: {editingGifts.reduce((total, gift) => {
                            const price = Number(String(gift.plannedPrice).replace(',', '.'));
                            return Number.isFinite(price) ? total + price : total;
                          }, 0).toFixed(2)} lei
                          {' · '}Preț efectiv total: {editingGifts.reduce((total, gift) => {
                            const price = Number(String(gift.actualPrice).replace(',', '.'));
                            return Number.isFinite(price) ? total + price : total;
                          }, 0).toFixed(2)} lei
                        </Text>
                      ) : null}
                    </>
                  ) : null}
                  {hasSpecialEditor(editingSubTaskKind) ? (
                    <SubTaskSpecialEditor
                      kind={editingSubTaskKind}
                      domainDetails={editingSubTaskDomainDetails}
                      onChange={(newDetails) => setEditingSubTaskDomainDetails(newDetails)}
                      availableMinutes={(() => {
                        const subStart = editingSubTaskStart ? getTaskDate(editingSubTaskStart) : null;
                        const subEnd = editingSubTaskEnd ? getTaskDate(editingSubTaskEnd) : null;
                        return subStart && subEnd && subEnd > subStart
                          ? (subEnd.getTime() - subStart.getTime()) / 60000
                          : null;
                      })()}
                    />
                  ) : null}
                  {selectedCategoryName === 'sanatate' && !isEditingMedication ? (
                    <>
                      <Text style={styles.label}>Exerciții incluse în acest subtask</Text>
                      <Text style={styles.helperText}>
                        Adaugă câte un rând pentru fiecare exercițiu. Timpul fiecărui rând include seriile și pauzele.
                      </Text>
                      {editingHealthExercises.map((exercise, index) => (
                        <View key={exercise.id} style={styles.shoppingItemEditor}>
                          <TextInput
                            style={styles.input}
                            value={exercise.name}
                            onChangeText={(value) => updateHealthExercise(exercise.id, 'name', value)}
                            placeholder={`Numele exercițiului ${index + 1} (ex. flotări)`}
                            accessibilityLabel={`Numele exercițiului ${index + 1}`}
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={exercise.repsPerRound}
                              onChangeText={(value) => /^\d*$/.test(value)
                                && updateHealthExercise(exercise.id, 'repsPerRound', value)}
                              keyboardType="number-pad"
                              placeholder="Repetări/serie"
                              accessibilityLabel={`Repetări pe serie, exercițiul ${index + 1}`}
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={exercise.rounds}
                              onChangeText={(value) => /^\d*$/.test(value)
                                && updateHealthExercise(exercise.id, 'rounds', value)}
                              keyboardType="number-pad"
                              placeholder="Număr serii"
                              accessibilityLabel={`Număr de serii, exercițiul ${index + 1}`}
                            />
                          </View>
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={exercise.secondsPerRound}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value)
                                && updateHealthExercise(exercise.id, 'secondsPerRound', value)}
                              keyboardType="decimal-pad"
                              placeholder="Secunde/serie"
                              accessibilityLabel={`Secunde pe serie, exercițiul ${index + 1}`}
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={exercise.pauseSeconds}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value)
                                && updateHealthExercise(exercise.id, 'pauseSeconds', value)}
                              keyboardType="decimal-pad"
                              placeholder="Pauză între serii (sec.)"
                              accessibilityLabel={`Pauză între serii, exercițiul ${index + 1}`}
                            />
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingHealthExercises((current) =>
                                current.filter((entry) => entry.id !== exercise.id)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge exercițiul ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => setEditingHealthExercises((current) => [
                          ...current,
                          {
                            id: generateId(),
                            name: '',
                            repsPerRound: '',
                            rounds: '',
                            secondsPerRound: '',
                            pauseSeconds: '',
                          },
                        ])}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă exercițiu</Text>
                      </TouchableOpacity>
                      {healthExercisePlan.durationSeconds > 0 ? (
                        <Text style={styles.helperText}>
                          Total planificat: {healthExercisePlan.repetitions} repetări · {Math.ceil(healthExercisePlan.durationSeconds)} secunde, inclusiv pauzele.
                        </Text>
                      ) : null}
                    </>
                  ) : !isEditingMedication && subTaskPlanFields.length > 0 ? (
                    <>
                      <Text style={styles.label}>Plan pentru categoria „{categoryOptions.find((item) => item.id === categoryId)?.name || 'fără categorie'}” (opțional)</Text>
                      <View style={styles.domainGrid}>
                        {subTaskPlanFields.map((field) => (
                          <View key={field.key} style={styles.subTaskMetricField}>
                            <Text style={styles.subTaskMetricLabel}>
                              {field.label}{field.unit ? ` (${field.unit})` : ''}
                            </Text>
                            <TextInput
                              style={styles.input}
                              value={editingSubTaskMetricValues[field.key] || ''}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value)
                                && setEditingSubTaskMetricValues((current) => ({ ...current, [field.key]: value }))}
                              keyboardType="decimal-pad"
                              placeholder="Opțional"
                              accessibilityLabel={field.label}
                            />
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}
                  {selectedCategoryName !== 'sanatate' && getPlannedDurationMinutes(editingSubTaskMetricValues) != null ? (
                    <Text style={styles.helperText}>
                      Durată planificată: {getPlannedDurationMinutes(editingSubTaskMetricValues).toFixed(1)} minute.
                    </Text>
                  ) : null}
                  {!isEditingMedication ? (
                    <>
                      <Text style={styles.helperText}>
                        Alege ce măsurătoare vei compara la finalizarea subtaskului.
                      </Text>
                      <View style={styles.categoryRow}>
                        {[
                          ['none', 'Fără măsurătoare'],
                          ['weightKg', 'Greutate (kg)'],
                        ].map(([value, label]) => {
                          const selected = editingTrackingMetric === value;
                          return (
                            <TouchableOpacity
                              key={value}
                              style={[styles.scopeChip, selected && styles.scopeChipActive]}
                              onPress={() => setEditingTrackingMetric(value)}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: selected }}
                            >
                              <Text style={[styles.scopeChipText, selected && styles.scopeChipTextActive]}>
                                {label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      {editingTrackingMetric === 'weightKg' ? (
                        <>
                          <Text style={styles.label}>Greutate de referință (kg)</Text>
                          <TextInput
                            style={styles.input}
                            value={editingBaselineWeight}
                            onChangeText={setEditingBaselineWeight}
                            placeholder="Greutatea la începutul activității"
                            keyboardType="decimal-pad"
                            accessibilityLabel="Greutatea de referință în kilograme"
                          />
                          <Text style={styles.helperText}>
                            La finalizare vei introduce greutatea actuală, iar progresul va arăta diferența față de această valoare.
                          </Text>
                        </>
                      ) : null}
                      {editingTrackingMetric === 'weightKg' ? (
                        <Text style={styles.helperText}>
                          Folosește aceeași unitate (kg) pentru măsurarea de început și cea de la final.
                        </Text>
                      ) : null}
                    </>
                  ) : null}
                  {isEditingMedication ? (
                    <View style={styles.medicationEditor}>
                      <Text style={styles.label}>Medicamente pentru acest subtask</Text>
                      <Text style={styles.helperText}>
                        Adaugă fiecare medicament separat. Introdu perioada și orele exact conform indicațiilor medicului sau farmacistului.
                      </Text>
                      {editingMedications.map((medication, index) => (
                        <View key={medication.id} style={styles.shoppingItemEditor}>
                          <View style={styles.subTaskActions}>
                            <Text style={styles.subTaskMetricLabel}>Medicamentul {index + 1}</Text>
                            <TouchableOpacity
                              style={styles.dateClearBtn}
                              onPress={() => setEditingMedications((current) =>
                                current.filter((entry) => entry.id !== medication.id)
                              )}
                              accessibilityRole="button"
                              accessibilityLabel={`Șterge medicamentul ${index + 1}`}
                            >
                              <Text style={styles.dateClearText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                          <TextInput
                            style={styles.input}
                            value={medication.name}
                            onChangeText={(value) => updateMedication(medication.id, 'name', value)}
                            placeholder="Numele medicamentului"
                            accessibilityLabel={`Numele medicamentului ${index + 1}`}
                          />
                          <View style={styles.shoppingItemRow}>
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={medication.doseAmount}
                              onChangeText={(value) => /^\d*(?:[.,]\d*)?$/.test(value)
                                && updateMedication(medication.id, 'doseAmount', value)}
                              keyboardType="decimal-pad"
                              placeholder="Cantitate (ex. 1)"
                              accessibilityLabel={`Cantitate medicament ${index + 1}`}
                            />
                            <TextInput
                              style={[styles.input, styles.shoppingItemInput]}
                              value={medication.doseUnit}
                              onChangeText={(value) => updateMedication(medication.id, 'doseUnit', value)}
                              placeholder="Unitate (pastilă, ml)"
                              accessibilityLabel={`Unitate medicament ${index + 1}`}
                            />
                          </View>
                          <TextInput
                            style={[styles.input, styles.recurrenceInput]}
                            value={medication.timesPerDay}
                            onChangeText={(value) => setMedicationTimesPerDay(medication, value)}
                            keyboardType="number-pad"
                            placeholder="Administrări pe zi (1–12)"
                            accessibilityLabel={`Administrări pe zi pentru medicamentul ${index + 1}`}
                          />
                          {medication.times.map((time, timeIndex) => (
                            <View key={`${medication.id}-time-${timeIndex}`} style={styles.field}>
                              <Text style={styles.helperText}>Ora administrării {timeIndex + 1}</Text>
                              {Platform.OS === 'web' ? (
                                <input
                                  type="time"
                                  value={time}
                                  onChange={(event) => updateMedicationTime(
                                    medication.id,
                                    timeIndex,
                                    event.target.value,
                                  )}
                                  aria-label={`Ora ${timeIndex + 1} pentru medicamentul ${index + 1}`}
                                  style={{
                                    width: '100%',
                                    border: '1px solid #D0D8F0',
                                    borderRadius: 12,
                                    padding: 12,
                                    fontSize: 15,
                                    color: '#2C3E6B',
                                    backgroundColor: '#fff',
                                  }}
                                />
                              ) : (
                                <TextInput
                                  style={styles.input}
                                  value={time}
                                  onChangeText={(value) => updateMedicationTime(
                                    medication.id,
                                    timeIndex,
                                    value,
                                  )}
                                  placeholder="HH:MM"
                                  accessibilityLabel={`Ora ${timeIndex + 1} pentru medicamentul ${index + 1}`}
                                />
                              )}
                            </View>
                          ))}
                          <Text style={styles.helperText}>Perioada de administrare</Text>
                          <View style={styles.shoppingItemRow}>
                            {['startDate', 'endDate'].map((key) => (
                              Platform.OS === 'web' ? (
                                <input
                                  key={`${medication.id}-${key}`}
                                  type="date"
                                  value={medication[key]}
                                  onChange={(event) => updateMedication(
                                    medication.id,
                                    key,
                                    event.target.value,
                                  )}
                                  aria-label={key === 'startDate'
                                    ? `Data de început pentru medicamentul ${index + 1}`
                                    : `Data de sfârșit pentru medicamentul ${index + 1}`}
                                  style={{
                                    flex: 1,
                                    minWidth: 130,
                                    border: '1px solid #D0D8F0',
                                    borderRadius: 12,
                                    padding: 12,
                                    fontSize: 14,
                                    color: '#2C3E6B',
                                    backgroundColor: '#fff',
                                  }}
                                />
                              ) : (
                                <TextInput
                                  key={`${medication.id}-${key}`}
                                  style={[styles.input, styles.shoppingItemInput]}
                                  value={medication[key]}
                                  onChangeText={(value) => updateMedication(medication.id, key, value)}
                                  placeholder={key === 'startDate' ? 'Început (AAAA-LL-ZZ)' : 'Sfârșit (AAAA-LL-ZZ)'}
                                  accessibilityLabel={key === 'startDate'
                                    ? `Data de început pentru medicamentul ${index + 1}`
                                    : `Data de sfârșit pentru medicamentul ${index + 1}`}
                                />
                              )
                            ))}
                          </View>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.scopeChip}
                        onPress={() => setEditingMedications((current) => [
                          ...current,
                          {
                            id: generateId(),
                            name: '',
                            doseAmount: '',
                            doseUnit: '',
                            timesPerDay: '1',
                            times: [''],
                            startDate: '',
                            endDate: '',
                          },
                        ])}
                        accessibilityRole="button"
                      >
                        <Text style={styles.scopeChipText}>＋ Adaugă medicament</Text>
                      </TouchableOpacity>
                      <Text style={styles.helperText}>
                        Fiecare medicament primește reminder la orele introduse. Se programează maximum 60 de alerte pentru task; lista se reîmprospătează când redeschizi aplicația.
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.subTaskActions}>
                    <TouchableOpacity style={styles.scopeChipActive} onPress={saveSubTaskEdit}>
                      <Text style={styles.scopeChipTextActive}>Salvează</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.scopeChip} onPress={() => setEditingSubTaskId(null)}>
                      <Text style={styles.scopeChipText}>Anulează</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={[styles.subTaskItem, item.completed && styles.subTaskCompleted]}>
                  <TouchableOpacity onPress={() => toggleSubTask(item.id)} accessibilityRole="checkbox" accessibilityState={{ checked: item.completed }}>
                    <Text style={styles.subTaskText}>
                      {item.completed ? '✓ ' : '○ '}{item.title}
                    </Text>
                    {item.startsAt && item.endsAt ? (
                      <Text style={styles.helperText}>
                        {new Date(item.startsAt).toLocaleString('ro-RO')} – {new Date(item.endsAt).toLocaleString('ro-RO')}
                      </Text>
                    ) : null}
                    {selectedCategoryName === 'sanatate' && item.kind === 'medication' && item.medication ? (
                      <View>
                        {normalizeMedicationPlans(item.medication).map((medication) => (
                          <Text key={medication.id} style={styles.helperText}>
                            💊 {medication.name} · {formatMedicationDose(medication)} · {medication.times.join(', ')} · {medication.startDate} – {medication.endDate}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    {item.trackingMetrics?.weightKg ? (
                      <Text style={styles.helperText}>
                        Greutate inițială: {item.metricValues?.body_weight_kg ?? '—'} kg
                      </Text>
                    ) : null}
                    {selectedCategoryName === 'sanatate' && item.kind === 'vice' ? (
                      <View>
                        {normalizeVices(item.domainDetails).map((vice) => (
                          <Text key={vice.id} style={styles.helperText}>
                            🚭 {vice.name} · {vice.startAmount} → {vice.targetAmount} {vice.unit} · {vice.periodStart} – {vice.periodEnd}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    {item.kind === 'recycle' && normalizeRecycleProgress(item.domainDetails).length ? (
                      <View>
                        {normalizeRecycleProgress(item.domainDetails).map((tracker) => (
                          <Text key={tracker.id} style={styles.helperText}>
                            ♻️ {tracker.name} · {tracker.startAmount} → {tracker.targetAmount} {tracker.unit} · {tracker.periodStart} – {tracker.periodEnd}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </TouchableOpacity>
                  <View style={styles.subTaskActions}>
                    <TouchableOpacity
                      style={styles.scopeChip}
                      onPress={() => openSubTaskEditor(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Modifică subtask ${item.title}`}
                    >
                      <Text style={styles.scopeChipText}>✎ Modifică</Text>
                    </TouchableOpacity>
                    {item.recurrence && item.recurrence !== 'none' ? (
                      <TouchableOpacity style={styles.scopeChip} onPress={() => repeatSubTask(item)}>
                        <Text style={styles.scopeChipText}>↻ Adaugă următoarea</Text>
                      </TouchableOpacity>
                    ) : null}
                    {item.kind !== 'medication' || selectedCategoryName !== 'sanatate' ? (
                      <TouchableOpacity style={styles.scopeChip} onPress={() => deleteSubTask(item.id)}>
                        <Text style={styles.scopeChipText}>🗑 Șterge</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              )}
            </View>
          ))}
        </View>

        {!isEdit ? (
          <View style={styles.field}>
            <Text style={styles.label}>Unde salvez taskul?</Text>
            <View style={styles.scopeOptionsRow}>
              {[
                { key: 'personal', label: 'Doar pentru mine', disabled: false },
                { key: 'recipients', label: 'Cui trimitem?', disabled: false },
              ].map((option) => (
                <TouchableOpacity
                  key={option.key}
                  style={[
                    styles.scopeChip,
                    taskScope === option.key && styles.scopeChipActive,
                    option.disabled && styles.scopeChipDisabled,
                  ]}
                  onPress={() => changeTaskScope(option.key)}
                  disabled={option.disabled}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: taskScope === option.key,
                    disabled: option.disabled,
                  }}
                >
                  <Text style={[
                    styles.scopeChipText,
                    taskScope === option.key && styles.scopeChipTextActive,
                    option.disabled && styles.scopeChipTextDisabled,
                  ]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {taskScope === 'recipients' ? (
              <>
                <Text style={[styles.label, styles.departmentLabel]}>
                  Selectează utilizatorii care primesc taskul
                </Text>
                <View style={styles.scopeOptionsRow}>
                  {DEMO_TEST_ACCOUNTS.filter((account) => account.id !== user?.id).map((account) => (
                    <TouchableOpacity
                      key={account.id}
                      style={[
                        styles.scopeChip,
                        selectedRecipientIds.includes(account.id) && styles.scopeChipActive,
                      ]}
                      onPress={() => setSelectedRecipientIds((current) =>
                        current.includes(account.id)
                          ? current.filter((id) => id !== account.id)
                          : [...current, account.id]
                      )}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selectedRecipientIds.includes(account.id) }}
                    >
                      <Text style={[
                        styles.scopeChipText,
                        selectedRecipientIds.includes(account.id) && styles.scopeChipTextActive,
                      ]}>
                        {account.name} ({account.username})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.helperText}>
                  Lista se actualizează automat din conturile demo existente. Copia taskului rămâne vizibilă în Mesaje și poate fi confirmată finalizată/nefinalizată.
                </Text>
                {!selectedRecipientIds.length ? (
                  <Text style={styles.errorText}>Selectează cel puțin un utilizator.</Text>
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Poze și fișiere atașate</Text>
          <View style={styles.categoryRow}>
            <TouchableOpacity style={styles.scopeChip} onPress={pickPhoto} accessibilityRole="button">
              <Text style={styles.scopeChipText}>📷 Adaugă poze</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.scopeChip} onPress={pickDocument} accessibilityRole="button">
              <Text style={styles.scopeChipText}>📎 Adaugă fișiere</Text>
            </TouchableOpacity>
          </View>
          {attachments.map((attachment) => (
            <View key={attachment.id} style={styles.subTaskItem}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.subTaskText, { flex: 1 }]}>
                  {attachment.type === 'image' ? '🖼️' : '📄'} {attachment.name}
                </Text>
                <TouchableOpacity
                  style={styles.dateClearBtn}
                  onPress={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}
                  accessibilityRole="button"
                  accessibilityLabel={`Șterge atașamentul ${attachment.name}`}
                >
                  <Text style={styles.dateClearText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

        {/* Buton salvare */}
        {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={isEdit ? "Salvează modificările" : "Adaugă task"}
        >
          <Text style={styles.saveBtnText}>
            {saving ? "Se salvează..." : isEdit ? "💾 Salvează modificările" : "➕ Adaugă task"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Anulează"
        >
          <Text style={styles.cancelBtnText}>Anulează</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F0F4FF" },
  content: { padding: 20, paddingBottom: 40 },
  screenTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#2C3E6B",
    marginBottom: 24,
    marginTop: 8,
  },
  field: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: "600", color: "#5A6A9A", marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#2C3E6B",
    backgroundColor: "#fff",
  },
  inputError: { borderColor: "#E74C3C" },
  textArea: { height: 100, textAlignVertical: "top" },
  errorText: { color: "#E74C3C", fontSize: 12, marginTop: 4 },
  saveError: {
    color: "#B42318",
    backgroundColor: "#FDECEA",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 13,
  },
  priorityRow: { flexDirection: "row", gap: 10 },
  scopeOptionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 4 },
  priorityChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
    gap: 4,
  },
  priorityIcon: { fontSize: 14 },
  priorityLabel: { fontSize: 13, fontWeight: "600", color: "#5A6A9A" },
  categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 4 },
  scopeChip: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
  },
  scopeChipDisabled: { opacity: 0.45 },
  scopeChipTextDisabled: { color: "#9BA8C0" },
  scopeChipActive: { backgroundColor: "#4A6CF7", borderColor: "#4A6CF7" },
  scopeChipText: { fontSize: 13, fontWeight: "700", color: "#5A6A9A" },
  scopeChipTextActive: { color: "#fff" },
  departmentLabel: { marginTop: 16 },
  recurrenceInput: { marginTop: 10 },
  recurrenceControl: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F8FAFF",
    borderWidth: 1,
    borderColor: "#E3E9F8",
  },
  recurrenceControlLabel: { color: "#5A6A9A", fontSize: 13, fontWeight: "700" },
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18, marginTop: 8 },
  stepperButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
  },
  stepperButtonText: { color: "#4A6CF7", fontSize: 22, fontWeight: "700" },
  stepperValue: { minWidth: 70, textAlign: "center", color: "#2C3E6B", fontSize: 16, fontWeight: "700" },
  helperText: { color: "#7B8AB8", fontSize: 12, marginTop: 6, lineHeight: 17 },
  subTaskRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  subTaskInput: { flex: 1 },
  subTaskItem: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#D0D8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  subTaskDateGroup: { flexGrow: 1, minWidth: 150 },
  medicationEditor: { backgroundColor: "#F0F4FF", borderRadius: 10, padding: 10, marginTop: 10 },
  budgetEditor: { backgroundColor: "#F0F8FF", borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1.5, borderColor: '#27AE60' },
  subTaskRepeatRow: { paddingVertical: 8, paddingHorizontal: 2 },
  subTaskCompleted: { backgroundColor: "#E8F8EF", borderColor: "#A8DDBC" },
  subTaskText: { color: "#465A86", fontSize: 13, fontWeight: "600" },
  subTaskActions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  domainGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  domainInput: { flexGrow: 1, minWidth: 150 },
  subTaskMetricField: { flexGrow: 1, flexBasis: "45%", minWidth: 140 },
  subTaskMetricLabel: { color: "#5A6A9A", fontSize: 12, fontWeight: "600", marginBottom: 5 },
  shoppingItemEditor: { gap: 8, marginBottom: 10 },
  hotelSuggestion: {
    backgroundColor: "#EEF3FF",
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#D6E0FF",
  },
  hotelSuggestionName: { fontSize: 14, fontWeight: "700", color: "#2B3A67" },
  hotelSuggestionAddress: { fontSize: 12, color: "#5A6A9A", marginTop: 2 },
  hotelSuggestionActive: { borderColor: "#4A6CF7", backgroundColor: "#E2EAFF" },
  hotelConfirmCard: {
    marginTop: 6,
    marginBottom: 4,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#C9D6FF",
    backgroundColor: "#FFFFFF",
    gap: 8,
  },
  hotelConfirmTitle: { fontSize: 13, fontWeight: "700", color: "#2B3A67" },
  hotelConfirmText: { fontSize: 12, color: "#5A6A9A" },
  hotelConfirmLinks: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hotelConfirmLink: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D0D8F0",
    backgroundColor: "#F5F7FF",
  },
  hotelConfirmLinkText: { fontSize: 12, fontWeight: "600", color: "#3B56C4" },
  hotelConfirmActions: { flexDirection: "row", gap: 10 },
  hotelConfirmButton: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 10,
  },
  hotelConfirmAccept: { backgroundColor: "#4A6CF7" },
  hotelConfirmAcceptText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  hotelConfirmDecline: { backgroundColor: "#EEF1F8", borderWidth: 1, borderColor: "#D0D8F0" },
  hotelConfirmDeclineText: { color: "#5A6A9A", fontWeight: "700", fontSize: 13 },
  shoppingItemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  shoppingItemInput: { flex: 1, minWidth: 100 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
    gap: 4,
  },
  categoryActive: { backgroundColor: "#4A6CF7", borderColor: "#4A6CF7" },
  categoryIcon: { fontSize: 14 },
  categoryText: { fontSize: 13, fontWeight: "600", color: "#5A6A9A" },
  categoryTextActive: { color: "#fff" },
  // Date picker styles
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateTimeControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  dateIcon: { fontSize: 18 },
  dateBtnText: { fontSize: 15, color: "#2C3E6B", fontWeight: "600" },
  datePlaceholder: { fontSize: 15, color: "#9BA8C0" },
  dateClearBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FDECEA",
    alignItems: "center",
    justifyContent: "center",
  },
  dateClearText: { color: "#E74C3C", fontWeight: "700", fontSize: 14 },
  dateConfirmBtn: {
    marginTop: 10,
    backgroundColor: "#4A6CF7",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  dateConfirmText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  reminderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 4,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
  },
  reminderSub: { fontSize: 12, color: "#7B8AB8", marginTop: 2 },
  reminderOptions: {
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E8EDFF",
  },
  reminderOptionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5A6A9A",
    marginBottom: 8,
  },
  reminderTimeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  reminderTimeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
  },
  reminderTimeChipActive: {
    backgroundColor: "#4A6CF7",
    borderColor: "#4A6CF7",
  },
  reminderTimeChipDisabled: { opacity: 0.4 },
  reminderTimeText: {
    fontSize: 13,
    color: "#5A6A9A",
    fontWeight: "600",
  },
  reminderTimeTextActive: { color: "#fff" },
  reminderRecurrenceNote: {
    fontSize: 12,
    color: "#7B8AB8",
    marginTop: 10,
    lineHeight: 18,
  },
  saveBtn: {
    backgroundColor: "#4A6CF7",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 12,
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  cancelBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
  },
  cancelBtnText: { color: "#7B8AB8", fontWeight: "600", fontSize: 15 },
});
