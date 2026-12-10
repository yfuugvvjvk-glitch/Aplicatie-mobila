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
  // Programăm notificarea cu 1 oră înainte de miezul zilei scadente
  const notifyAt = new Date(dueDate);
  notifyAt.setHours(9, 0, 0, 0); // 09:00 în ziua scadentă

  // Dacă data a trecut, nu programăm
  if (notifyAt <= new Date()) return null;

  if (Platform.OS === 'web') {
    // Web — folosim setTimeout pentru sesiunea curentă (nu persistă după reload)
    const msUntil = notifyAt.getTime() - Date.now();
    if (msUntil > 0 && msUntil < 24 * 60 * 60 * 1000) {
      // Programăm doar dacă e în mai puțin de 24h
      const timerId = setTimeout(() => {
        if (Notification.permission === 'granted') {
          new Notification(`⏰ Task scadent: ${task.title}`, {
            body: `Termenul limită este astăzi!`,
            icon: '/assets/icon.png',
          });
        }
      }, msUntil);
      return `web-${timerId}`;
    }
    return null;
  }

  if (!Notifications) return null;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return null;

  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ Task scadent: ${task.title}`,
        body: task.description
          ? `${task.description.substring(0, 80)}...`
          : 'Termenul limită este astăzi!',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { taskId: task.id },
      },
      trigger: {
        date: notifyAt,
      },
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
