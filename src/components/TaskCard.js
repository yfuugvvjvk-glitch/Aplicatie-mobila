/**
 * Componentă reutilizabilă pentru afișarea unui task în listă
 * Suportă swipe-to-complete și afișare vizuală a priorității
 */
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { useTask } from '../context/TaskContext';

const PRIORITY_COLORS = {
  low: '#27AE60',
  medium: '#F5A623',
  high: '#E74C3C',
};

// Compară doar ziua, ignorând ora — evită false "depășit" din cauza fusului orar
function isDateOverdue(isoDate) {
  if (!isoDate) return false;
  const due = new Date(isoDate);
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
}

export default function TaskCard({ task, category, onPress }) {
  const { toggleTask, toggleSubTask } = useTask();

  const handleToggle = async () => {
    try {
      await toggleTask(task.id);
    } catch (error) {
      Alert.alert('Modificare eșuată', error.message || 'Task-ul nu a putut fi actualizat.');
    }
  };

  const handleSubTaskToggle = async (subTaskId) => {
    try {
      await toggleSubTask(task.id, subTaskId);
    } catch (error) {
      Alert.alert('Modificare eșuată', error.message || 'Subtask-ul nu a putut fi actualizat.');
    }
  };

  const isOverdue = !task.completed && isDateOverdue(task.dueDate);

  const formatDueDate = (iso) => {
    if (!iso) return null;
    const date = new Date(iso);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) return 'Azi';
    if (date.toDateString() === tomorrow.toDateString()) return 'Mâine';
    return date.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
  };

  const formatSchedule = (iso) => new Date(iso).toLocaleString('ro-RO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View
      style={[
        styles.card,
        task.completed && styles.cardDone,
        isOverdue && styles.cardOverdue,
      ]}
    >
      {/* Indicator prioritate */}
      <View
        style={[
          styles.priorityBar,
          { backgroundColor: PRIORITY_COLORS[task.priority] || '#7B8AB8' },
        ]}
      />

      {/* Checkbox */}
      <TouchableOpacity
          style={[styles.checkbox, task.completed && styles.checkboxDone]}
          onPress={handleToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.completed }}
          accessibilityLabel={`Marchează task ${task.completed ? 'ca nefinalizat' : 'ca finalizat'}`}
        >
          {task.completed && <Text style={styles.checkmark}>✓</Text>}
        </TouchableOpacity>

      {/* Conținut */}
      <View style={styles.content}>
        <TouchableOpacity
          style={styles.titleButton}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`Deschide task: ${task.title}`}
        >
          <Text style={[styles.title, task.completed && styles.titleDone]} numberOfLines={2}>
            {task.title}
          </Text>
        </TouchableOpacity>

        {task.description ? (
          <Text style={styles.description} numberOfLines={1}>
            {task.description}
          </Text>
        ) : null}

        {!!task.subTasks?.length && (
          <View style={styles.subTasks}>
            <Text style={styles.subTaskCount}>
              Activități {task.subTasks.filter((item) => item.completed).length}/{task.subTasks.length}
            </Text>
            {task.subTasks.slice(0, 3).map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.subTaskRow}
                onPress={() => handleSubTaskToggle(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!item.completed }}
                accessibilityLabel={`Marchează ${item.title} ca ${item.completed ? 'nefinalizată' : 'finalizată'}`}
              >
                <Text style={[styles.subTaskCheck, item.completed && styles.subTaskCheckDone]}>
                  {item.completed ? '✓' : '○'}
                </Text>
                <Text style={[styles.subTaskTitle, item.completed && styles.subTaskTitleDone]} numberOfLines={1}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            ))}
            {task.subTasks.length > 3 && (
              <Text style={styles.subTaskMore}>+{task.subTasks.length - 3} activități</Text>
            )}
          </View>
        )}

        {/* Meta info */}
        <View style={styles.meta}>
          {category && (
            <View style={[styles.catBadge, { backgroundColor: category.color + '22' }]}>
              <Text style={styles.catBadgeText}>
                {category.icon} {category.name}
              </Text>
            </View>
          )}
          {task.startsAt && (
            <View style={styles.scheduleBadge}>
              <Text style={styles.scheduleText}>▶️ {formatSchedule(task.startsAt)}</Text>
            </View>
          )}
          {task.endsAt && (
            <View style={styles.scheduleBadge}>
              <Text style={styles.scheduleText}>⏹️ {formatSchedule(task.endsAt)}</Text>
            </View>
          )}
          {task.dueDate && (
            <View style={[styles.dateBadge, isOverdue && styles.dateBadgeOverdue]}>
              <Text style={[styles.dateText, isOverdue && styles.dateTextOverdue]}>
                {isOverdue ? '⚠️ Întârziat · ' : '📅 Termen · '}
                {formatDueDate(task.dueDate)}
              </Text>
            </View>
          )}
          {task.hasReminder && (
            <Text style={styles.reminderIcon}>🔔</Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 10,
    overflow: 'hidden',
    shadowColor: '#2C3E6B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 3,
    alignItems: 'center',
  },
  cardDone: { opacity: 0.65 },
  cardOverdue: {
    borderWidth: 1.5,
    borderColor: '#F5B7B1',
  },
  priorityBar: { width: 4, alignSelf: 'stretch' },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#D0D8F0',
    marginHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxDone: {
    backgroundColor: '#27AE60',
    borderColor: '#27AE60',
  },
  checkmark: { color: '#fff', fontSize: 14, fontWeight: '700' },
  content: { flex: 1, paddingVertical: 12, paddingRight: 12 },
  titleButton: { alignSelf: 'flex-start', maxWidth: '100%' },
  title: { fontSize: 15, fontWeight: '700', color: '#2C3E6B', marginBottom: 2 },
  titleDone: { textDecorationLine: 'line-through', color: '#9BA8C0' },
  description: { fontSize: 12, color: '#7B8AB8', marginBottom: 6 },
  subTasks: { marginTop: 2, marginBottom: 8, gap: 4 },
  subTaskCount: { fontSize: 11, color: '#7B8AB8', fontWeight: '700', marginBottom: 2 },
  subTaskRow: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  subTaskCheck: { width: 20, color: '#7B8AB8', fontSize: 15, fontWeight: '700' },
  subTaskCheckDone: { color: '#27AE60' },
  subTaskTitle: { flex: 1, color: '#596A92', fontSize: 11 },
  subTaskTitleDone: { color: '#9BA8C0', textDecorationLine: 'line-through' },
  subTaskMore: { color: '#7B8AB8', fontSize: 10, marginLeft: 20 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  catBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  catBadgeText: { fontSize: 11, fontWeight: '600', color: '#4A5568' },
  dateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#E8EDFF',
  },
  scheduleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#E8F8EF',
  },
  scheduleText: { fontSize: 11, fontWeight: '600', color: '#21854A' },
  dateBadgeOverdue: { backgroundColor: '#FDECEA' },
  dateText: { fontSize: 11, fontWeight: '600', color: '#4A6CF7' },
  dateTextOverdue: { color: '#E74C3C' },
  reminderIcon: { fontSize: 12 },
});
