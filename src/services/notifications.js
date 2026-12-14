/**
 * Serviciu notificări locale pentru taskuri și doze de medicamente.
 * Funcționează pe Android și iOS. Pe web afișează o notificare browser dacă e permisă.
 */
import { Platform } from 'react-native';
import { formatMedicationDose, normalizeMedicationPlans } from '../utils/medicationPlans';
import { normalizeVices, normalizeRecycleProgress } from '../utils/subTaskPlans';

// Importăm condițional — expo-notifications nu există pe web
let Notifications = null;
let Device = null;
const webNotificationTimers = new Map();
const androidChannelPromises = new Map();
const MEDICATION_NOTIFICATION_WINDOW = 60;
const MAX_WEB_NOTIFICATION_TIMEOUT = 2147483647;

if (Platform.OS !== 'web') {
  Notifications = require('expo-notifications');
  Device = require('expo-device');
}

async function ensureAndroidNotificationChannel(channelId = 'taskmanager', vibrate = true, sound = true) {
  if (Platform.OS !== 'android' || !Notifications) return;
  if (!androidChannelPromises.has(channelId)) {
    const channelPromise = Notifications.setNotificationChannelAsync(channelId, {
      name: channelId === 'taskmanager' ? 'TaskManager' : 'TaskManager alerte',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: vibrate ? [0, 250, 250, 250] : [],
      lightColor: '#4A6CF7',
      sound: sound ? 'default' : null,
    }).catch((error) => {
      androidChannelPromises.delete(channelId);
      throw error;
    });
    androidChannelPromises.set(channelId, channelPromise);
  }
  await androidChannelPromises.get(channelId);
}

function getLocalNotificationOptions(task) {
  const methods = task.domainDetails?.notificationMethods || ['device'];
  const usesDevice = methods.includes('device') || methods.includes('vibrate');
  return {
    shouldSchedule: usesDevice,
    vibrate: usesDevice,
    sound: false,
    channelId: `taskmanager-device-${usesDevice ? 'vibrate' : 'silent'}`,
  };
}

const DAILY_REMINDER_MAX_DAYS = 30;

function formatTimeRo(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
}

function getSubTaskTitles(task) {
  return (task.subTasks || [])
    .map((item) => (typeof item === 'string' ? item : item?.title))
    .filter((title) => typeof title === 'string' && title.trim().length > 0);
}

/**
 * Mesajul standard al notificării:
 * „La ora HH:MM aveți de făcut taskul «X», care are subtaskurile: a, b, c.
 *  Taskul începe la ora HH:MM și se termină la ora HH:MM.”
 */
export function buildTaskNotificationBody(task, referenceTime = new Date()) {
  const startLabel = formatTimeRo(task.startsAt) || formatTimeRo(task.dueDate);
  const endLabel = formatTimeRo(task.endsAt);
  const timeLabel = formatTimeRo(referenceTime) || startLabel;
  const parts = [`La ora ${timeLabel} aveți de făcut taskul „${task.title}”.`];

  const subTaskTitles = getSubTaskTitles(task);
  if (subTaskTitles.length) {
    parts.push(`Subtaskuri: ${subTaskTitles.join(', ')}.`);
  }
  if (startLabel) {
    parts.push(endLabel
      ? `Taskul începe la ora ${startLabel} și se termină la ora ${endLabel}.`
      : `Taskul începe la ora ${startLabel}.`);
  }
  return parts.join(' ');
}

function parseReminderTime(value) {
  const match = String(value || '').match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return { hour: 18, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

/**
 * Reminderul zilnic rulează în fereastra taskului:
 *  - cu dată de început și termen: de la început până la termen;
 *  - doar cu dată de început: 30 de zile de la început;
 *  - doar cu termen: de azi până la termen (taskurile fără dată de început
 *    se leagă automat de reminderul zilnic până la scadență).
 */
export function getDailyReminderConfig(task) {
  if (!task || task.completed) return null;
  if (task.dailyReminderEnabled === false) return null;

  const methods = task.domainDetails?.notificationMethods || ['device'];
  const usesDevice = methods.includes('device') || methods.includes('vibrate');
  if (!usesDevice) return null;

  const startSource = task.startsAt || task.reminderWindowStart || null;
  const endSource = task.dueDate || task.endsAt || task.reminderWindowEnd || null;
  if (!startSource && !endSource) return null;

  const now = new Date();
  const start = startSource ? new Date(startSource) : new Date(now);
  const end = endSource ? new Date(endSource) : null;
  if (Number.isNaN(start.getTime())) return null;
  if (end && Number.isNaN(end.getTime())) return null;

  const windowStart = start;
  const windowEnd = end || new Date(start.getTime() + DAILY_REMINDER_MAX_DAYS * 86400000);
  if (windowEnd < now) return null;

  const { hour, minute } = parseReminderTime(
    task.dailyReminderTime || task.domainDetails?.dailyReminderTime,
  );

  return { start: windowStart, end: windowEnd, hour, minute, methods };
}

const REMINDER_OFFSET_UNITS = ['days', 'weeks', 'months', 'years'];

/**
 * Reminder personalizat: „cu X zile/luni/ani înainte de început sau de final”.
 * Funcționează și pentru seriile cu repetiție ciclică — fiecare apariție viitoare
 * primește propriul reminder, calculat față de data ei.
 */
export function getReminderOffsetConfig(task) {
  if (!task || task.completed) return null;
  const offset = task.reminderOffset || task.domainDetails?.reminderOffset;
  if (!offset) return null;
  const amount = Number(offset.amount);
  if (!(amount > 0)) return null;
  const unit = REMINDER_OFFSET_UNITS.includes(offset.unit) ? offset.unit : 'days';
  const anchor = offset.anchor === 'end' ? 'end' : 'start';

  const methods = task.domainDetails?.notificationMethods || ['device'];
  const usesDevice = Array.isArray(methods)
    && (methods.includes('device') || methods.includes('vibrate'));
  if (!usesDevice) return null;

  const { hour, minute } = parseReminderTime(offset.time || '09:00');
  return { amount, unit, anchor, hour, minute };
}

function subtractReminderOffset(value, amount, unit) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (unit === 'days') {
    date.setDate(date.getDate() - amount);
  } else if (unit === 'weeks') {
    date.setDate(date.getDate() - 7 * amount);
  } else if (unit === 'months') {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() - amount);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  } else if (unit === 'years') {
    const month = date.getMonth();
    const day = date.getDate();
    date.setDate(1);
    date.setFullYear(date.getFullYear() - amount);
    date.setMonth(month);
    const lastDay = new Date(date.getFullYear(), month + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return date;
}

// Data de referință (început sau termen) pentru apariția curentă a taskului.
// Fiecare apariție din seria ciclică își programează propriul reminder, astfel
// încât seria primește un reminder înaintea fiecărei apariții, fără duplicate.
function getReminderAnchorValue(task, anchor) {
  const baseKey = anchor === 'end'
    ? (task.dueDate ? 'dueDate' : (task.endsAt ? 'endsAt' : null))
    : (task.startsAt ? 'startsAt' : (task.dueDate ? 'dueDate' : null));
  const baseValue = baseKey ? task[baseKey] : null;
  if (!baseValue || Number.isNaN(new Date(baseValue).getTime())) return null;
  return baseValue;
}

async function scheduleOffsetReminderNotifications(task, options) {
  const config = getReminderOffsetConfig(task);
  if (!config || !options.shouldSchedule) return [];

  const anchorValue = getReminderAnchorValue(task, config.anchor);
  if (!anchorValue) return [];

  const unitLabels = { days: 'zile', weeks: 'săptămâni', months: 'luni', years: 'ani' };
  const anchorLabel = config.anchor === 'end' ? 'termenul' : 'începutul';
  const body = `Mai sunt ${config.amount} ${unitLabels[config.unit]} până la ${anchorLabel} taskului „${task.title}”.`;

  const now = new Date();
  const notifyAt = subtractReminderOffset(anchorValue, config.amount, config.unit);
  if (!notifyAt) return [];
  notifyAt.setHours(config.hour, config.minute, 0, 0);
  if (notifyAt <= now) return [];

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return [];
  await ensureAndroidNotificationChannel(options.channelId, options.vibrate, options.sound);

  if (Platform.OS === 'web') {
    if (!('Notification' in window) || Notification.permission !== 'granted') return [];
    const key = `${task.id}:offset:${notifyAt.getTime()}`;
    return [scheduleWebNotificationAt(key, notifyAt, `⏳ ${task.title}`, body)];
  }
  if (!Notifications) return [];
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `⏳ ${task.title}`,
      body,
      sound: options.sound,
      priority: Notifications.AndroidNotificationPriority.HIGH,
      data: { taskId: task.id, reminderOffset: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: notifyAt,
      channelId: options.channelId,
    },
  });
  return [notificationId];
}

function showWebNotification(title, body) {
  new Notification(title, { body, icon: '/icon-192.png' });
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate([0, 250, 250, 250]);
  }
}

function scheduleWebNotificationAt(key, notifyAt, title, body) {
  const previousTimer = webNotificationTimers.get(key);
  if (previousTimer !== undefined) clearTimeout(previousTimer);

  const notify = () => {
    const remaining = notifyAt.getTime() - Date.now();
    if (remaining > 0) {
      const timerId = setTimeout(notify, Math.min(remaining, MAX_WEB_NOTIFICATION_TIMEOUT));
      webNotificationTimers.set(key, timerId);
      return;
    }
    webNotificationTimers.delete(key);
    if ('Notification' in window && Notification.permission === 'granted') {
      showWebNotification(title, body);
    }
  };
  notify();
  return `web-${webNotificationTimers.get(key)}`;
}

const PROPOSAL_NOTIFICATION_WINDOW = 60;

function getProposalReminderConfig(subTask) {
  const details = subTask?.domainDetails || {};
  const startRaw = details.proposalPeriodStart;
  const endRaw = details.proposalPeriodEnd;
  const time = details.proposalReminderTime;
  if (!startRaw || !endRaw || !time) return null;
  const start = new Date(`${startRaw}T00:00:00`);
  const end = new Date(`${endRaw}T23:59:59`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const [hour, minute] = String(time).split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { start, end, hour, minute };
}

const VICE_NOTIFICATION_WINDOW = 60;

function getViceReminderConfig(subTask) {
  const vice = normalizeVices(subTask?.domainDetails)
    .find((item) => item.periodStart && item.periodEnd && item.reminderTime);
  if (!vice) return null;
  const start = new Date(`${vice.periodStart}T00:00:00`);
  const end = new Date(`${vice.periodEnd}T23:59:59`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const [hour, minute] = String(vice.reminderTime).split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { start, end, hour, minute };
}

const RECYCLE_NOTIFICATION_WINDOW = 60;

function getRecycleReminderConfig(subTask) {
  const tracker = normalizeRecycleProgress(subTask?.domainDetails)
    .find((item) => item.periodStart && item.periodEnd && item.reminderTime);
  if (!tracker) return null;
  const start = new Date(`${tracker.periodStart}T00:00:00`);
  const end = new Date(`${tracker.periodEnd}T23:59:59`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  const [hour, minute] = String(tracker.reminderTime).split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { start, end, hour, minute };
}

async function scheduleSubTaskNotifications(task, options) {
  const scheduledIds = [];
  const subTasks = (task.subTasks || []).filter((item) => {
    if (typeof item === 'string' || item.completed) return false;
    if (item.kind === 'medication') {
      return normalizeMedicationPlans(item.medication).some((medication) =>
        medication.startDate && medication.endDate && medication.times.length,
      );
    }
    if (item.kind === 'proposal') {
      return Boolean(getProposalReminderConfig(item));
    }
    if (item.kind === 'vice') {
      return Boolean(getViceReminderConfig(item));
    }
    if (item.kind === 'recycle') {
      return Boolean(getRecycleReminderConfig(item));
    }
    return Boolean(item.startsAt);
  });
  if (!options.shouldSchedule || !subTasks.length) return scheduledIds;
  let scheduledMedicationCount = 0;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return scheduledIds;
  await ensureAndroidNotificationChannel(options.channelId, options.vibrate, options.sound);

  for (const subTask of subTasks) {
    if (subTask.kind === 'medication') {
      const medications = normalizeMedicationPlans(subTask.medication);
      for (const medication of medications) {
        const start = new Date(`${medication.startDate}T00:00:00`);
        const end = new Date(`${medication.endDate}T23:59:59`);
        const now = new Date();
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < now) continue;
        for (let day = new Date(Math.max(start.getTime(), new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime())); day <= end; day.setDate(day.getDate() + 1)) {
          for (const time of medication.times) {
            if (scheduledMedicationCount >= MEDICATION_NOTIFICATION_WINDOW) break;
            const [hour, minute] = time.split(':').map(Number);
            const notifyAt = new Date(day);
            notifyAt.setHours(hour, minute, 0, 0);
            if (notifyAt <= now) continue;
            const body = `${formatMedicationDose(medication)} · ${task.title}`;
            if (Platform.OS === 'web') {
              if (!('Notification' in window) || Notification.permission !== 'granted') continue;
              const key = `${task.id}:${subTask.id}:${medication.id}:${notifyAt.getTime()}`;
              scheduledIds.push(scheduleWebNotificationAt(key, notifyAt, `💊 ${medication.name}`, body));
            } else if (Notifications) {
              const notificationId = await Notifications.scheduleNotificationAsync({
                content: {
                  title: `💊 ${medication.name}`,
                  body,
                  sound: options.sound,
                  priority: Notifications.AndroidNotificationPriority.HIGH,
                  data: { taskId: task.id, subTaskId: subTask.id, medicationId: medication.id },
                },
                trigger: {
                  type: Notifications.SchedulableTriggerInputTypes.DATE,
                  date: notifyAt,
                  channelId: options.channelId,
                },
              });
              scheduledIds.push(notificationId);
            }
            scheduledMedicationCount += 1;
          }
          if (scheduledMedicationCount >= MEDICATION_NOTIFICATION_WINDOW) break;
        }
        if (scheduledMedicationCount >= MEDICATION_NOTIFICATION_WINDOW) break;
      }
      continue;
    }

    if (subTask.kind === 'proposal') {
      const config = getProposalReminderConfig(subTask);
      if (config) {
        const details = subTask.domainDetails || {};
        const target = Number(details.proposalTarget) || 0;
        const progress = Number(details.proposalProgress) || 0;
        const progressText = target > 0 ? ` · progres ${progress}/${target}` : '';
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const firstDay = new Date(Math.max(config.start.getTime(), todayStart));
        let scheduledProposalCount = 0;
        for (let day = firstDay; day <= config.end; day.setDate(day.getDate() + 1)) {
          if (scheduledProposalCount >= PROPOSAL_NOTIFICATION_WINDOW) break;
          const notifyAt = new Date(day);
          notifyAt.setHours(config.hour, config.minute, 0, 0);
          if (notifyAt <= now) continue;
          const body = `Propunere „${subTask.title}”${progressText}. Nu uita să continui progresul.`;
          if (Platform.OS === 'web') {
            if (!('Notification' in window) || Notification.permission !== 'granted') continue;
            const key = `${task.id}:${subTask.id}:proposal:${notifyAt.getTime()}`;
            scheduledIds.push(scheduleWebNotificationAt(key, notifyAt, `🎯 ${subTask.title}`, body));
          } else if (Notifications) {
            const notificationId = await Notifications.scheduleNotificationAsync({
              content: {
                title: `🎯 ${subTask.title}`,
                body,
                sound: options.sound,
                priority: Notifications.AndroidNotificationPriority.HIGH,
                data: { taskId: task.id, subTaskId: subTask.id },
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: notifyAt,
                channelId: options.channelId,
              },
            });
            scheduledIds.push(notificationId);
          }
          scheduledProposalCount += 1;
        }
        continue;
      }
    }

    if (subTask.kind === 'vice') {
      const config = getViceReminderConfig(subTask);
      if (config) {
        const vices = normalizeVices(subTask.domainDetails);
        const names = vices.map((vice) => vice.name).filter(Boolean).join(', ');
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const firstDay = new Date(Math.max(config.start.getTime(), todayStart));
        let scheduledViceCount = 0;
        for (let day = firstDay; day <= config.end; day.setDate(day.getDate() + 1)) {
          if (scheduledViceCount >= VICE_NOTIFICATION_WINDOW) break;
          const notifyAt = new Date(day);
          notifyAt.setHours(config.hour, config.minute, 0, 0);
          if (notifyAt <= now) continue;
          const body = `Notează cantitatea de azi${names ? ` pentru: ${names}` : ''}.`;
          if (Platform.OS === 'web') {
            if (!('Notification' in window) || Notification.permission !== 'granted') continue;
            const key = `${task.id}:${subTask.id}:vice:${notifyAt.getTime()}`;
            scheduledIds.push(scheduleWebNotificationAt(key, notifyAt, `🚭 ${subTask.title}`, body));
          } else if (Notifications) {
            const notificationId = await Notifications.scheduleNotificationAsync({
              content: {
                title: `🚭 ${subTask.title}`,
                body,
                sound: options.sound,
                priority: Notifications.AndroidNotificationPriority.HIGH,
                data: { taskId: task.id, subTaskId: subTask.id },
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: notifyAt,
                channelId: options.channelId,
              },
            });
            scheduledIds.push(notificationId);
          }
          scheduledViceCount += 1;
        }
        continue;
      }
    }

    if (subTask.kind === 'recycle') {
      const config = getRecycleReminderConfig(subTask);
      if (config) {
        const trackers = normalizeRecycleProgress(subTask.domainDetails);
        const names = trackers.map((item) => item.name).filter(Boolean).join(', ');
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const firstDay = new Date(Math.max(config.start.getTime(), todayStart));
        let scheduledRecycleCount = 0;
        for (let day = firstDay; day <= config.end; day.setDate(day.getDate() + 1)) {
          if (scheduledRecycleCount >= RECYCLE_NOTIFICATION_WINDOW) break;
          const notifyAt = new Date(day);
          notifyAt.setHours(config.hour, config.minute, 0, 0);
          if (notifyAt <= now) continue;
          const body = `Notează cantitatea reciclată de azi${names ? ` pentru: ${names}` : ''}.`;
          if (Platform.OS === 'web') {
            if (!('Notification' in window) || Notification.permission !== 'granted') continue;
            const key = `${task.id}:${subTask.id}:recycle:${notifyAt.getTime()}`;
            scheduledIds.push(scheduleWebNotificationAt(key, notifyAt, `♻️ ${subTask.title}`, body));
          } else if (Notifications) {
            const notificationId = await Notifications.scheduleNotificationAsync({
              content: {
                title: `♻️ ${subTask.title}`,
                body,
                sound: options.sound,
                priority: Notifications.AndroidNotificationPriority.HIGH,
                data: { taskId: task.id, subTaskId: subTask.id },
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: notifyAt,
                channelId: options.channelId,
              },
            });
            scheduledIds.push(notificationId);
          }
          scheduledRecycleCount += 1;
        }
        continue;
      }
    }

    const notifyAt = new Date(subTask.startsAt);
    if (Number.isNaN(notifyAt.getTime()) || notifyAt <= new Date()) continue;
    const body = `Începe subtaskul „${subTask.title}”. ${buildTaskNotificationBody(task, notifyAt)}`;
    if (Platform.OS === 'web') {
      if (!('Notification' in window) || Notification.permission !== 'granted') continue;
      const key = `${task.id}:${subTask.id}:start`;
      scheduledIds.push(scheduleWebNotificationAt(key, notifyAt, `⏰ ${task.title}`, body));
    } else if (Notifications) {
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: `⏰ ${task.title}`,
          body,
          sound: options.sound,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data: { taskId: task.id, subTaskId: subTask.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: notifyAt,
          channelId: options.channelId,
        },
      });
      scheduledIds.push(notificationId);
    }
  }
  return scheduledIds;
}

async function scheduleAutomaticDeadlineNotification(task, options) {
  if (!task.dueDate || task.completed || !options.shouldSchedule) return null;
  const deadline = new Date(task.dueDate);
  if (Number.isNaN(deadline.getTime())) return null;

  const notifyAt = new Date(deadline);
  notifyAt.setHours(18, 0, 0, 0);
  if (notifyAt <= new Date()) return null;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;
  await ensureAndroidNotificationChannel(options.channelId, options.vibrate, options.sound);

  const body = `${buildTaskNotificationBody(task, notifyAt)} Astăzi este termenul-limită.`;
  if (Platform.OS === 'web') {
    const key = `${task.id}:deadline`;
    const previousTimer = webNotificationTimers.get(key);
    if (previousTimer !== undefined) clearTimeout(previousTimer);

    const notify = () => {
      const remaining = notifyAt.getTime() - Date.now();
      if (remaining > 0) {
        const timerId = setTimeout(notify, Math.min(remaining, MAX_WEB_NOTIFICATION_TIMEOUT));
        webNotificationTimers.set(key, timerId);
        return;
      }
      webNotificationTimers.delete(key);
      if ('Notification' in window && Notification.permission === 'granted') {
        showWebNotification(`⏰ Termen-limită: ${task.title}`, body);
      }
    };
    notify();
    return `web-${webNotificationTimers.get(key)}`;
  }

  if (!Notifications) return null;
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `⏰ Termen-limită: ${task.title}`,
      body,
      sound: options.sound,
      priority: Notifications.AndroidNotificationPriority.HIGH,
      data: { taskId: task.id, deadline: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: notifyAt,
      channelId: options.channelId,
    },
  });
  return notificationId;
}

async function scheduleDailyReminderNotifications(task, options) {
  const config = getDailyReminderConfig(task);
  if (!config || !options.shouldSchedule) return [];

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return [];
  await ensureAndroidNotificationChannel(options.channelId, options.vibrate, options.sound);

  const scheduledIds = [];
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cursor = new Date(Math.max(config.start.getTime(), today.getTime()));
  let scheduledDays = 0;

  while (cursor <= config.end && scheduledDays < DAILY_REMINDER_MAX_DAYS) {
    const notifyAt = new Date(cursor);
    notifyAt.setHours(config.hour, config.minute, 0, 0);
    const dateKey = `${notifyAt.getFullYear()}-${notifyAt.getMonth() + 1}-${notifyAt.getDate()}`;
    if (notifyAt > now) {
      const body = buildTaskNotificationBody(task, notifyAt);
      if (Platform.OS === 'web') {
        if ('Notification' in window && Notification.permission === 'granted') {
          const key = `${task.id}:daily:${dateKey}`;
          scheduledIds.push(
            scheduleWebNotificationAt(key, notifyAt, `🔔 Reminder zilnic: ${task.title}`, body),
          );
        }
      } else if (Notifications) {
        const notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: `🔔 Reminder zilnic: ${task.title}`,
            body,
            sound: options.sound,
            priority: Notifications.AndroidNotificationPriority.HIGH,
            data: { taskId: task.id, dailyReminder: true, dateKey },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: notifyAt,
            channelId: options.channelId,
          },
        });
        scheduledIds.push(notificationId);
      }
    }
    scheduledDays += 1;
    cursor.setDate(cursor.getDate() + 1);
  }

  return scheduledIds;
}

// Setează cum arată notificarea când aplicația e în prim-plan
if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Cere permisiunea utilizatorului pentru notificări.
 * Returnează true dacă e acordată.
 */
export async function requestNotificationPermission() {
  if (Platform.OS === 'web') {
    // Web — Notification API browser
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  if (!Notifications || !Device) return false;

  // Pe simulator notificările nu funcționează complet
  if (!Device.isDevice) return false;

  try {
    await ensureAndroidNotificationChannel();
  } catch (error) {
    console.warn('Canalul de notificări Android nu a putut fi configurat:', error.message);
    return false;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === 'granted') return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/**
 * Programează o notificare locală pentru un task la data scadentă.
 * Returnează ID-ul notificării sau null dacă nu s-a putut programa.
 */
export async function scheduleTaskNotification(task) {
  const notificationOptions = getLocalNotificationOptions(task);
  const deadlineNotificationId = await scheduleAutomaticDeadlineNotification(task, notificationOptions);
  const subTaskNotificationIds = await scheduleSubTaskNotifications(task, notificationOptions);
  const dailyNotificationIds = await scheduleDailyReminderNotifications(task, notificationOptions);
  const offsetNotificationIds = await scheduleOffsetReminderNotifications(task, notificationOptions);
  const firstScheduled = () =>
    subTaskNotificationIds[0] || offsetNotificationIds[0] || dailyNotificationIds[0] || deadlineNotificationId;
  if (task.reminderAt && task.hasReminder) {
    const exactNotifyAt = new Date(task.reminderAt);
    if (exactNotifyAt <= new Date()) {
      return firstScheduled();
    }
    if (!notificationOptions.shouldSchedule) {
      return firstScheduled();
    }
    if (Platform.OS === 'web') {
      const key = `${task.id}:parent`;
      const scheduleExactNotification = () => {
        const remaining = exactNotifyAt.getTime() - Date.now();
        if (remaining > 0) {
          const timerId = setTimeout(
            scheduleExactNotification,
            Math.min(remaining, MAX_WEB_NOTIFICATION_TIMEOUT),
          );
          webNotificationTimers.set(key, timerId);
          return;
        }
        webNotificationTimers.delete(key);
        if ('Notification' in window && Notification.permission === 'granted') {
          showWebNotification(`⏰ ${task.title}`, 'Reminder exact configurat pentru acest task.');
        }
      };
      scheduleExactNotification();
      return `web-${webNotificationTimers.get(key)}`;
    }
    if (Notifications) {
      const hasPermission = await requestNotificationPermission();
      if (!hasPermission) return null;
      await ensureAndroidNotificationChannel(
        notificationOptions.channelId,
        notificationOptions.vibrate,
        notificationOptions.sound,
      );
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: `⏰ ${task.title}`,
          body: buildTaskNotificationBody(task, exactNotifyAt),
          sound: notificationOptions.sound,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data: { taskId: task.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: exactNotifyAt,
          channelId: notificationOptions.channelId,
        },
      });
      return notificationId;
    }
  }
  return firstScheduled();
}

export async function refreshTaskNotifications(tasks) {
  for (const task of tasks) {
    if (String(task.id).startsWith('demo-task-')) continue;
    const hasSubTaskReminder = (task.subTasks || []).some((item) => {
      if (typeof item === 'string' || item.completed) return false;
      if (item.kind === 'medication') {
        return normalizeMedicationPlans(item.medication).some((medication) =>
          medication.startDate && medication.endDate && medication.times.length,
        );
      }
      if (item.kind === 'proposal') {
        return Boolean(getProposalReminderConfig(item));
      }
      if (item.kind === 'vice') {
        return Boolean(getViceReminderConfig(item));
      }
      if (item.kind === 'recycle') {
        return Boolean(getRecycleReminderConfig(item));
      }
      return Boolean(item.startsAt);
    });
    const hasDailyReminder = Boolean(getDailyReminderConfig(task));
    const hasOffsetReminder = Boolean(getReminderOffsetConfig(task));
    if ((!task.reminderAt || !task.hasReminder)
      && !hasSubTaskReminder
      && !hasDailyReminder
      && !hasOffsetReminder
      && !task.dueDate) continue;
    await cancelTaskNotifications(task.id);
    await scheduleTaskNotification(task);
  }
}

/**
 * Anulează o notificare programată.
 */
export async function cancelTaskNotification(notificationId) {
  if (!notificationId) return;

  if (Platform.OS === 'web') {
    if (notificationId.startsWith('web-')) {
      const timerId = Number(notificationId.replace('web-', ''));
      clearTimeout(timerId);
      for (const [taskId, scheduledId] of webNotificationTimers) {
        if (scheduledId === timerId) webNotificationTimers.delete(taskId);
      }
    }
    return;
  }

  if (!Notifications) return;

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Ignorăm eroarea dacă notificarea nu mai există
  }
}

export async function cancelTaskNotifications(taskId) {
  if (Platform.OS === 'web') {
    for (const [key, timerId] of webNotificationTimers) {
      if (key === taskId || key.startsWith(`${taskId}:`)) {
        clearTimeout(timerId);
        webNotificationTimers.delete(key);
      }
    }
    return;
  }
  if (!Notifications) return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const taskNotifications = scheduled.filter(
    (notification) => notification.content.data?.taskId === taskId,
  );
  await Promise.all(
    taskNotifications.map((notification) =>
      Notifications.cancelScheduledNotificationAsync(notification.identifier)
    ),
  );
}

/**
 * Anulează toate notificările programate.
 */
export async function cancelAllNotifications() {
  if (Platform.OS === 'web') return;
  if (!Notifications) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
