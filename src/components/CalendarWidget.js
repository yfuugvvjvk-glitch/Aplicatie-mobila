/**
 * Calendar mini — afișează zilele săptămânii curente + task-urile din fiecare zi
 * Se deschide deasupra ceasului din stânga jos (doar pe ecran lat / web)
 */
import React, { useState, useMemo } from 'react';
import {
  Alert,
  Modal,
  Platform,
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

// Intervalul taskului în minute din zi (ex. 11:21 → 681). Taskurile fără oră
// întorc null (nu pot fi comparate pe intervale).
function getTaskIntervalMinutes(task) {
  const startRaw = task.startsAt || task.dueDate;
  const start = startRaw ? new Date(startRaw) : null;
  if (!start || Number.isNaN(start.getTime())) return null;
  const startMin = start.getHours() * 60 + start.getMinutes();
  const endRaw = task.endsAt ? new Date(task.endsAt) : null;
  let endMin = startMin;
  if (endRaw && !Number.isNaN(endRaw.getTime())) {
    endMin = endRaw.getHours() * 60 + endRaw.getMinutes();
    // Task care trece în ziua următoare → îl întindem până la finalul zilei.
    if (endMin < startMin) endMin = 24 * 60;
  }
  return { startMin, endMin };
}

function formatMinutes(minutes) {
  const safe = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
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
  const { tasks, categories, deleteTask } = useTask();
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

  const selectedDayTasks = useMemo(
    () => (selectedDay ? (tasksByDay.get(selectedDay.toDateString()) || []) : []),
    [selectedDay, tasksByDay],
  );

  // Analiză orară a zilei selectate: ce task-uri se suprapun și ce intervale rămân libere.
  const dayAnalysis = useMemo(() => {
    const items = [];
    selectedDayTasks.forEach((task) => {
      const interval = getTaskIntervalMinutes(task);
      if (!interval) return;
      items.push({ task, ...interval });
    });
    items.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

    const overlappingIds = new Set();
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        if (items[i].startMin < items[j].endMin && items[j].startMin < items[i].endMin) {
          overlappingIds.add(items[i].task.id);
          overlappingIds.add(items[j].task.id);
        }
      }
    }

    // Intervale libere = golurile dintre task-uri, ținând cont de suprapuneri.
    const free = [];
    let cursor = null;
    items.forEach((item) => {
      if (cursor !== null && item.startMin > cursor) {
        free.push({ from: cursor, to: item.startMin });
      }
      cursor = cursor === null ? item.endMin : Math.max(cursor, item.endMin);
    });

    return { overlappingIds, free };
  }, [selectedDayTasks]);

  // Rânduri pe ore (00:00 – 23:00): pentru fiecare oră, taskul/taskurile care
  // se desfășoară în acel interval, ca să vezi suprapunerile și orele libere.
  const dayTimeline = useMemo(() => {
    const withIntervals = selectedDayTasks
      .map((task) => ({ task, interval: getTaskIntervalMinutes(task) }))
      .filter((item) => item.interval);
    const rows = [];
    for (let hour = 0; hour < 24; hour += 1) {
      const hourStart = hour * 60;
      const hourEnd = hourStart + 60;
      const covering = withIntervals
        .filter(({ interval }) => {
          const end = Math.max(interval.endMin, interval.startMin + 1);
          return interval.startMin < hourEnd && end > hourStart;
        })
        .map((item) => item.task);
      rows.push({ hour, covering });
    }
    return rows;
  }, [selectedDayTasks]);

  const openTask = (taskId) => {
    if (!taskId) return;
    onClose();
    navigation.navigate('Home', { screen: 'TaskDetail', params: { taskId } });
  };

  // Șterge un task direct din calendar (cu confirmare).
  const confirmDeleteTask = (task) => {
    if (!task) return;
    const runDelete = async () => {
      try {
        await deleteTask(task.id);
      } catch (error) {
        const message = error.message || 'Task-ul nu a putut fi șters.';
        if (Platform.OS === 'web') window.alert(message);
        else Alert.alert('Ștergere eșuată', message);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Ești sigur că vrei să ștergi "${task.title}"?`)) runDelete();
      return;
    }
    Alert.alert('Șterge task', `Ești sigur că vrei să ștergi "${task.title}"?`, [
      { text: 'Anulează', style: 'cancel' },
      { text: 'Șterge', style: 'destructive', onPress: runDelete },
    ]);
  };

  // Deschide formularul de task nou pre-populat cu intervalul orar liber ales.
  const openAddTaskAt = (startMin, endMin) => {
    if (!selectedDay) return;
    const start = new Date(selectedDay);
    start.setHours(0, 0, 0, 0);
    start.setMinutes(startMin);
    const end = new Date(selectedDay);
    end.setHours(0, 0, 0, 0);
    end.setMinutes(endMin);
    onClose();
    navigation.navigate('Home', {
      screen: 'AddTask',
      params: { startsAt: start.toISOString(), endsAt: end.toISOString() },
    });
  };

  const monthLabel = `${MONTH_NAMES[weekDays[0].getMonth()]} ${weekDays[0].getFullYear()}`;

  // Ora curentă (pentru evidențierea rândului „acum" în timeline).
  const nowDate = new Date();
  const nowHour = nowDate.getHours();
  const isSelectedToday = selectedDay ? isSameDay(selectedDay, nowDate) : false;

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
          style={[
            styles.card,
            expanded && styles.cardExpanded,
            expanded && selectedDay && styles.cardExpandedFill,
          ]}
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
            <View style={[styles.dayTasksSection, expanded && styles.dayTasksSectionExpanded]}>
              <Text style={styles.dayTasksTitle}>
                {selectedDay.toLocaleDateString('ro-RO', {
                  weekday: 'long', day: 'numeric', month: 'long',
                })}
                {' '}({selectedDayTasks.length} task-uri)
              </Text>

              {dayAnalysis.overlappingIds.size > 0 && (
                <View style={styles.overlapNotice}>
                  <Text style={styles.overlapNoticeText}>
                    ⚠️ Suprapunere: {selectedDayTasks
                      .filter((t) => dayAnalysis.overlappingIds.has(t.id))
                      .map((t) => t.title)
                      .join(', ')}
                  </Text>
                </View>
              )}
              {dayAnalysis.free.length > 0 && (
                <View style={styles.freeNotice}>
                  <Text style={styles.freeNoticeText}>
                    🕐 Perioade libere: {dayAnalysis.free
                      .map((gap) => `${formatMinutes(gap.from)} – ${formatMinutes(gap.to)}`)
                      .join(' · ')}
                  </Text>
                </View>
              )}

              <ScrollView
                style={[styles.dayTasksList, expanded && styles.dayTasksListExpanded]}
                showsVerticalScrollIndicator
                persistentScrollbar
              >
                {expanded ? (
                  dayTimeline.map(({ hour, covering }) => {
                    const isNow = isSelectedToday && hour === nowHour;
                    return (
                    <View key={hour} style={[styles.timelineRow, isNow && styles.timelineRowNow]}>
                      <Text style={[styles.timelineHour, isNow && styles.timelineHourNow]}>
                        {String(hour).padStart(2, '0')}:00
                      </Text>
                      <View style={styles.timelineSlot}>
                        {isNow && <Text style={styles.timelineNowTag}>acum</Text>}
                        {covering.length === 0 ? (
                          <TouchableOpacity
                            style={styles.timelineFreeBtn}
                            onPress={() => openAddTaskAt(hour * 60, (hour + 1) * 60)}
                            accessibilityRole="button"
                            accessibilityLabel={`Adaugă un task nou la ora ${String(hour).padStart(2, '0')}:00`}
                          >
                            <Text style={styles.timelineFree}>➕ liber · adaugă</Text>
                          </TouchableOpacity>
                        ) : (
                          covering.map((task) => {
                            const cat = categories.find((c) => c.id === task.categoryId);
                            const isOverlapping = dayAnalysis.overlappingIds.has(task.id);
                            return (
                              <View
                                key={task.id}
                                style={[
                                  styles.timelineChip,
                                  isOverlapping && styles.timelineChipOverlap,
                                ]}
                              >
                                <TouchableOpacity
                                  style={styles.timelineChipMain}
                                  onPress={() => openTask(task.id)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Deschide taskul ${task.title}`}
                                >
                                  <Text style={styles.timelineChipTitle} numberOfLines={1}>
                                    {task.completed ? '✅ ' : ''}{task.title}
                                  </Text>
                                  {cat && (
                                    <Text
                                      style={[styles.timelineChipCat, { color: cat.color }]}
                                      numberOfLines={1}
                                    >
                                      {cat.icon} {cat.name}
                                    </Text>
                                  )}
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.timelineChipDelete}
                                  onPress={() => confirmDeleteTask(task)}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Șterge taskul ${task.title}`}
                                >
                                  <Text style={styles.timelineChipDeleteText}>✕</Text>
                                </TouchableOpacity>
                              </View>
                            );
                          })
                        )}
                      </View>
                    </View>
                    );
                  })
                ) : selectedDayTasks.length === 0 ? (
                  <View style={styles.emptyDay}>
                    <Text style={styles.noTasksText}>Niciun task în această zi.</Text>
                    <TouchableOpacity
                      style={styles.addDayTaskBtn}
                      onPress={() => openAddTaskAt(9 * 60, 10 * 60)}
                      accessibilityRole="button"
                      accessibilityLabel="Adaugă un task nou"
                    >
                      <Text style={styles.addDayTaskBtnText}>➕ Adaugă task</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  selectedDayTasks.map((task) => {
                    const cat = categories.find((c) => c.id === task.categoryId);
                    const isExpanded = expandedTaskId === task.id;
                    const isOverlapping = dayAnalysis.overlappingIds.has(task.id);
                    const subTasks = (task.subTasks || []).filter(
                      (st) => typeof st !== 'string' || st
                    );
                    const timeRange = formatTaskTimeRange(task);

                    return (
                      <View
                        key={task.id}
                        style={[styles.dayTask, isOverlapping && styles.dayTaskOverlap]}
                      >
                        <View style={styles.dayTaskHeader}>
                          <TouchableOpacity
                            style={styles.dayTaskMain}
                            onPress={() => openTask(task.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Deschide taskul ${task.title}`}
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
                              {isOverlapping && (
                                <Text style={styles.dayTaskOverlapTag}>⚠️ Suprapunere</Text>
                              )}
                            </View>
                            <View style={styles.dayTaskRight}>
                              {timeRange ? (
                                <Text style={styles.dayTaskTime}>{timeRange}</Text>
                              ) : null}
                              <Text style={styles.dayTaskStatus}>
                                {task.completed ? '✅' : '⏳'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                          {subTasks.length > 0 && (
                            <TouchableOpacity
                              style={styles.dayTaskChevron}
                              onPress={() => setExpandedTaskId(isExpanded ? null : task.id)}
                              accessibilityRole="button"
                              accessibilityLabel="Arată subtask-urile"
                            >
                              <Text style={styles.dayTaskExpand}>
                                {isExpanded ? '▼' : '▶'}
                              </Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={styles.dayTaskDelete}
                            onPress={() => confirmDeleteTask(task)}
                            accessibilityRole="button"
                            accessibilityLabel={`Șterge taskul ${task.title}`}
                          >
                            <Text style={styles.dayTaskDeleteText}>🗑</Text>
                          </TouchableOpacity>
                        </View>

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
                            onPress={() => openTask(task.id)}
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
  // Când e o zi selectată, fereastra ocupă tot spațiul disponibil, iar lista
  // de taskuri se derulează în interior (nu mai iese din fereastră).
  cardExpandedFill: { height: '92%', maxHeight: '92%' },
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
  dayTasksSectionExpanded: { flex: 1 },
  dayTasksTitle: { fontSize: 13, fontWeight: '700', color: '#2C3E6B', marginBottom: 8 },
  dayTasksList: { maxHeight: 220 },
  dayTasksListExpanded: { flex: 1, paddingRight: 10 },
  noTasksText: { fontSize: 13, color: '#9BA8C0', textAlign: 'center', paddingVertical: 16 },
  emptyDay: { alignItems: 'center', paddingVertical: 8 },
  addDayTaskBtn: {
    marginTop: 4,
    backgroundColor: '#4A6CF7',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  addDayTaskBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },

  overlapNotice: {
    backgroundColor: '#FDECEA', borderRadius: 8, paddingVertical: 7,
    paddingHorizontal: 10, marginBottom: 6,
  },
  overlapNoticeText: { fontSize: 12, color: '#C0392B', fontWeight: '700' },
  freeNotice: {
    backgroundColor: '#EAF7F0', borderRadius: 8, paddingVertical: 7,
    paddingHorizontal: 10, marginBottom: 8,
  },
  freeNoticeText: { fontSize: 12, color: '#1E7A4B', fontWeight: '700' },

  dayTask: {
    backgroundColor: '#F8FAFF', borderRadius: 10, marginBottom: 6, overflow: 'hidden',
  },
  dayTaskOverlap: { borderWidth: 1, borderColor: '#E74C3C' },
  dayTaskHeader: {
    flexDirection: 'row', alignItems: 'center', padding: 10, gap: 4,
  },
  dayTaskMain: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 },
  dayTaskChevron: { paddingHorizontal: 8, paddingVertical: 4 },
  dayTaskPriority: { width: 4, height: 36, borderRadius: 2 },
  dayTaskInfo: { flex: 1 },
  dayTaskTitle: { fontSize: 13, fontWeight: '700', color: '#2C3E6B' },
  dayTaskTitleDone: { textDecorationLine: 'line-through', color: '#9BA8C0' },
  dayTaskCat: { fontSize: 11, marginTop: 2 },
  dayTaskOverlapTag: { fontSize: 10, color: '#C0392B', fontWeight: '700', marginTop: 2 },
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

  // Timeline pe ore (00:00 – 23:00)
  timelineRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    borderTopWidth: 1, borderTopColor: '#F0F4FF',
    paddingVertical: 4, gap: 8,
  },
  timelineHour: {
    width: 46, fontSize: 11, fontWeight: '700', color: '#9BA8C0',
    paddingTop: 3,
  },
  timelineRowNow: {
    backgroundColor: '#EEF3FF', borderTopColor: '#C7D6FF',
    marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8,
  },
  timelineHourNow: { color: '#4A6CF7' },
  timelineNowTag: {
    fontSize: 10, fontWeight: '800', color: '#FFFFFF',
    backgroundColor: '#4A6CF7', borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden',
  },
  timelineSlot: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4, minHeight: 22 },
  timelineFree: { fontSize: 11, color: '#9BA8C0', fontStyle: 'italic' },
  timelineFreeBtn: {
    borderWidth: 1, borderColor: '#D9E2F5', borderStyle: 'dashed',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  timelineChip: {
    backgroundColor: '#E8EDFF', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4, maxWidth: 260,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  timelineChipOverlap: {
    backgroundColor: '#FDECEA', borderWidth: 1, borderColor: '#E74C3C',
  },
  timelineChipMain: { flexShrink: 1 },
  timelineChipDelete: { paddingHorizontal: 2, paddingVertical: 2 },
  timelineChipDeleteText: { fontSize: 11, color: '#C0392B', fontWeight: '800' },
  timelineChipTitle: { fontSize: 11, fontWeight: '700', color: '#2C3E6B' },
  timelineChipCat: { fontSize: 10, marginTop: 1 },

  dayTaskDelete: { paddingHorizontal: 8, paddingVertical: 4 },
  dayTaskDeleteText: { fontSize: 14 },
});
