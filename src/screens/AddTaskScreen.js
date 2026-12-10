/**
 * Ecran pentru adăugarea sau editarea unui task
 * Refolosit atât pentru creare cât și pentru editare
 */
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Switch,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { generateId } from "../utils/uuid";
import { useTask } from "../context/TaskContext";
import taskFormSchema from "../config/taskFormSchema.json";

const PRIORITIES = [
  { key: "low", label: "Scăzută", color: "#27AE60", icon: "🟢" },
  { key: "medium", label: "Medie", color: "#F5A623", icon: "🟡" },
  { key: "high", label: "Ridicată", color: "#E74C3C", icon: "🔴" },
];

export default function AddTaskScreen({ navigation, route }) {
  const { addTask, updateTask, categories, tasks } = useTask();
  const insets = useSafeAreaInsets();
  const editTaskId = route?.params?.taskId;
  const isEdit = !!editTaskId;

  // Dacă editare, populăm câmpurile cu datele existente
  const existingTask = isEdit ? tasks.find((t) => t.id === editTaskId) : null;

  const [title, setTitle] = useState(existingTask?.title || "");
  const [description, setDescription] = useState(existingTask?.description || "");
  const [priority, setPriority] = useState(existingTask?.priority || "medium");
  const [categoryId, setCategoryId] = useState(existingTask?.categoryId || null);
  // dueDate stocat ca obiect Date sau null
  const [dueDate, setDueDate] = useState(() => {
    if (!existingTask?.dueDate) return null;
    const d = new Date(existingTask.dueDate);
    return isNaN(d.getTime()) ? null : d;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [hasReminder, setHasReminder] = useState(existingTask?.hasReminder || false);
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(existingTask?.reminderMinutesBefore ?? 0);
  const [reminderRecurrence, setReminderRecurrence] = useState(existingTask?.reminderRecurrence || 'none');
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const configuredFields = [...taskFormSchema.fields]
    .filter((field) => field.visible)
    .sort((left, right) => left.order - right.order);

  const formatDateDisplay = (date) => {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) return null;
    return date.toLocaleDateString('ro-RO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const validate = () => {
    const newErrors = {};
    const titleField = taskFormSchema.fields.find((field) => field.id === "title");
    if (titleField?.required && title.trim().length < 2) {
      newErrors.title = "Titlul trebuie să aibă minim 2 caractere.";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (saving || !validate()) return;
    setSaveError("");

    const taskData = {
      id: existingTask?.id || generateId(),
      title: title.trim(),
      description: description.trim(),
      priority,
      categoryId,
      dueDate: dueDate ? dueDate.toISOString() : null,
      hasReminder,
      reminderMinutesBefore,
      reminderRecurrence,
      completed: existingTask?.completed || false,
      createdAt: existingTask?.createdAt || new Date().toISOString(),
      completedAt: existingTask?.completedAt || null,
    };

    try {
      setSaving(true);
      Keyboard.dismiss();
      if (isEdit) {
        await updateTask(taskData);
      } else {
        await addTask(taskData);
      }
      navigation.goBack();
    } catch (error) {
      setSaveError(error.message || "Task-ul nu a putut fi salvat.");
    } finally {
      setSaving(false);
    }
  };

  const onDateChange = (event, selectedDate) => {
    if (Platform.OS === "android") setShowDatePicker(false);
    if (event.type === "dismissed") return;
    if (selectedDate instanceof Date && !Number.isNaN(selectedDate.getTime())) {
      const normalized = new Date(selectedDate);
      normalized.setHours(12, 0, 0, 0);
      setDueDate(normalized);
      setSaveError("");
    }
  };

  const onDateDismiss = () => {
    setShowDatePicker(false);
  };

  const renderField = (field) => {
    switch (field.id) {
      case "title":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}{field.required ? " *" : ""}</Text>
            <TextInput
              style={[styles.input, errors.title && styles.inputError]}
              placeholder="ex: Pregătire prezentare..."
              value={title}
              onChangeText={(value) => { setTitle(value); setSaveError(""); }}
              maxLength={100}
              accessibilityLabel={field.label}
            />
            {errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
          </View>
        );
      case "description":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Adaugă detalii despre task..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              maxLength={500}
              accessibilityLabel={field.label}
            />
          </View>
        );
      case "priority":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={[
                    styles.priorityChip,
                    priority === item.key && {
                      backgroundColor: item.color,
                      borderColor: item.color,
                    },
                  ]}
                  onPress={() => setPriority(item.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: priority === item.key }}
                >
                  <Text style={styles.priorityIcon}>{item.icon}</Text>
                  <Text
                    style={[
                      styles.priorityLabel,
                      priority === item.key && { color: "#fff" },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      case "category":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.categoryRow}>
                <TouchableOpacity
                  style={[styles.categoryChip, !categoryId && styles.categoryActive]}
                  onPress={() => setCategoryId(null)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.categoryText, !categoryId && styles.categoryTextActive]}>
                    Niciuna
                  </Text>
                </TouchableOpacity>
                {categories.map((category) => (
                  <TouchableOpacity
                    key={category.id}
                    style={[
                      styles.categoryChip,
                      categoryId === category.id && {
                        backgroundColor: category.color,
                        borderColor: category.color,
                      },
                    ]}
                    onPress={() => setCategoryId(category.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: categoryId === category.id }}
                  >
                    <Text style={styles.categoryIcon}>{category.icon}</Text>
                    <Text
                      style={[
                        styles.categoryText,
                        categoryId === category.id && styles.categoryTextActive,
                      ]}
                    >
                      {category.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        );
      case "dueDate":
        return (
          <View style={styles.field}>
            <Text style={styles.label}>{field.label}</Text>
            {Platform.OS === 'web' ? (
              // Pe web folosim input HTML type=date cu picker nativ din browser
              <View style={styles.dateRow}>
                <View style={[styles.dateBtn, { flex: 1 }]}>
                  <Text style={styles.dateIcon}>📅</Text>
                  <input
                    type="date"
                    value={dueDate ? dueDate.toISOString().substring(0, 10) : ''}
                    min={new Date().toISOString().substring(0, 10)}
                    onChange={(e) => {
                      if (!e.target.value) { setDueDate(null); return; }
                      const d = new Date(e.target.value);
                      if (!isNaN(d.getTime())) {
                        d.setHours(12, 0, 0, 0);
                        setDueDate(d);
                      }
                    }}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      fontSize: 15,
                      color: dueDate ? '#2C3E6B' : '#9BA8C0',
                      backgroundColor: 'transparent',
                      cursor: 'pointer',
                    }}
                  />
                </View>
                {dueDate && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setDueDate(null)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              // Pe Android/iOS folosim DateTimePicker nativ
              <View style={styles.dateRow}>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => setShowDatePicker(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Alege data scadentă"
                >
                  <Text style={styles.dateIcon}>📅</Text>
                  <Text style={dueDate ? styles.dateBtnText : styles.datePlaceholder}>
                    {dueDate ? formatDateDisplay(dueDate) : "Alege o dată..."}
                  </Text>
                </TouchableOpacity>
                {dueDate && (
                  <TouchableOpacity
                    style={styles.dateClearBtn}
                    onPress={() => setDueDate(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Șterge data scadentă"
                  >
                    <Text style={styles.dateClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
            {showDatePicker && Platform.OS !== 'web' && (
              <DateTimePicker
                value={dueDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "default"}
                onChange={onDateChange}
                minimumDate={new Date()}
              />
            )}
            {showDatePicker && Platform.OS === "ios" && (
              <TouchableOpacity
                style={styles.dateConfirmBtn}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={styles.dateConfirmText}>Confirmă data</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      case "reminder":
        return (
          <View style={styles.field}>
            {/* Toggle principal reminder */}
            <View style={styles.reminderRow}>
              <View>
                <Text style={styles.label}>{field.label}</Text>
                <Text style={styles.reminderSub}>
                  {hasReminder ? 'Notificare activă 🔔' : 'Fără notificare'}
                </Text>
              </View>
              <Switch
                value={hasReminder}
                onValueChange={setHasReminder}
                trackColor={{ false: "#D0D8F0", true: "#4A6CF7" }}
                thumbColor={hasReminder ? "#fff" : "#f4f3f4"}
                accessibilityLabel={field.label}
              />
            </View>

            {/* Opțiuni avansate — afișate doar când reminder e activ */}
            {hasReminder && (
              <View style={styles.reminderOptions}>
                {/* Timp înainte */}
                <Text style={styles.reminderOptionLabel}>⏱️ Notifică cu:</Text>
                <View style={styles.reminderTimeRow}>
                  {[
                    { key: 0, label: 'La ora 9:00' },
                    { key: 30, label: '30 min' },
                    { key: 60, label: '1 oră' },
                    { key: 1440, label: '1 zi' },
                    { key: 2880, label: '2 zile' },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.reminderTimeChip,
                        reminderMinutesBefore === opt.key && styles.reminderTimeChipActive,
                      ]}
                      onPress={() => setReminderMinutesBefore(opt.key)}
                    >
                      <Text style={[
                        styles.reminderTimeText,
                        reminderMinutesBefore === opt.key && styles.reminderTimeTextActive,
                      ]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Recurență */}
                <Text style={[styles.reminderOptionLabel, { marginTop: 10 }]}>🔄 Recurență:</Text>
                <View style={styles.reminderTimeRow}>
                  {[
                    { key: 'none', label: 'O dată' },
                    { key: 'daily', label: 'Zilnic' },
                    { key: 'permanent', label: 'Permanent' },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.reminderTimeChip,
                        reminderRecurrence === opt.key && styles.reminderTimeChipActive,
                      ]}
                      onPress={() => setReminderRecurrence(opt.key)}
                    >
                      <Text style={[
                        styles.reminderTimeText,
                        reminderRecurrence === opt.key && styles.reminderTimeTextActive,
                      ]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Explicație recurență */}
                <Text style={styles.reminderRecurrenceNote}>
                  {reminderRecurrence === 'daily'
                    ? '📅 Vei primi notificare în fiecare zi până la finalizare'
                    : reminderRecurrence === 'permanent'
                    ? '🔁 Notificare permanentă — nu dispare până o marchezi'
                    : '🔔 Notificare unică la data scadentă'}
                </Text>
              </View>
            )}
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: 40 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.screenTitle}>
          {isEdit ? "Editare task" : "Task nou"}
        </Text>

        {configuredFields.map((field) => (
          <React.Fragment key={field.id}>{renderField(field)}</React.Fragment>
        ))}

        {/* Buton salvare */}
        {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={isEdit ? "Salvează modificările" : "Adaugă task"}
        >
          <Text style={styles.saveBtnText}>
            {saving ? "Se salvează..." : isEdit ? "💾 Salvează modificările" : "➕ Adaugă task"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Anulează"
        >
          <Text style={styles.cancelBtnText}>Anulează</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F0F4FF" },
  content: { padding: 20, paddingBottom: 40 },
  screenTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#2C3E6B",
    marginBottom: 24,
    marginTop: 8,
  },
  field: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: "600", color: "#5A6A9A", marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#2C3E6B",
    backgroundColor: "#fff",
  },
  inputError: { borderColor: "#E74C3C" },
  textArea: { height: 100, textAlignVertical: "top" },
  errorText: { color: "#E74C3C", fontSize: 12, marginTop: 4 },
  saveError: {
    color: "#B42318",
    backgroundColor: "#FDECEA",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 13,
  },
  priorityRow: { flexDirection: "row", gap: 10 },
  priorityChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
    gap: 4,
  },
  priorityIcon: { fontSize: 14 },
  priorityLabel: { fontSize: 13, fontWeight: "600", color: "#5A6A9A" },
  categoryRow: { flexDirection: "row", gap: 8, paddingVertical: 4 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
    gap: 4,
  },
  categoryActive: { backgroundColor: "#4A6CF7", borderColor: "#4A6CF7" },
  categoryIcon: { fontSize: 14 },
  categoryText: { fontSize: 13, fontWeight: "600", color: "#5A6A9A" },
  categoryTextActive: { color: "#fff" },
  // Date picker styles
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  dateIcon: { fontSize: 18 },
  dateBtnText: { fontSize: 15, color: "#2C3E6B", fontWeight: "600" },
  datePlaceholder: { fontSize: 15, color: "#9BA8C0" },
  dateClearBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FDECEA",
    alignItems: "center",
    justifyContent: "center",
  },
  dateClearText: { color: "#E74C3C", fontWeight: "700", fontSize: 14 },
  dateConfirmBtn: {
    marginTop: 10,
    backgroundColor: "#4A6CF7",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  dateConfirmText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  reminderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 4,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
  },
  reminderSub: { fontSize: 12, color: "#7B8AB8", marginTop: 2 },
  reminderOptions: {
    backgroundColor: "#F8FAFF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E8EDFF",
  },
  reminderOptionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5A6A9A",
    marginBottom: 8,
  },
  reminderTimeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  reminderTimeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
    backgroundColor: "#fff",
  },
  reminderTimeChipActive: {
    backgroundColor: "#4A6CF7",
    borderColor: "#4A6CF7",
  },
  reminderTimeText: {
    fontSize: 13,
    color: "#5A6A9A",
    fontWeight: "600",
  },
  reminderTimeTextActive: { color: "#fff" },
  reminderRecurrenceNote: {
    fontSize: 12,
    color: "#7B8AB8",
    marginTop: 10,
    lineHeight: 18,
  },
  saveBtn: {
    backgroundColor: "#4A6CF7",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 12,
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  cancelBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#D0D8F0",
  },
  cancelBtnText: { color: "#7B8AB8", fontWeight: "600", fontSize: 15 },
});
