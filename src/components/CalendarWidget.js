/**
 * Calendar mini — afișează zilele săptămânii curente + task-urile din fiecare zi
 * Se deschide deasupra ceasului din stânga jos (doar pe ecran lat / web)
 */
import React, { useState, useMemo } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTask } from '../context/TaskContext';

const DAY_NAMES = ['Du', 'Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ'];
const MONTH_NAMES = [
  'Ianuarie', 'Februarie', 'Martie', 'Aprilie', 'Mai', 'Iunie',
  'Iulie', 'August', 'Septembrie', 'Octombrie', 'Noiembrie', 'Decembrie',
];

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getTaskDate(task) {
  const d = task.startsAt || task.dueDate;
  return d ? new Date(d) : null;
}

// Perioada (orele) în care se desfășoară taskul: „HH:MM – HH:MM".
function formatTaskTimeRange(task) {
  const startRaw = task.startsAt || task.dueDate;
  const startDate = startRaw ? new Date(startRaw) : null;
  if (!startDate || Number.isNaN(startDate.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  const format = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const endDate = task.endsAt ? new Date(task.endsAt) : null;
  if (endDate && !Number.isNaN(endDate.getTime())) {
    return `${format(startDate)} – ${format(endDate)}`;
  }
  return format(startDate);
}

function getWeekDays(referenceDate) {
  const days = [];
  const dow = referenceDate.getDay(); // 0=Sun
  const monday = new Date(referenceDate);
  monday.setDate(referenceDate.getDate() - ((dow + 6) % 7)); // start săptămână = luni
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    days.push(d);
  }
  return days;
}

export default function CalendarWidget({ visible, onClose, navigation }) {
  const { tasks, categories } = useTask();
  const [weekOffset, setWeekOffset] = useState(0); // 0 = săptămâna curentă
  const [selectedDay, setSelectedDay] = useState(null);
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [expanded, setExpanded] = useState(false); // calendar mărit

  const today = new Date();
  const referenceDate = new Date(today);
  referenceDate.setDate(today.getDate() + weekOffset * 7);

  const weekDays = useMemo(() => getWeekDays(referenceDate), [weekOffset]);

  // Task-urile pentru fiecare zi
  const tasksByDay = useMemo(() => {
    const map = new Map();
    weekDays.forEach((day) => {
      const key = day.toDateString();
      map.set(key, tasks.filter((t) => {
        const d = getTaskDate(t);
        return d && isSameDay(d, day);
      }));
    });
    return map;
  }, [tasks, weekDays]);

  const selectedDayTasks = selectedDay
    ? (tasksByDay.get(selectedDay.toDateString()) || [])
    : [];

  const monthLabel = `${MONTH_NAMES[weekDays[0].getMonth()]} ${weekDays[0].getFullYear()}`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={[styles.overlay, expanded && styles.overlayExpanded]}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.card, expanded && styles.cardExpanded]}
          onPress={() => {}} // previne închiderea la click în interior
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setWeekOffset((w) => w - 1)} style={styles.navBtn}>
              <Text style={styles.navBtnText}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <TouchableOpacity onPress={() => setWeekOffset((w) => w + 1)} style={styles.navBtn}>
              <Text style={styles.navBtnText}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setExpanded((value) => !value)}
              style={styles.expandBtn}
              accessibilityRole="button"
              accessibilityLabel={expanded ? 'Restrânge calendarul' : 'Extinde calendarul'}
            >
              <Text style={styles.expandBtnText}>{expanded ? '⤡' : '⤢'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Zilele săptămânii */}
          <View style={styles.daysRow}>
            {weekDays.map((day, i) => {
              const isToday = isSameDay(day, today);
              const isSelected = selectedDay && isSameDay(day, selectedDay);
              const dayTasks = tasksByDay.get(day.toDateString()) || [];
              const hasOverdue = dayTasks.some(
                (t) => !t.completed && getTaskDate(t) < today && !isSameDay(getTaskDate(t), today)
              );

              return (
                <TouchableOpacity
                  key={i}
                  style={[
                    styles.dayCell,
                    isToday && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                  ]}
                  onPress={() => setSelectedDay(isSelected ? null : day)}
                >
                  <Text style={[
                    styles.dayName,
                    isToday && styles.dayNameToday,
                    isSelected && styles.dayNameSelected,
                  ]}>
                    {DAY_NAMES[(day.getDay() + 6) % 7]}
                  </Text>
                  <Text style={[
                    styles.dayNum,
                    isToday && styles.dayNumToday,
                    isSelected && styles.dayNumSelected,
                  ]}>
                    {day.getDate()}
                  </Text>
                  {/* Indicator task-uri */}
                  {dayTasks.length > 0 && (
                    <View style={styles.taskDots}>
                      {dayTasks.slice(0, 3).map((_, dotIdx) => (
                        <View
                          key={dotIdx}
                          style={[
                            styles.taskDot,
                            { backgroundColor: hasOverdue ? '#E74C3C' : '#4A6CF7' },
                          ]}
                        />
                      ))}
                      {dayTasks.length > 3 && (
                        <Text style={styles.taskDotMore}>+{dayTasks.length - 3}</Text>
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Buton Azi */}
          {weekOffset !== 0 && (
            <TouchableOpacity
              style={styles.todayBtn}
              onPress={() => { setWeekOffset(0); setSelectedDay(today); }}
            >
              <Text style={styles.todayBtnText}>Azi</Text>
            </TouchableOpacity>
          )}

          {/* Task-urile zilei selectate */}
          {selectedDay && (
            <View style={styles.dayTasksSection}>
              <Text style={styles.dayTasksTitle}>
                {selectedDay.toLocaleDateString('ro-RO', {
                  weekday: 'long', day: 'numeric', month: 'long',
                })}
                {' '}({selectedDayTasks.length} task-uri)
              </Text>

              <ScrollView
                style={[styles.dayTasksList, expanded && styles.dayTasksListExpanded]}
                showsVerticalScrollIndicator={false}
              >
                {selectedDayTasks.length === 0 ? (
                  <Text style={styles.noTasksText}>Niciun task în această zi.</Text>
                ) : (
                  selectedDayTasks.map((task) => {
                    const cat = categories.find((c) => c.id === task.categoryId);
                    const isExpanded = expandedTaskId === task.id;
                    const subTasks = (task.subTasks || []).filter(
                      (st) => typeof st !== 'string' || st
                    );
                    const timeRange = formatTaskTimeRange(task);

                    return (
                      <View key={task.id} style={styles.dayTask}>
                        <TouchableOpacity
                          style={styles.dayTaskHeader}
                          onPress={() => setExpandedTaskId(isExpanded ? null : task.id)}
                        >
                          <View style={[
                            styles.dayTaskPriority,
                            {
                              backgroundColor:
                                task.priority === 'high' ? '#E74C3C' :
                                task.priority === 'medium' ? '#F5A623' : '#27AE60',
                            },
                          ]} />
                          <View style={styles.dayTaskInfo}>
                            <Text style={[
                              styles.dayTaskTitle,
                              task.completed && styles.dayTaskTitleDone,
                            ]} numberOfLines={1}>
                              {task.title}
                            </Text>
                            {cat && (
                              <Text style={[styles.dayTaskCat, { color: cat.color }]}>
                                {cat.icon} {cat.name}
                              </Text>
                            )}
                          </View>
                          <View style={styles.dayTaskRight}>
                            {timeRange ? (
                              <Text style={styles.dayTaskTime}>{timeRange}</Text>
                            ) : null}
                            <View style={styles.dayTaskStatusRow}>
                              <Text style={styles.dayTaskStatus}>
                                {task.completed ? '✅' : '⏳'}
                              </Text>
                              {subTasks.length > 0 && (
                                <Text style={styles.dayTaskExpand}>
                                  {isExpanded ? '▼' : '▶'}
                                </Text>
                              )}
                            </View>
                          </View>
                        </TouchableOpacity>

                        {/* Subtask-uri */}
                        {isExpanded && subTasks.length > 0 && (
                          <View style={styles.subTasksList}>
                            {subTasks.map((st, idx) => {
                              const item = typeof st === 'string'
                                ? { id: idx, title: st, completed: false }
                                : st;
                              return (
                                <View key={item.id || idx} style={styles.subTaskItem}>
                                  <Text style={styles.subTaskBullet}>
                                    {item.completed ? '✅' : '○'}
                                  </Text>
                                  <Text style={[
                                    styles.subTaskText,
                                    item.completed && styles.subTaskTextDone,
                                  ]} numberOfLines={2}>
                                    {item.title}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        )}

                        {/* Buton deschide */}
                        {isExpanded && (
                          <TouchableOpacity
                            style={styles.openTaskBtn}
                            onPress={() => {
                              onClose();
                              navigation.navigate('Home', {
                                screen: 'TaskDetail',
                                params: { taskId: task.id },
                              });
                            }}
                          >
                            <Text style={styles.openTaskBtnText}>🔗 Deschide task</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    paddingBottom: 80,
    paddingLeft: 8,
  },
  overlayExpanded: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 0,
    paddingLeft: 0,
    padding: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    width: 320,
    maxHeight: 520,
    shadowColor: '#2C3E6B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  cardExpanded: {
    width: '94%',
    maxWidth: 960,
    maxHeight: '92%',
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  navBtn: { padding: 6 },
  navBtnText: { fontSize: 22, color: '#4A6CF7', fontWeight: '700' },
  monthLabel: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '800', color: '#2C3E6B' },
  expandBtn: { padding: 6, marginRight: 2 },
  expandBtnText: { fontSize: 16, color: '#4A6CF7', fontWeight: '700' },
  closeBtn: { padding: 6 },
  closeBtnText: { fontSize: 16, color: '#9BA8C0', fontWeight: '700' },

  daysRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  dayCell: {
    flex: 1, alignItems: 'center', paddingVertical: 8,
    borderRadius: 10, marginHorizontal: 1,
  },
  dayCellToday: { backgroundColor: '#E8EDFF' },
  dayCellSelected: { backgroundColor: '#4A6CF7' },
  dayName: { fontSize: 10, color: '#9BA8C0', fontWeight: '600', marginBottom: 4 },
  dayNameToday: { color: '#4A6CF7' },
  dayNameSelected: { color: '#fff' },
  dayNum: { fontSize: 15, fontWeight: '800', color: '#2C3E6B' },
  dayNumToday: { color: '#4A6CF7' },
  dayNumSelected: { color: '#fff' },
  taskDots: { flexDirection: 'row', marginTop: 4, gap: 2, alignItems: 'center' },
  taskDot: { width: 5, height: 5, borderRadius: 3 },
  taskDotMore: { fontSize: 8, color: '#9BA8C0' },

  todayBtn: {
    alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 5,
    backgroundColor: '#E8EDFF', borderRadius: 20, marginBottom: 8,
  },
  todayBtnText: { fontSize: 12, color: '#4A6CF7', fontWeight: '700' },

  dayTasksSection: { borderTopWidth: 1, borderTopColor: '#F0F4FF', paddingTop: 10 },
  dayTasksTitle: { fontSize: 13, fontWeight: '700', color: '#2C3E6B', marginBottom: 8 },
  dayTasksList: { maxHeight: 220 },
  dayTasksListExpanded: { maxHeight: 460 },
  noTasksText: { fontSize: 13, color: '#9BA8C0', textAlign: 'center', paddingVertical: 16 },

  dayTask: {
    backgroundColor: '#F8FAFF', borderRadius: 10, marginBottom: 6, overflow: 'hidden',
  },
  dayTaskHeader: {
    flexDirection: 'row', alignItems: 'center', padding: 10, gap: 8,
  },
  dayTaskPriority: { width: 4, height: 36, borderRadius: 2 },
  dayTaskInfo: { flex: 1 },
  dayTaskTitle: { fontSize: 13, fontWeight: '700', color: '#2C3E6B' },
  dayTaskTitleDone: { textDecorationLine: 'line-through', color: '#9BA8C0' },
  dayTaskCat: { fontSize: 11, marginTop: 2 },
  dayTaskRight: { alignItems: 'flex-end', gap: 2 },
  dayTaskTime: { fontSize: 11, color: '#4A6CF7', fontWeight: '700' },
  dayTaskStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dayTaskStatus: { fontSize: 14 },
  dayTaskExpand: { fontSize: 11, color: '#9BA8C0' },

  subTasksList: { paddingHorizontal: 14, paddingBottom: 8 },
  subTaskItem: { flexDirection: 'row', gap: 8, paddingVertical: 4, alignItems: 'flex-start' },
  subTaskBullet: { fontSize: 12 },
  subTaskText: { flex: 1, fontSize: 12, color: '#5A6A9A', lineHeight: 18 },
  subTaskTextDone: { textDecorationLine: 'line-through', color: '#9BA8C0' },

  openTaskBtn: {
    margin: 10, marginTop: 0, backgroundColor: '#E8EDFF',
    borderRadius: 8, paddingVertical: 7, alignItems: 'center',
  },
  openTaskBtnText: { fontSize: 12, color: '#4A6CF7', fontWeight: '700' },
});
