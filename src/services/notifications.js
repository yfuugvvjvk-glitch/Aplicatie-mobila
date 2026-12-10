/**
 * Serviciu notificări locale — programează alerte la data scadentă a task-urilor
 * Funcționează pe Android și iOS. Pe web afișează o notificare browser dacă e permisă.
 */
import { Platform } from 'react-native';

// Importăm condițional — expo-notifications nu există pe web
let Notifications = null;
let Device = null;

if (Platform.OS !== 'web') {
  Notifications = require('expo-notifications');
  Device = require('expo-device');
}

// Configurare canal Android
if (Platform.OS === 'android' && Notifications) {
  Notifications.setNotificationChannelAsync('taskmanager', {
    name: 'TaskManager',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#4A6CF7',
    sound: true,
  });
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
  if (!task.dueDate || !task.hasReminder) return null;

  const dueDate = new Date(task.dueDate);
  const minutesBefore = task.reminderMinutesBefore ?? 0;
  const recurrence = task.reminderRecurrence || 'none';

  // Calculăm ora notificării
  let notifyAt;
  if (minutesBefore === 0) {
    // La ora 9:00 în ziua scadentă
    notifyAt = new Date(dueDate);
    notifyAt.setHours(9, 0, 0, 0);
  } else {
    // Cu X minute înainte de miezul zilei scadente (12:00)
    notifyAt = new Date(dueDate);
    notifyAt.setHours(12, 0, 0, 0);
    notifyAt = new Date(notifyAt.getTime() - minutesBefore * 60 * 1000);
  }

  if (notifyAt <= new Date()) return null;

  if (Platform.OS === 'web') {
    const msUntil = notifyAt.getTime() - Date.now();
    if (msUntil > 0) {
      const notify = () => {
        if (Notification.permission === 'granted') {
          new Notification(`⏰ ${task.title}`, {
            body: minutesBefore === 0
              ? 'Task scadent astăzi!'
              : `Scadent în ${minutesBefore >= 1440 ? `${minutesBefore/1440} zi(le)` : `${minutesBefore} minute`}`,
            icon: '/assets/icon.png',
          });
        }
        // Recurență zilnică pe web
        if (recurrence === 'daily') {
          setTimeout(notify, 24 * 60 * 60 * 1000);
        }
      };
      const timerId = setTimeout(notify, msUntil);
      return `web-${timerId}`;
    }
    return null;
  }

  if (!Notifications) return null;
  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;

  try {
    // Configurare trigger în funcție de recurență
    let trigger;
    if (recurrence === 'daily') {
      trigger = {
        hour: notifyAt.getHours(),
        minute: notifyAt.getMinutes(),
        repeats: true,
      };
    } else {
      trigger = { date: notifyAt };
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ ${task.title}`,
        body: minutesBefore === 0
          ? 'Task scadent astăzi!'
          : `Scadent în ${minutesBefore >= 1440 ? `${minutesBefore/1440} zi(le)` : `${minutesBefore} minute`}`,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        // Permanent = nu se șterge la tap pe Android
        ...(recurrence === 'permanent' ? { sticky: true, autoDismiss: false } : {}),
        data: { taskId: task.id },
      },
      trigger,
    });
    return notificationId;
  } catch (error) {
    console.warn('Nu s-a putut programa notificarea:', error.message);
    return null;
  }
}

/**
 * Anulează o notificare programată.
 */
export async function cancelTaskNotification(notificationId) {
  if (!notificationId) return;

  if (Platform.OS === 'web') {
    if (notificationId.startsWith('web-')) {
      clearTimeout(Number(notificationId.replace('web-', '')));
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

/**
 * Anulează toate notificările programate.
 */
export async function cancelAllNotifications() {
  if (Platform.OS === 'web') return;
  if (!Notifications) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
