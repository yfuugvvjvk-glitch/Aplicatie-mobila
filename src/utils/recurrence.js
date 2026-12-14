import { generateId } from './uuid';

function setCalendarDate(value, dateValue) {
  const [year, month, day] = dateValue.split('-').map(Number);
  const parsedDate = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsedDate.getTime())
    || parsedDate.getFullYear() !== year
    || parsedDate.getMonth() !== month - 1
    || parsedDate.getDate() !== day
  ) return null;
  const date = new Date(value);
  date.setDate(1);
  date.setFullYear(year, month - 1, 1);
  date.setDate(day);
  return date;
}

function advanceFromAnchor(value, frequency, interval, occurrence) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  if (frequency === 'daily') {
    date.setDate(date.getDate() + occurrence);
  } else if (frequency === 'weekly') {
    date.setDate(date.getDate() + 7 * occurrence);
  } else if (frequency === 'monthly') {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + occurrence);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  } else if (frequency === 'yearly') {
    const month = date.getMonth();
    const day = date.getDate();
    date.setDate(1);
    date.setFullYear(date.getFullYear() + occurrence);
    date.setMonth(month);
    const lastDay = new Date(date.getFullYear(), month + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  } else if (frequency === 'every_n_days') {
    date.setDate(date.getDate() + interval * occurrence);
  } else {
    return null;
  }
  return date;
}

export function getNextRecurrenceDate(
  currentValue,
  frequency,
  interval = 1,
  recurrenceDates = [],
  anchorValue = currentValue,
  occurrenceIndex = 0,
) {
  if (frequency === 'selected_dates') {
    const current = new Date(currentValue);
    if (Number.isNaN(current.getTime())) return null;
    const nextDate = [...new Set(recurrenceDates)]
      .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
      .sort()
      .find((date) => {
        const candidate = setCalendarDate(current, date);
        return candidate && candidate.getTime() > current.getTime();
      });
    return nextDate ? setCalendarDate(current, nextDate) : null;
  }
  return advanceFromAnchor(anchorValue, frequency, interval, occurrenceIndex + 1);
}

export function createNextSubTaskOccurrence(subTask) {
  if (!subTask?.startsAt || !subTask?.endsAt || !subTask.recurrence || subTask.recurrence === 'none') {
    return null;
  }
  const recurrenceIndex = Math.max(0, Number(subTask.recurrenceIndex) || 0) + 1;
  const nextStart = getNextRecurrenceDate(
    subTask.startsAt,
    subTask.recurrence,
    subTask.recurrenceInterval || 1,
    subTask.recurrenceDates || [],
    subTask.recurrenceAnchorAt || subTask.startsAt,
    recurrenceIndex - 1,
  );
  if (!nextStart) return null;

  const duration = new Date(subTask.endsAt).getTime() - new Date(subTask.startsAt).getTime();
  if (!Number.isFinite(duration) || duration <= 0) return null;
  return {
    ...subTask,
    id: generateId(),
    recurrenceSeriesId: subTask.recurrenceSeriesId || subTask.id,
    recurrenceAnchorAt: subTask.recurrenceAnchorAt || subTask.startsAt,
    recurrenceIndex,
    title: `${subTask.title} (repetarea ${recurrenceIndex})`,
    startsAt: nextStart.toISOString(),
    endsAt: new Date(nextStart.getTime() + duration).toISOString(),
    completed: false,
    completedAt: null,
    completionReview: null,
  };
}

export function createNextTaskOccurrence(task, now = new Date().toISOString()) {
  const frequency = task.taskRecurrence || 'none';
  if (frequency === 'none' || task.recurrenceStopped) return null;
  const recurrenceIndex = Math.max(0, Number(task.recurrenceIndex) || 0) + 1;
  const recurrenceSeriesId = task.recurrenceSeriesId || task.id;

  const anchorKey = task.startsAt ? 'startsAt' : task.dueDate ? 'dueDate' : null;
  if (!anchorKey) return null;

  const currentAnchor = new Date(task[anchorKey]);
  const nextAnchor = getNextRecurrenceDate(
    task[anchorKey],
    frequency,
    Math.max(1, Number(task.taskRecurrenceInterval) || 1),
    task.taskRecurrenceDates || [],
    task.recurrenceAnchorAt || task[anchorKey],
    recurrenceIndex - 1,
  );
  if (!nextAnchor) return null;

  const delta = nextAnchor.getTime() - currentAnchor.getTime();
  const dayDelta = Math.round((
    Date.UTC(
      nextAnchor.getFullYear(),
      nextAnchor.getMonth(),
      nextAnchor.getDate(),
    )
    - Date.UTC(
      currentAnchor.getFullYear(),
      currentAnchor.getMonth(),
      currentAnchor.getDate(),
    )
  ) / 86400000);
  const shift = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Date(date.getTime() + delta).toISOString();
  };

  const subTasks = (task.subTasks || [])
    .filter((item) => typeof item === 'string'
      || (item.repeatWithTask !== false && Number(item.recurrenceIndex || 0) === 0))
    .map((item) => {
      if (typeof item === 'string') return item;
      const startsAt = shift(item.startsAt);
      return {
        ...item,
        id: generateId(),
        recurrenceIndex: 0,
        recurrenceAnchorAt: item.recurrence ? startsAt : item.recurrenceAnchorAt,
        recurrenceDates: (item.recurrenceDates || []).map((dateValue) => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return dateValue;
          const date = new Date(`${dateValue}T00:00:00.000Z`);
          if (Number.isNaN(date.getTime())) return dateValue;
          date.setUTCDate(date.getUTCDate() + dayDelta);
          return date.toISOString().slice(0, 10);
        }),
        completed: false,
        completedAt: null,
        completionReview: null,
        startsAt,
        endsAt: shift(item.endsAt),
      };
    });

  return {
    ...task,
    id: `${recurrenceSeriesId}__recurrence_${recurrenceIndex}`,
    dueDate: shift(task.dueDate),
    startsAt: shift(task.startsAt),
    endsAt: shift(task.endsAt),
    reminderAt: shift(task.reminderAt),
    reminderWindowStart: shift(task.reminderWindowStart),
    reminderWindowEnd: shift(task.reminderWindowEnd),
    subTasks,
    recurrenceSeriesId,
    recurrenceAnchorAt: task.recurrenceAnchorAt || task[anchorKey],
    completed: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    recurrenceIndex,
  };
}
