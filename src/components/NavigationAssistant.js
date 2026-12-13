import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTask } from '../context/TaskContext';
import { generateId } from '../utils/uuid';

const normalize = (value) => String(value || '')
  .toLocaleLowerCase('ro-RO')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '');

function localDate(day = 'azi', time = null) {
  const date = new Date();
  const normalized = normalize(day);
  if (normalized.includes('maine') || normalized.includes('mâine')) date.setDate(date.getDate() + 1);
  if (normalized.includes('poimaine')) date.setDate(date.getDate() + 2);
  if (time) {
    const match = String(time).match(/(\d{1,2})[:.]?(\d{2})?/);
    if (match) date.setHours(Number(match[1]), Number(match[2] || 0), 0, 0);
  }
  if (!time) date.setHours(12, 0, 0, 0);
  return date;
}

function extractTimeRange(text) {
  const matches = text.match(/(?:de\s+la\s+)?(\d{1,2}(?:[:.]?\d{2})?)\s*(?:pana\s+la|-|,)\s*(\d{1,2}(?:[:.]?\d{2})?)/i);
  if (!matches) return [null, null];
  const parse = (value) => {
    const clean = value.replace('.', ':');
    const parts = clean.includes(':') ? clean.split(':') : [clean, '0'];
    const hour = Number(parts[0]);
    const minute = Number(parts[1] || 0);
    if (hour > 23 || minute > 59) return null;
    return { hour, minute };
  };
  const start = parse(matches[1]);
  const end = parse(matches[2]);
  if (!start || !end) return [null, null];
  const startDate = new Date();
  startDate.setHours(start.hour, start.minute, 0, 0);
  const endDate = new Date();
  endDate.setHours(end.hour, end.minute, 0, 0);
  if (endDate <= startDate) endDate.setDate(endDate.getDate() + 1);
  return [startDate.toISOString(), endDate.toISOString()];
}

function extractSubTasks(text) {
  const lower = normalize(text);
  const marker = lower.match(/(?:subtaskuri|activitati|in cadrul|include|trebuie sa fac|si sa fac|si)[:\s]+(.+)/);
  if (!marker) return [];
  return marker[1]
    .replace(/\b(?:de la|pana la|azi|maine)\b.*$/g, '')
    .split(/\b(?:si|apoi|după|dupa)\b|[,;]/i)
    .map((item) => item.trim())
    .filter((item) => item.length > 1)
    .slice(0, 12)
    .map((title) => ({ id: generateId(), title, completed: false }));
}

export default function NavigationAssistant({ navigation }) {
  const {
    tasks,
    categories,
    addTask,
  } = useTask();
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Salut! Sunt asistentul TaskManager. Pot să:\n• Creez taskuri cu subtask-uri, reminder și recurență\n• Deschid orice ecran: Task-uri, Categorii, Progres, Buget, Mesaje, Profil\n• Explic categoriile: Serviciu, Locuință, Sănătate, Dezvoltare personală, Cumpărături, Concedii, Aniversări, Buget, Mașini\n• Arăt statistici și progres\n\nScrie ce vrei să faci!' },
  ]);
  const [pendingAction, setPendingAction] = useState(null);

  const todayTasks = useMemo(() => tasks.filter((task) => {
    if (!task.dueDate && !task.startsAt) return false;
    const date = new Date(task.dueDate || task.startsAt);
    const today = new Date();
    return date.toDateString() === today.toDateString();
  }), [tasks]);

  const navigateTo = (route, params) => {
    navigation.navigate(route, params);
  };

  const addAssistantReply = (text) => setMessages((current) => [...current, { role: 'assistant', text }]);

  const createTaskFromText = async (text) => {
    const normalized = normalize(text);
    const [startsAt, endsAt] = extractTimeRange(text);

    const titleMatch = text.match(/(?:creeaza|crează|adauga|adaugă)\s+(?:un\s+)?task(?:-ul)?(?:\s+personal)?(?:\s+pentru\s+echipa)?(?:\s+pentru\s+departament)?(?:\s+cu\s+numele)?\s*(.*?)(?:\s+(?:de\s+la|pana\s+la|azi|maine|mâine|notificare|reminder|alarma|subtaskuri|activitati)|$)/i);
    let title = titleMatch?.[1]?.replace(/^(?:numit|denumit|cu titlul)\s+/i, '').trim();
    if (!title || title.length < 2) {
      title = text
        .replace(/^(?:creeaza|crează|adauga|adaugă)\s+(?:un\s+)?task(?:-ul)?(?:\s+personal)?/i, '')
        .replace(/\b(?:notificare|reminder|alarma|subtaskuri|activitati)\b.*$/i, '')
        .trim()
        .slice(0, 100);
    }
    if (!title || title.length < 2) {
      setPendingAction({ kind: 'task', text, missing: 'titlu' });
      addAssistantReply('Ce titlu ar trebui să aibă task-ul?');
      return;
    }

    const reminderRequested = /(?:notificare|reminder|alarma)/i.test(text);
    const exactReminderMatch = text.match(
      /(?:notificare|reminder|alarma)\s+(?:la\s*)?(?:(\d{4}-\d{2}-\d{2})\s+)?(?:(azi|maine|mâine)\s+)?(?:la\s*)?(\d{1,2}[:.]\d{2})/i,
    );
    if (reminderRequested && !exactReminderMatch) {
      setPendingAction({ kind: 'reminder-time', text });
      addAssistantReply('La ce dată și oră exactă să trimit notificarea? Scrie, de exemplu, „azi la 14:30” sau „2026-06-20 la 14:30”.');
      return;
    }
    let reminderAt = null;
    if (exactReminderMatch) {
      const [, exactDate, relativeDate, exactTime] = exactReminderMatch;
      if (exactDate) {
        const [year, month, day] = exactDate.split('-').map(Number);
        const [hour, minute] = exactTime.replace('.', ':').split(':').map(Number);
        const date = new Date(year, month - 1, day, hour, minute, 0, 0);
        if (
          date.getFullYear() === year
          && date.getMonth() === month - 1
          && date.getDate() === day
          && hour < 24
          && minute < 60
        ) reminderAt = date.toISOString();
      } else {
        reminderAt = localDate(relativeDate || 'azi', exactTime).toISOString();
      }
    }
    if (reminderRequested && (!reminderAt || new Date(reminderAt) <= new Date())) {
      addAssistantReply('Momentul notificării trebuie să fie o dată și oră exactă, validă și în viitor.');
      return;
    }

    const subTasks = extractSubTasks(text);
    const dueDate = normalized.includes('maine') || normalized.includes('mâine')
      ? localDate('maine', null).toISOString()
      : new Date().toISOString();
    const category = categories.find((item) => item.id === '10')
      || categories.find((item) => normalize(item.name).includes('conturi'))
      || categories.find((item) => normalize(item.name).includes('personal'))
      || categories[0];
    const dailyReminderTime = reminderAt
      ? `${String(new Date(reminderAt).getHours()).padStart(2, '0')}:${String(new Date(reminderAt).getMinutes()).padStart(2, '0')}`
      : '18:00';
    const taskData = {
      id: generateId(),
      title,
      description: subTasks.length
        ? `Activități incluse: ${subTasks.map((item) => item.title).join(', ')}`
        : 'Task creat prin asistentul de navigare.',
      priority: normalized.includes('ridicat') || normalized.includes('urgent') ? 'high'
        : normalized.includes('scazut') ? 'low' : 'medium',
      categoryId: category?.id || null,
      dueDate,
      startsAt,
      endsAt,
      hasReminder: Boolean(reminderAt),
      reminderAt,
      dailyReminderEnabled: true,
      dailyReminderTime,
      domainDetails: {
        notificationMethods: ['device'],
        dailyReminderTime,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      },
      reminderRecurrence: 'none',
      taskRecurrence: 'none',
      taskRecurrenceInterval: 1,
      subTasks,
      attachments: [],
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };

    await addTask(taskData);
    addAssistantReply(`Am creat taskul personal „${title}”${subTasks.length ? ` cu ${subTasks.length} subtaskuri` : ''}. Pentru trimitere, deschide formularul Task și alegi „Cui trimitem?”.`);
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, { role: 'user', text }]);
    setDraft('');
    const normalized = normalize(text);

    if (pendingAction?.kind === 'task') {
      await createTaskFromText(`Creează task ${text}`);
      setPendingAction(null);
      return;
    }

    if (pendingAction?.kind === 'reminder-time') {
      const taskText = pendingAction.text;
      setPendingAction(null);
      await createTaskFromText(`${taskText} notificare la ${text}`);
      return;
    }


    try {
      if (normalized.includes('deschide') || normalized.startsWith('du') || normalized.startsWith('merg')) {
        if (normalized.includes('profil')) {
          navigateTo('ProfileTab');
          addAssistantReply('Am deschis meniul Profil.');
          return;
        }
        if (normalized.includes('progres')) {
          navigateTo('Progress');
          addAssistantReply('Am deschis meniul Progres.');
          return;
        }
        if (normalized.includes('buget') || normalized.includes('venit') || normalized.includes('cheltuieli')) {
          navigateTo('Budget');
          addAssistantReply('Am deschis ecranul Buget cu venituri, cheltuieli, economii și graficul comparativ.');
          return;
        }
        if (normalized.includes('categorie')) {
          navigateTo('Categories');
          addAssistantReply('Am deschis meniul Categorii.');
          return;
        }
        if (normalized.includes('echipa') || normalized.includes('departament')) {
          navigateTo('Messaging');
          addAssistantReply('Secțiunea Echipa nu mai este disponibilă; comunicarea este acum în Mesaje.');
          return;
        }
        navigateTo('Home');
        addAssistantReply('Am deschis meniul Task-uri.');
        return;
      }

      if (normalized.includes('ce task') || normalized.includes('taskuri pe azi') || normalized.includes('sarcini pe azi')) {
        if (!todayTasks.length) {
          addAssistantReply('Nu ai taskuri cu termen azi.');
        } else {
          addAssistantReply(`Astăzi ai ${todayTasks.length} taskuri:\n${todayTasks.map((task) => `• ${task.title}`).join('\n')}`);
        }
        return;
      }

      if (normalized.includes('buget') || normalized.includes('venit') || normalized.includes('cheltuieli')) {
        navigateTo('Budget');
        addAssistantReply('Am deschis ecranul Buget. Aici vezi veniturile, cheltuielile, economia și graficul comparativ pe perioade.');
        return;
      }

      if (normalized.includes('statistica') || normalized.includes('statistici') || normalized.includes('progres')) {
        const completed = tasks.filter((task) => task.completed).length;
        addAssistantReply(`În total ai ${tasks.length} taskuri, ${completed} finalizate și ${tasks.length - completed} active.`);
        return;
      }

      if (normalized.includes('adaug') || normalized.includes('creeaza') || normalized.includes('creaza')) {
        await createTaskFromText(text);
        return;
      }

      if (normalized.includes('trimite') && normalized.includes('mesaj')) {
        navigateTo('Messaging');
        addAssistantReply('Am deschis Mesaje. Aici poți alege destinatarii și atașa un task sau subtask.');
        return;
      }

      if (normalized.includes('cum') && normalized.includes('poza')) {
        addAssistantReply('Deschide taskul, apasă Editează și folosesc „Adaugă poze” sau „Adaugă fișiere”.');
        return;
      }

      addAssistantReply('Pot să deschid Task-uri, Categorii, Progres, Buget, Mesaje sau Profil. Pot crea taskuri cu subtask-uri specializate pentru:\n• Serviciu → activități cu cheltuieli/venituri\n• Locuință → facturi, activități, reciclare\n• Sănătate → sală sport, medicamente, vizite\n• Mașini → asigurare, revizie, cauciucuri, combustibil\n• Concedii → planificare cu hotel, buget, nopți\n• Aniversări → cadouri cu reminder 7 zile\n• Buget → venituri/cheltuieli multiple\n• Cumpărături → liste cu prețuri\n• Dezvoltare personală → lectură cu pagini și timp');
    } catch (error) {
      addAssistantReply(error.message || 'Cererea nu a putut fi procesată.');
    }
  };

  return (
    <>
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Deschide asistentul de navigare"
      >
        <Text style={styles.fabText}>🤖</Text>
      </TouchableOpacity>
      <Modal visible={visible} animationType="slide" transparent onRequestClose={() => setVisible(false)}>
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>Asistent TaskManager</Text>
                <Text style={styles.subtitle}>Cere, creează și navighează</Text>
              </View>
              <TouchableOpacity onPress={() => setVisible(false)} accessibilityRole="button">
                <Text style={styles.close}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.messages} contentContainerStyle={styles.messagesContent}>
              {messages.map((message, index) => (
                <View
                  key={`${message.role}-${index}`}
                  style={[styles.bubble, message.role === 'user' ? styles.userBubble : styles.assistantBubble]}
                >
                  <Text style={[styles.bubbleText, message.role === 'user' && styles.userBubbleText]}>
                    {message.text}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.composer}>
              <TextInput
                style={styles.input}
                value={draft}
                onChangeText={setDraft}
                placeholder="Ex: Creează taskul Fac curățenie de la 8:00 până la 15:00..."
                multiline
                maxLength={1000}
                onSubmitEditing={Platform.OS === 'web' ? undefined : handleSend}
              />
              <TouchableOpacity style={styles.send} onPress={handleSend} accessibilityRole="button">
                <Text style={styles.sendText}>Trimite</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 82,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#4A6CF7',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 8,
  },
  fabText: { fontSize: 25 },
  backdrop: { flex: 1, backgroundColor: 'rgba(24,35,66,0.35)', justifyContent: 'flex-end', alignItems: 'flex-end' },
  panel: {
    width: '92%',
    maxWidth: 520,
    height: '82%',
    backgroundColor: '#F7F9FF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  title: { color: '#2C3E6B', fontSize: 18, fontWeight: '800' },
  subtitle: { color: '#7B8AB8', fontSize: 12, marginTop: 2 },
  close: { color: '#627397', fontSize: 20, padding: 8 },
  messages: { flex: 1 },
  messagesContent: { gap: 8, paddingVertical: 8 },
  bubble: { maxWidth: '88%', borderRadius: 14, padding: 12 },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: '#E8EEFF' },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#4A6CF7' },
  bubbleText: { color: '#425FBD', fontSize: 13, lineHeight: 19 },
  userBubbleText: { color: '#fff' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D0D8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  send: { backgroundColor: '#4A6CF7', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14 },
  sendText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
