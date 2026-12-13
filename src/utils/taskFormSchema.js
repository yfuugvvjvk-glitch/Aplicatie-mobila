import defaultSchema from '../config/taskFormSchema.json';

export const TASK_FORM_SCHEMA_STORAGE_KEY = 'TaskManager_form_schema';

export function normalizeTaskFormSchema(value) {
  if (
    !value ||
    value.screen !== defaultSchema.screen ||
    !Array.isArray(value.fields) ||
    value.fields.length === 0 ||
    value.fields.length > defaultSchema.fields.length
  ) {
    throw new Error('Fișier JSON invalid: schema formularului nu are formatul așteptat.');
  }

  const defaultFields = new Map(defaultSchema.fields.map((field) => [field.id, field]));
  const fieldIds = new Set();
  const fields = value.fields.map((field) => {
    const defaultField = defaultFields.get(field?.id);
    if (
      !defaultField ||
      fieldIds.has(field.id) ||
      typeof field.label !== 'string' ||
      field.label.trim().length === 0 ||
      field.label.trim().length > 40 ||
      typeof field.visible !== 'boolean' ||
      !Number.isInteger(field.order) ||
      field.order < 1 ||
      field.order > value.fields.length ||
      field.required !== defaultField.required
    ) {
      throw new Error('Fișier JSON invalid: verifică etichetele și câmpurile formularului.');
    }

    fieldIds.add(field.id);
    return {
      id: field.id,
      label: field.label.trim(),
      visible: field.visible,
      order: field.order,
      required: defaultField.required,
    };
  });

  if (!fieldIds.has('title') || !fields.find((field) => field.id === 'title')?.visible) {
    throw new Error('Fișier JSON invalid: câmpul titlu trebuie inclus și să fie vizibil.');
  }

  const providedFields = [...fields].sort((left, right) => left.order - right.order);
  if (providedFields.some((field, index) => field.order !== index + 1)) {
    throw new Error('Fișier JSON invalid: ordinea câmpurilor trebuie să fie unică și consecutivă.');
  }

  const orderedFields = [
    ...providedFields,
    ...defaultSchema.fields.filter((field) => !fieldIds.has(field.id)),
  ].map((field, index) => ({ ...field, order: index + 1 }));

  return {
    version: Number.isInteger(value.version) ? value.version : defaultSchema.version,
    screen: defaultSchema.screen,
    fields: orderedFields,
  };
}
