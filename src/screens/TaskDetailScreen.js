/**
 * Ecranul de detaliu al unui task — vizualizare completă, marcare, ștergere
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { useTask } from '../context/TaskContext';
import { downloadAttachment } from '../utils/exportData';
import {
  getHealthExerciseCompletionDetails,
  getHealthExerciseMetricKey,
  getHealthExercisePlan,
  getViceCurrentAmount,
  getViceProgressPercent,
  getRecycleCurrentAmount,
  getRecycleProgressPercent,
  getVisibleSubTaskCompletionMetrics,
  getVisibleSubTaskDomainDetails,
  getVisibleSubTaskPlanMetrics,
  getCourseTotalCost,
} from '../utils/subTaskPlans';
import {
  formatMedicationDose,
  normalizeMedicationPlans,
} from '../utils/medicationPlans';

const PRIORITY_CONFIG = {
  low: { label: 'Scăzută', color: '#27AE60', bg: '#E8F8EF', icon: '🟢' },
  medium: { label: 'Medie', color: '#F5A623', bg: '#FEF5E7', icon: '🟡' },
  high: { label: 'Ridicată', color: '#E74C3C', bg: '#FDECEA', icon: '🔴' },
};

const METRIC_LABELS = {
  reps: 'Repetări',
  reps_per_round: 'Repetări pe serie',
  rounds: 'Serii',
  duration_minutes: 'Durată efectivă',
  seconds_per_round: 'Timp pe serie',
  pause_seconds: 'Pauză între serii',
  pages_read: 'Pagini citite',
  total_pages: 'Total pagini',
  study_minutes: 'Timp de studiu',
  tasks_completed: 'Sarcini realizate',
  items_count: 'Produse',
  total_cost: 'Cost total planificat',
  actual_cost: 'Cost efectiv',
  quantity: 'Cantitate',
  body_weight_kg: 'Greutate corporală',
  weight_kg: 'Greutate',
  rating: 'Evaluare',
};

const METRIC_UNITS = {
  reps: 'repetări',
  reps_per_round: 'repetări/serie',
  rounds: 'serii',
  duration_minutes: 'minute',
  seconds_per_round: 'secunde/serie',
  pause_seconds: 'secunde',
  pages_read: 'pagini',
  total_pages: 'pagini',
  study_minutes: 'minute',
  tasks_completed: 'sarcini',
  items_count: 'produse',
  total_cost: 'lei',
  actual_cost: 'lei',
  quantity: 'bucăți',
  body_weight_kg: 'kg',
  weight_kg: 'kg',
  rating: 'din 5',
};

function normalizeCategory(value) {
  return String(value || '')
    .toLocaleLowerCase('ro-RO')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatMetricValues(values) {
  return Object.entries(values || {}).filter(([key]) => key !== 'calories').map(([key, value]) => {
    const label = METRIC_LABELS[key] || key.replace(/[_-]/g, ' ');
    const unit = METRIC_UNITS[key];
    return `${label}: ${value}${unit ? ` ${unit}` : ''}`;
  }).join(' · ');
}

function formatCompletionMetricValues(categoryName, values, healthExercises) {
  const visibleMetrics = getVisibleSubTaskCompletionMetrics(
    categoryName,
    values,
    healthExercises,
  );
  const healthExerciseKeys = new Set((healthExercises || []).flatMap((exercise) => [
    getHealthExerciseMetricKey(exercise.id, 'reps'),
    getHealthExerciseMetricKey(exercise.id, 'reps_per_round'),
    getHealthExerciseMetricKey(exercise.id, 'rounds'),
    getHealthExerciseMetricKey(exercise.id, 'seconds'),
    getHealthExerciseMetricKey(exercise.id, 'seconds_per_round'),
    getHealthExerciseMetricKey(exercise.id, 'pause_seconds'),
  ]));
  const generalMetrics = Object.entries(visibleMetrics).filter(([key]) => !healthExerciseKeys.has(key));
  const formattedGeneralMetrics = generalMetrics.map(([key, value]) => {
    const label = METRIC_LABELS[key] || key.replace(/[_-]/g, ' ');
    const unit = METRIC_UNITS[key];
    return `${label}: ${value}${unit ? ` ${unit}` : ''}`;
  });
  const formattedExercises = (healthExercises || []).map((exercise) => {
    const result = getHealthExerciseCompletionDetails(exercise, visibleMetrics);
    const metrics = [];
    if (result.repsPerRound != null && result.rounds != null) {
      metrics.push(`${result.repsPerRound} × ${result.rounds} serii = ${result.repetitions} repetări`);
    } else if (result.repetitions != null) {
      metrics.push(`${result.repetitions} repetări`);
    }
    if (result.secondsPerRound != null && result.rounds != null) {
      metrics.push(`${result.secondsPerRound} sec./serie`);
      metrics.push(`pauză ${result.pauseSeconds} sec.`);
    }
    if (result.durationSeconds != null) metrics.push(`${result.durationSeconds} sec. total`);
    return metrics.length ? `${exercise.name}: ${metrics.join(' · ')}` : '';
  }).filter(Boolean);
  return [...formattedGeneralMetrics, ...formattedExercises].join(' · ');
}

function getWeightChangeText(subTask) {
  const baselineValue = subTask.metricValues?.body_weight_kg;
  const actualValue = subTask.completionReview?.actualMetricValues?.body_weight_kg;
  if (baselineValue == null || baselineValue === '' || actualValue == null || actualValue === '') return '';
  const baseline = Number(baselineValue);
  const actual = Number(actualValue);
  if (!Number.isFinite(baseline) || !Number.isFinite(actual)) return '';
  const difference = actual - baseline;
  const sign = difference > 0 ? '+' : '';
  return `Schimbare față de început: ${sign}${Number(difference.toFixed(2))} kg`;
}

function getTaskRecurrenceDescription(task, tasks) {
  const frequency = task.taskRecurrence || 'none';
  const seriesId = task.recurrenceSeriesId || task.id;
  const stopped = task.recurrenceStopped || tasks.some((item) =>
    (item.recurrenceSeriesId || item.id) === seriesId && item.recurrenceStopped,
  );
  if (stopped) {
    return 'Repetarea acestei serii a fost oprită. Aparițiile deja create rămân în listă.';
  }
  if (frequency === 'none') return null;
  const labels = {
    daily: 'zilnic',
    selected_dates: `în datele selectate (${(task.taskRecurrenceDates || [])
      .map((date) => new Date(`${date}T12:00:00`).toLocaleDateString('ro-RO'))
      .join(', ')})`,
    every_n_days: `la fiecare ${task.taskRecurrenceInterval || 1} zile`,
    weekly: 'săptămânal, la fiecare 7 zile',
    monthly: 'lunar, în aceeași zi a lunii',
    yearly: 'anual, în aceeași zi și lună',
  };
  if (frequency === 'selected_dates') {
    return `Taskul se repetă numai la datele selectate: ${(task.taskRecurrenceDates || [])
      .map((date) => new Date(`${date}T12:00:00`).toLocaleDateString('ro-RO'))
      .join(', ') || 'nicio dată selectată'}.`;
  }
  return `Se repetă ${labels[frequency] || frequency}, fără dată de oprire. Pentru a opri repetarea, editează taskul și selectează „O singură dată”.`;
}

// Compară doar ziua, ignorând ora — evită false "depășit" din cauza fusului orar
function isDateOverdue(isoDate) {
  if (!isoDate) return false;
  const due = new Date(isoDate);
  const today = new Date();
  // Resetăm ora la miezul nopții local pentru ambele date
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
}

// ─── Progres zilnic (Viciuri / Reciclare): notare + grafic ───────────────────
function DailyProgressList({ icon, taskId, subTask, trackers, onRecord, getCurrent, getPercent }) {
  const [inputs, setInputs] = useState({});
  const [savingId, setSavingId] = useState(null);

  const handleSave = async (tracker) => {
    const value = inputs[tracker.id];
    if (value === undefined || value === '') return;
    setSavingId(tracker.id);
    try {
      await onRecord(taskId, subTask.id, tracker.id, value);
      setInputs((current) => ({ ...current, [tracker.id]: '' }));
    } catch (error) {
      if (Platform.OS === 'web') window.alert(error.message || 'Cantitatea nu a putut fi salvată.');
      else Alert.alert('Salvare eșuată', error.message || 'Cantitatea nu a putut fi salvată.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <View style={styles.viceList}>
      {trackers.map((tracker) => {
        const percent = getPercent(tracker);
        const current = getCurrent(tracker);
        const entries = [
          ...(tracker.history || []).flatMap((cycle) => cycle.entries || []),
          ...(tracker.entries || []),
        ]
          .sort((a, b) => String(a.date).localeCompare(String(b.date)));
        const maxAmount = Math.max(
          ...entries.map((entry) => Number(entry.amount) || 0),
          Number(String(tracker.startAmount).replace(',', '.')) || 0,
          1,
        );
        return (
          <View key={tracker.id} style={styles.viceCard}>
            <Text style={styles.viceTitle}>{icon} {tracker.name}</Text>
            <Text style={styles.description}>
              {tracker.startAmount} → {tracker.targetAmount} {tracker.unit}
              {tracker.periodStart ? ` · ${tracker.periodStart}` : ''}
              {tracker.periodEnd ? ` – ${tracker.periodEnd}` : ''}
            </Text>
            <Text style={styles.description}>
              Curent: {current !== null ? `${current} ${tracker.unit}` : 'încă neînregistrat'}
              {percent !== null ? ` · progres ${percent}%` : ''}
            </Text>
            {tracker.history?.length ? (
              <Text style={styles.description}>
                Cicluri arhivate: {tracker.history.map((cycle) =>
                  `${cycle.periodStart} – ${cycle.periodEnd}`
                ).join(' · ')}
              </Text>
            ) : null}
            {percent !== null ? (
              <View style={styles.viceBarBg}>
                <View style={[styles.viceBarFill, { width: `${percent}%` }]} />
              </View>
            ) : null}
            {entries.length ? (
              <View style={styles.viceChart}>
                {entries.map((entry) => {
                  const amountValue = Number(String(entry.amount).replace(',', '.')) || 0;
                  return (
                    <View key={entry.id} style={styles.viceChartCol}>
                      <Text style={styles.viceChartValue}>{amountValue}</Text>
                      <View style={[
                        styles.viceChartBar,
                        { height: Math.max(2, Math.round((amountValue / maxAmount) * 48)) },
                      ]} />
                      <Text style={styles.viceChartLabel}>{String(entry.date).slice(8)}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {!subTask.completed ? (
              <View style={styles.viceInputRow}>
                <TextInput
                  style={styles.viceInput}
                  value={inputs[tracker.id] || ''}
                  onChangeText={(value) => /^\d*[.,]?\d*$/.test(value)
                    && setInputs((state) => ({ ...state, [tracker.id]: value }))}
                  keyboardType="decimal-pad"
                  placeholder={`Cantitate azi (${tracker.unit || 'unități'})`}
                  accessibilityLabel={`Cantitate de azi pentru ${tracker.name}`}
                />
                <TouchableOpacity
                  style={styles.viceSaveBtn}
                  onPress={() => handleSave(tracker)}
                  disabled={savingId === tracker.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Salvează cantitatea de azi pentru ${tracker.name}`}
                >
                  <Text style={styles.viceSaveBtnText}>{savingId === tracker.id ? '...' : 'Azi'}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export default function TaskDetailScreen({ navigation, route }) {
  const { taskId } = route.params;
  const { user, tasks, categories, toggleTask, toggleSubTask, incrementProposalProgress, recordViceEntry, recordRecycleEntry, deleteTask } = useTask();

  const task = tasks.find((t) => t.id === taskId);
  if (!task) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Task-ul nu a fost găsit.</Text>
      </View>
    );
  }

  const category = categories.find((c) => c.id === task.categoryId);
  const priority = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.medium;

  const isOverdue = !task.completed && isDateOverdue(task.dueDate);

  const formatDate = (iso) => {
    if (!iso) return null;
    return new Date(iso).toLocaleDateString('ro-RO', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatDateTime = (iso) => new Date(iso).toLocaleString('ro-RO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleDelete = () => {
    if (Platform.OS === 'web') {
      // window.confirm funcționează pe web
      if (window.confirm(`Ești sigur că vrei să ștergi "${task.title}"?`)) {
        deleteTask(task.id).then(() => navigation.goBack()).catch((error) => {
          window.alert(error.message || 'Task-ul nu a putut fi șters.');
        });
      }
      return;
    }
    Alert.alert(
      'Șterge task',
      `Ești sigur că vrei să ștergi "${task.title}"?`,
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Șterge',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTask(task.id);
              navigation.goBack();
            } catch (error) {
              Alert.alert('Ștergere eșuată', error.message || 'Task-ul nu a putut fi șters.');
            }
          },
        },
      ]
    );
  };

  const handleToggle = async () => {
    try {
      await toggleTask(task.id);
    } catch (error) {
      Alert.alert('Modificare eșuată', error.message || 'Task-ul nu a putut fi actualizat.');
    }
  };

  const handleOpenMessageComposer = async (channel) => {
    const recipient = channel === 'email'
      ? String(user?.email || '').trim()
      : String(user?.phone || '').trim().replace(/[^\d+]/g, '');
    if (!recipient || (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))) {
      const message = channel === 'email'
        ? 'Adaugă o adresă de e-mail validă în profil înainte de trimitere.'
        : 'Adaugă numărul de telefon în profil înainte de trimitere.';
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert('Date de contact lipsă', message);
      return;
    }

    const body = [
      `Task: ${task.title}`,
      task.description ? `Detalii: ${task.description}` : '',
      task.dueDate ? `Termen: ${formatDateTime(task.dueDate)}` : '',
    ].filter(Boolean).join('\n');
    const encodedBody = encodeURIComponent(body);
    const subject = `TaskManager: ${task.title}`;
    const url = channel === 'email'
      ? Platform.OS === 'web'
        ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodedBody}`
        : `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodedBody}`
      : `sms:${recipient}${Platform.OS === 'ios' ? '&' : '?'}body=${encodedBody}`;
    if (channel === 'email' && Platform.OS === 'web') {
      const emailWindow = window.open(url, '_blank');
      if (emailWindow) emailWindow.opener = null;
      else window.alert('Browserul a blocat fereastra de e-mail. Permite ferestrele pop-up pentru a compune mesajul.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch (error) {
      const message = error.message || 'Aplicația de mesaje nu a putut fi deschisă.';
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert('Trimiterea nu a pornit', message);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Status badge */}
      <View style={[styles.statusBadge, task.completed ? styles.statusDone : styles.statusActive]}>
        <Text style={styles.statusText}>
          {task.completed ? '✅ Finalizat' : isOverdue ? '⚠️ Depășit' : '⏳ În desfășurare'}
        </Text>
      </View>
      {isOverdue ? (
        <View style={styles.overdueBanner}>
          <Text style={styles.overdueBannerText}>
            Termenul-limită a trecut. Alege o nouă dată dacă ai nevoie de prelungire.
          </Text>
          <TouchableOpacity
            style={styles.extendDeadlineButton}
            onPress={() => navigation.navigate('AddTask', { taskId: task.id })}
            accessibilityRole="button"
            accessibilityLabel="Prelungește termenul taskului"
          >
            <Text style={styles.extendDeadlineButtonText}>Prelungește termenul</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Titlu */}
      <Text style={[styles.title, task.completed && styles.titleDone]}>{task.title}</Text>

      {/* Descriere */}
      {task.description ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>📝 Descriere</Text>
          <Text style={styles.description}>{task.description}</Text>
        </View>
      ) : null}

      {/* Info grid */}
      <View style={styles.infoGrid}>
        {/* Prioritate */}
        <View style={[styles.infoCard, { backgroundColor: priority.bg }]}>
          <Text style={styles.infoCardIcon}>{priority.icon}</Text>
          <Text style={styles.infoCardLabel}>Prioritate</Text>
          <Text style={[styles.infoCardValue, { color: priority.color }]}>{priority.label}</Text>
        </View>

        {/* Categorie */}
        {category && (
          <View style={[styles.infoCard, { backgroundColor: category.color + '22' }]}>
            <Text style={styles.infoCardIcon}>{category.icon}</Text>
            <Text style={styles.infoCardLabel}>Categorie</Text>
            <Text style={[styles.infoCardValue, { color: category.color }]}>{category.name}</Text>
          </View>
        )}

        {/* Data scadentă */}
        {task.dueDate && (
          <View style={[styles.infoCard, isOverdue ? styles.overdueCard : styles.normalCard]}>
            <Text style={styles.infoCardIcon}>{isOverdue ? '⚠️' : '📅'}</Text>
            <Text style={styles.infoCardLabel}>Termen-limită</Text>
            <Text style={[styles.infoCardValue, isOverdue && { color: '#E74C3C' }]}>
              {formatDate(task.dueDate)}
            </Text>
          </View>
        )}

        {task.startsAt && (
          <View style={[styles.infoCard, styles.scheduleCard]}>
            <Text style={styles.infoCardIcon}>▶️</Text>
            <Text style={styles.infoCardLabel}>Începe</Text>
            <Text style={styles.infoCardValue}>{formatDateTime(task.startsAt)}</Text>
          </View>
        )}

        {task.endsAt && (
          <View style={[styles.infoCard, styles.scheduleCard]}>
            <Text style={styles.infoCardIcon}>⏹️</Text>
            <Text style={styles.infoCardLabel}>Se termină</Text>
            <Text style={styles.infoCardValue}>{formatDateTime(task.endsAt)}</Text>
          </View>
        )}

        {/* Creat la */}
        <View style={styles.infoCard}>
          <Text style={styles.infoCardIcon}>🕐</Text>
          <Text style={styles.infoCardLabel}>Creat</Text>
          <Text style={styles.infoCardValue}>{formatDate(task.createdAt)}</Text>
        </View>
      </View>

      {getTaskRecurrenceDescription(task, tasks) ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>🔁 Repetarea taskului</Text>
          <Text style={styles.description}>{getTaskRecurrenceDescription(task, tasks)}</Text>
        </View>
      ) : null}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>✉️ Trimite acest task</Text>
        <Text style={styles.description}>
          Pe web se deschide fereastra Gmail de compunere; pe telefon se deschide aplicația implicită de e-mail sau Mesaje. Verifică și confirmă trimiterea în aplicația respectivă.
        </Text>
        <View style={styles.messageActions}>
          <TouchableOpacity
            style={[
              styles.messageButton,
              !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(user?.email || '').trim())
                && styles.messageButtonDisabled,
            ]}
            onPress={() => handleOpenMessageComposer('email')}
            accessibilityState={{
              disabled: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(user?.email || '').trim()),
            }}
            accessibilityRole="button"
          >
            <Text style={styles.messageButtonText}>✉️ E-mail</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.messageButton, !user?.phone && styles.messageButtonDisabled]}
            onPress={() => handleOpenMessageComposer('sms')}
            accessibilityRole="button"
          >
            <Text style={styles.messageButtonText}>💬 SMS</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Finalizat la */}
      {task.completed && task.completedAt && (
        <View style={styles.completedBanner}>
          <Text style={styles.completedText}>
            🎉 Finalizat pe {formatDate(task.completedAt)}
          </Text>
        </View>
      )}

      {task.subTasks?.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>✅ Subtask-uri / activități</Text>
          {task.subTasks.map((item) => {
            const details = getVisibleSubTaskDomainDetails(category?.name, item.domainDetails);
            const planMetrics = getVisibleSubTaskPlanMetrics(category?.name, item.metricValues);
            const healthExercises = details.healthExercises || [];
            const completionMetrics = formatCompletionMetricValues(
              category?.name,
              item.completionReview?.actualMetricValues,
              healthExercises,
            );
            return (
            <View key={item.id} style={styles.subTaskBlock}>
              <TouchableOpacity
                style={styles.subTaskToggle}
                onPress={() => toggleSubTask(task.id, item.id).catch((error) => {
                  if (Platform.OS === 'web') window.alert(error.message || 'Subtask-ul nu a putut fi actualizat.');
                  else Alert.alert('Modificare eșuată', error.message || 'Subtask-ul nu a putut fi actualizat.');
                })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!item.completed }}
                accessibilityLabel={`Marchează ${item.title} ca ${item.completed ? 'nefinalizată' : 'finalizată'}`}
              >
                <Text style={[styles.subTaskCheck, item.completed && styles.subTaskCheckDone]}>
                  {item.completed ? '✓' : '○'}
                </Text>
                <Text style={[
                  styles.description,
                  item.completed && { color: '#22864E', textDecorationLine: 'line-through' },
                ]}>
                  {item.title}
                </Text>
              </TouchableOpacity>
              {item.kind === 'proposal' ? (
                <View style={styles.proposalRow}>
                  <Text style={styles.description}>
                    🎯 Progres: {Number(details.proposalProgress) || 0}/{Number(details.proposalTarget) || 0}
                    {details.proposalPeriodStart ? ` · ${details.proposalPeriodStart}` : ''}
                    {details.proposalPeriodEnd ? ` – ${details.proposalPeriodEnd}` : ''}
                  </Text>
                  {!item.completed && (Number(details.proposalProgress) || 0) < (Number(details.proposalTarget) || 0) ? (
                    <TouchableOpacity
                      style={styles.progressButton}
                      onPress={() => incrementProposalProgress(task.id, item.id).catch((error) => {
                        if (Platform.OS === 'web') window.alert(error.message || 'Progresul nu a putut fi actualizat.');
                        else Alert.alert('Modificare eșuată', error.message || 'Progresul nu a putut fi actualizat.');
                      })}
                      accessibilityRole="button"
                      accessibilityLabel={`Adaugă un pas la ${item.title}`}
                    >
                      <Text style={styles.progressButtonText}>+1</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
              {item.kind === 'vice' && details.vices?.length ? (
                <DailyProgressList
                  icon="🚭"
                  taskId={task.id}
                  subTask={item}
                  trackers={details.vices}
                  onRecord={recordViceEntry}
                  getCurrent={getViceCurrentAmount}
                  getPercent={getViceProgressPercent}
                />
              ) : null}
              {item.kind === 'recycle' && details.recycleProgress?.length ? (
                <DailyProgressList
                  icon="♻️"
                  taskId={task.id}
                  subTask={item}
                  trackers={details.recycleProgress}
                  onRecord={recordRecycleEntry}
                  getCurrent={getRecycleCurrentAmount}
                  getPercent={getRecycleProgressPercent}
                />
              ) : null}
              {item.startsAt && item.endsAt ? (
                <Text style={styles.description}>
                  Interval: {formatDateTime(item.startsAt)} – {formatDateTime(item.endsAt)}
                </Text>
              ) : null}
              {item.details ? <Text style={styles.description}>Detalii: {item.details}</Text> : null}
              {details.location ? (
                <Text style={styles.description}>Locație: {details.location}</Text>
              ) : null}
              {details.hotelName ? (
                <Text style={styles.description}>Cazare: {details.hotelName}</Text>
              ) : null}
              {details.activities ? (
                <Text style={styles.description}>Activitate: {details.activities}</Text>
              ) : null}
              {details.bookTitle ? (
                <Text style={styles.description}>Carte: {details.bookTitle}</Text>
              ) : null}
              {details.pagesRead != null ? (
                <Text style={styles.description}>
                  Pagini: {details.pagesRead}{details.totalPages ? `/${details.totalPages}` : ''}
                </Text>
              ) : null}
              {details.studyMinutes != null ? (
                <Text style={styles.description}>Timp de studiu: {details.studyMinutes} minute</Text>
              ) : null}
              {item.kind === 'course' && details.courses?.length ? (
                <>
                  {details.courses.map((course, index) => {
                    const courseTotal = getCourseTotalCost(course);
                    return (
                      <Text key={course.id || index} style={styles.description}>
                        🎓 {course.name || 'Curs'}{course.location ? ` · ${course.location}` : ''}{course.days ? ` · ${course.days} zile` : ''}{course.hours ? ` ${course.hours}h` : ''}{courseTotal > 0 ? ` · ${courseTotal.toFixed(2)} lei` : ''}
                      </Text>
                    );
                  })}
                </>
              ) : null}
              {details.mealName ? (
                <Text style={styles.description}>Mâncare pregătită: {details.mealName}</Text>
              ) : null}
              {details.meetingWith ? (
                <Text style={styles.description}>Persoană întâlnită: {details.meetingWith}</Text>
              ) : null}
              {details.giftName ? (
                <Text style={styles.description}>Cadou: {details.giftName}</Text>
              ) : null}
              {details.giftStore ? (
                <Text style={styles.description}>Magazin: {details.giftStore}</Text>
              ) : null}
              {details.giftPrice != null ? (
                <Text style={styles.description}>Preț: {details.giftPrice} lei</Text>
              ) : null}
              {details.shoppingItems?.length ? (
                <>
                  {details.shoppingItems.map((product, index) => (
                    <Text key={`${product.name}-${index}`} style={styles.description}>
                      {product.name}{product.quantity ? ` · ${product.quantity}` : ''}{product.unitPrice != null ? ` · ${product.unitPrice} lei/unitate` : ''}{product.estimatedPrice != null ? ` · ${Number(product.estimatedPrice).toFixed(2)} lei` : ''}
                    </Text>
                  ))}
                  <Text style={styles.description}>
                    Total planificat: {Number(details.plannedTotalCost || 0).toFixed(2)} lei
                  </Text>
                </>
              ) : null}
              {normalizeCategory(category?.name) === 'sanatate'
                && item.kind === 'medication'
                && item.medication ? (
                normalizeMedicationPlans(item.medication).map((medication) => (
                  <Text key={medication.id} style={styles.description}>
                    💊 {medication.name} · {formatMedicationDose(medication)} · {medication.times.join(', ')} · {medication.startDate} – {medication.endDate}
                  </Text>
                ))
              ) : null}
              {healthExercises.map((exercise) => {
                const exercisePlan = getHealthExercisePlan([exercise]);
                const actual = item.completionReview?.actualMetricValues || {};
                const actualResult = getHealthExerciseCompletionDetails(exercise, actual);
                return (
                  <Text key={exercise.id} style={styles.description}>
                    Exercițiu: {exercise.name} · {exercise.repsPerRound} repetări × {exercise.rounds} serii ({exercisePlan.repetitions} repetări în total) · {exercise.secondsPerRound} sec./serie · pauză {exercise.pauseSeconds} sec. · {Math.ceil(exercisePlan.durationSeconds)} sec. planificate
                    {actualResult.repetitions != null ? ` · realizat: ${actualResult.repetitions} repetări` : ''}
                    {actualResult.durationSeconds != null ? ` în ${actualResult.durationSeconds} sec.` : ''}
                  </Text>
                );
              })}
              {Object.keys(planMetrics).length ? (
                <Text style={styles.description}>
                  Plan: {formatMetricValues(planMetrics)}
                </Text>
              ) : null}
              {item.completionReview ? (
                <>
                  <Text style={styles.description}>
                    {item.completionReview.completed ? 'Finalizat' : 'Nefinalizat'} la {formatDateTime(item.completionReview.reviewedAt)}
                  </Text>
                  {completionMetrics ? (
                    <Text style={styles.description}>
                      Realizat: {completionMetrics}
                    </Text>
                  ) : null}
                  {item.trackingMetrics?.weightKg && getWeightChangeText(item) ? (
                    <Text style={styles.description}>{getWeightChangeText(item)}</Text>
                  ) : null}
                  {normalizeCategory(category?.name) === 'cumparaturi'
                    && !!item.completionReview.actualShoppingItems?.length ? (
                    <Text style={styles.description}>
                      Cumpărat: {item.completionReview.actualShoppingItems.map((product) => `${product.name}${product.quantity ? ` (${product.quantity})` : ''}${product.estimatedPrice != null ? ` — ${product.estimatedPrice.toFixed(2)} lei` : ''}`).join(', ')}
                    </Text>
                  ) : null}
                  {item.completionReview.note ? (
                    <Text style={styles.description}>Cum a fost: {item.completionReview.note}</Text>
                  ) : null}
                </>
              ) : null}
            </View>
          );
          })}
        </View>
      ) : null}

      {task.attachments?.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>📎 Atașamente</Text>
          {task.attachments.map((attachment) => (
            <TouchableOpacity
              key={attachment.id}
              onPress={() => downloadAttachment(attachment).catch((error) => {
                if (Platform.OS === 'web') window.alert(error.message);
                else Alert.alert('Descărcare eșuată', error.message);
              })}
              accessibilityRole="button"
            >
              <Text style={styles.description}>
                {attachment.type === 'image' ? '🖼️' : '📄'} {attachment.name} · Descarcă
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {/* Reminder */}
      {task.hasReminder && task.reminderAt && (
        <View style={styles.reminderBadge}>
          <Text style={styles.reminderText}>
            🔔 Reminder la {formatDateTime(task.reminderAt)}
          </Text>
        </View>
      )}

      <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.btn, styles.toggleBtn]}
            onPress={handleToggle}
            accessibilityRole="button"
            accessibilityLabel={task.completed ? 'Marchează ca nefinalizat' : 'Marchează ca finalizat'}
          >
            <Text style={styles.toggleBtnText}>
              {task.completed ? '↩️ Marchează ca activ' : '✅ Marchează finalizat'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.editBtn]}
            onPress={() => navigation.navigate('AddTask', { taskId: task.id })}
            accessibilityRole="button"
            accessibilityLabel="Editează task"
          >
            <Text style={styles.editBtnText}>✏️ Editează</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.deleteBtn]}
            onPress={handleDelete}
            accessibilityRole="button"
            accessibilityLabel="Șterge task"
          >
            <Text style={styles.deleteBtnText}>🗑️ Șterge</Text>
          </TouchableOpacity>
        </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  content: { padding: 20, paddingBottom: 40 },
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFoundText: { color: '#7B8AB8', fontSize: 16 },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 16,
  },
  statusDone: { backgroundColor: '#E8F8EF' },
  statusActive: { backgroundColor: '#E8EDFF' },
  statusText: { fontSize: 13, fontWeight: '700' },
  overdueBanner: {
    backgroundColor: '#FDECEA',
    borderWidth: 1,
    borderColor: '#F5B7B1',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  overdueBannerText: { color: '#A93226', fontSize: 13, lineHeight: 18, marginBottom: 10 },
  extendDeadlineButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E74C3C',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  extendDeadlineButtonText: { color: '#C0392B', fontWeight: '700', fontSize: 13 },
  title: { fontSize: 24, fontWeight: '800', color: '#2C3E6B', marginBottom: 16 },
  titleDone: { textDecorationLine: 'line-through', color: '#9B8AB8' },
  section: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E8EDFF',
  },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#5A6A9A', marginBottom: 6 },
  description: { fontSize: 15, color: '#4A5568', lineHeight: 22 },
  messageActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  messageButton: {
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#D5DEFF',
  },
  messageButtonDisabled: { opacity: 0.65 },
  messageButtonText: { color: '#3556D8', fontWeight: '700', fontSize: 14 },
  subTaskBlock: { marginTop: 8 },
  subTaskToggle: { flexDirection: 'row', alignItems: 'center', minHeight: 32, gap: 8 },
  subTaskCheck: { width: 22, color: '#7B8AB8', fontSize: 18, fontWeight: '700' },
  subTaskCheckDone: { color: '#27AE60' },
  proposalRow: { marginTop: 4, marginBottom: 6 },
  progressButton: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#4A6CF7',
  },
  progressButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  viceList: { marginTop: 4, marginBottom: 8 },
  viceCard: {
    backgroundColor: '#FFF7EE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F6D8B8',
  },
  viceTitle: { fontSize: 14, fontWeight: '800', color: '#B9600F', marginBottom: 4 },
  viceBarBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F1E3D3',
    overflow: 'hidden',
    marginTop: 6,
  },
  viceBarFill: { height: 8, borderRadius: 4, backgroundColor: '#E67E22' },
  viceChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    marginTop: 10,
    minHeight: 78,
  },
  viceChartCol: { alignItems: 'center', justifyContent: 'flex-end', minWidth: 18 },
  viceChartValue: { fontSize: 9, color: '#4A6CF7', fontWeight: '700', marginBottom: 1 },
  viceChartBar: { width: 12, borderRadius: 3, backgroundColor: '#4A6CF7' },
  viceChartLabel: { fontSize: 9, color: '#7B8AB8', marginTop: 2 },
  viceInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  viceInput: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#F6D8B8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#2C3E6B',
  },
  viceSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 16,
    backgroundColor: '#E67E22',
  },
  viceSaveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  infoCard: {
    backgroundColor: '#F8FAFF',
    borderRadius: 14,
    padding: 14,
    minWidth: '46%',
    flex: 1,
    borderWidth: 1,
    borderColor: '#E8EDFF',
  },
  overdueCard: { backgroundColor: '#FDECEA', borderColor: '#F5B7B1' },
  normalCard: { backgroundColor: '#F8FAFF', borderColor: '#E8EDFF' },
  scheduleCard: { backgroundColor: '#E8F8EF', borderColor: '#B7E4C7' },
  infoCardIcon: { fontSize: 20, marginBottom: 4 },
  infoCardLabel: { fontSize: 11, color: '#9BA8C0', fontWeight: '600', marginBottom: 2 },
  infoCardValue: { fontSize: 14, fontWeight: '700', color: '#2C3E6B' },
  completedBanner: {
    backgroundColor: '#E8F8EF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    alignItems: 'center',
  },
  completedText: { color: '#27AE60', fontWeight: '600', fontSize: 14 },
  reminderBadge: {
    backgroundColor: '#FEF5E7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    alignItems: 'center',
  },
  reminderText: { color: '#F5A623', fontWeight: '600', fontSize: 13 },
  actions: { gap: 10 },
  btn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  toggleBtn: { backgroundColor: '#4A6CF7' },
  toggleBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  editBtn: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#4A6CF7' },
  editBtnText: { color: '#4A6CF7', fontWeight: '700', fontSize: 15 },
  deleteBtn: { backgroundColor: '#FDECEA', borderWidth: 1.5, borderColor: '#E74C3C' },
  deleteBtnText: { color: '#E74C3C', fontWeight: '700', fontSize: 15 },
});
