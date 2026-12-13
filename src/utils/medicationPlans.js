import { generateId } from './uuid';

export function normalizeMedicationPlans(value) {
  const savedPlans = Array.isArray(value?.medications)
    ? value.medications
    : value
    ? [value]
    : [];
  return savedPlans.map((plan) => ({
    id: plan.id || generateId(),
    name: plan.name || '',
    doseAmount: String(plan.doseAmount ?? plan.dose?.match(/^\s*\d+(?:[.,]\d+)?/)?.[0] ?? ''),
    doseUnit: plan.doseUnit
      || (plan.dose ? String(plan.dose).replace(/^\s*\d+(?:[.,]\d+)?\s*/, '') : ''),
    timesPerDay: String(plan.timesPerDay || plan.times?.length || 1),
    times: Array.isArray(plan.times)
      ? [...plan.times]
      : String(plan.times || '').split(',').map((time) => time.trim()).filter(Boolean),
    startDate: plan.startDate || '',
    endDate: plan.endDate || '',
  }));
}

export function isValidMedicationPlan(plan) {
  const amount = Number(String(plan.doseAmount || '').replace(',', '.'));
  const timesPerDay = Number(plan.timesPerDay);
  const isCalendarDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  return plan.name.trim().length >= 2
    && Number.isFinite(amount)
    && amount > 0
    && plan.doseUnit.trim().length >= 1
    && Number.isInteger(timesPerDay)
    && timesPerDay >= 1
    && timesPerDay <= 12
    && plan.times.length === timesPerDay
    && plan.times.every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    && isCalendarDate(plan.startDate)
    && isCalendarDate(plan.endDate)
    && plan.endDate >= plan.startDate;
}

export function formatMedicationDose(plan) {
  return `${plan.doseAmount} ${plan.doseUnit}`.trim();
}
