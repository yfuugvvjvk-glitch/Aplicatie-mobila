/**
 * Editor vizual drag-and-drop pentru schema formularului de task
 * Funcționează pe web și mobile (reordonare, vizibilitate, etichete)
 * Metadata-driven: exportă/importă taskFormSchema.json
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import defaultSchema from '../config/taskFormSchema.json';
import {
  normalizeTaskFormSchema,
  TASK_FORM_SCHEMA_STORAGE_KEY,
} from '../utils/taskFormSchema';

// Icoane pentru fiecare câmp
const FIELD_ICONS = {
  title: '📝',
  description: '📄',
  priority: '🎯',
  category: '📁',
  dueDate: '📅',
  startsAt: '▶️',
  endsAt: '⏹️',
  reminder: '🔔',
};

export default function SchemaEditorScreen({ navigation }) {
  const [fields, setFields] = useState([...defaultSchema.fields].sort((a, b) => a.order - b.order));
  const [saved, setSaved] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [editingLabel, setEditingLabel] = useState(null); // id câmp în editare
  const [schemaError, setSchemaError] = useState('');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(TASK_FORM_SCHEMA_STORAGE_KEY)
      .then((storedSchema) => {
        if (storedSchema && active) {
          setFields(normalizeTaskFormSchema(JSON.parse(storedSchema)).fields);
        }
      })
      .catch((error) => {
        if (active) setSchemaError(error.message || 'Schema salvată nu a putut fi încărcată.');
      });
    return () => {
      active = false;
    };
  }, []);

  // ─── Salvare schema în AsyncStorage ──────────────────────────────────────────
  const saveSchema = async (newFields) => {
    try {
      const schema = normalizeTaskFormSchema({
      version: defaultSchema.version,
      screen: defaultSchema.screen,
      fields: newFields.map((f, i) => ({ ...f, order: i + 1 })),
      });
      await AsyncStorage.setItem(TASK_FORM_SCHEMA_STORAGE_KEY, JSON.stringify(schema));
      setFields(schema.fields);
      setSchemaError('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      setSchemaError(error.message || 'Schema nu a putut fi salvată.');
    }
  };

  const downloadSchema = () => {
    const schema = normalizeTaskFormSchema({
      version: defaultSchema.version,
      screen: defaultSchema.screen,
      fields: fields.map((field, index) => ({ ...field, order: index + 1 })),
    });
    const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'taskFormSchema.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importSchema = () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const schema = normalizeTaskFormSchema(JSON.parse(await file.text()));
          await AsyncStorage.setItem(TASK_FORM_SCHEMA_STORAGE_KEY, JSON.stringify(schema));
          setFields(schema.fields);
          setSchemaError('');
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        } catch (error) {
          setSchemaError(error.message || 'Fișierul JSON nu a putut fi importat.');
        }
      };
      input.click();
    }
  };

  // ─── Resetare la schema implicită ─────────────────────────────────────────────
  const resetSchema = () => {
    const reset = async () => {
      const resetFields = [...defaultSchema.fields].sort((a, b) => a.order - b.order);
      try {
        await AsyncStorage.removeItem(TASK_FORM_SCHEMA_STORAGE_KEY);
        setFields(resetFields);
        setSchemaError('');
      } catch (error) {
        setSchemaError(error.message || 'Schema nu a putut fi resetată.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Resetezi schema la valorile implicite?')) reset();
    } else {
      Alert.alert('Resetare', 'Resetezi schema la valorile implicite?', [
        { text: 'Anulează', style: 'cancel' },
        { text: 'Resetează', style: 'destructive', onPress: reset },
      ]);
    }
  };

  // ─── Toggle vizibilitate câmp ─────────────────────────────────────────────────
  const toggleVisible = (id) => {
    // Titlul e obligatoriu — nu poate fi ascuns
    if (id === 'title') return;
    setFields((prev) => prev.map((f) => f.id === id ? { ...f, visible: !f.visible } : f));
  };

  // ─── Modificare etichetă ──────────────────────────────────────────────────────
  const updateLabel = (id, label) => {
    setFields((prev) => prev.map((f) => f.id === id ? { ...f, label } : f));
  };

  // ─── Mutare câmp sus/jos ──────────────────────────────────────────────────────
  const moveField = (index, direction) => {
    const newFields = [...fields];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= newFields.length) return;
    [newFields[index], newFields[targetIndex]] = [newFields[targetIndex], newFields[index]];
    setFields(newFields);
  };

  // ─── Drag and drop pe web ─────────────────────────────────────────────────────
  const handleDragStart = (index) => setDragIndex(index);
  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === index) return;
    const newFields = [...fields];
    const dragged = newFields.splice(dragIndex, 1)[0];
    newFields.splice(index, 0, dragged);
    setFields(newFields);
    setDragIndex(index);
  };
  const handleDragEnd = () => setDragIndex(null);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Înapoi</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Editor formular</Text>
        <TouchableOpacity onPress={resetSchema} style={styles.resetBtn}>
          <Text style={styles.resetBtnText}>↺ Reset</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.subtitle}>
        {Platform.OS === 'web'
          ? 'Trage câmpurile pentru a le reordona • Editează etichete • Activează/dezactivează'
          : 'Folosește săgețile ↑↓ pentru reordonare • Editează etichete'}
      </Text>

      <ScrollView contentContainerStyle={styles.list}>
        {fields.map((field, index) => (
          <View
            key={field.id}
            style={[
              styles.fieldCard,
              !field.visible && styles.fieldCardHidden,
              dragIndex === index && styles.fieldCardDragging,
            ]}
            // Drag and drop props pentru web
            {...(Platform.OS === 'web' ? {
              draggable: field.id !== 'title',
              onDragStart: () => handleDragStart(index),
              onDragOver: (e) => handleDragOver(e, index),
              onDragEnd: handleDragEnd,
            } : {})}
          >
            {/* Icon + drag handle */}
            <Text style={styles.fieldIcon}>{FIELD_ICONS[field.id] || '📋'}</Text>

            {/* Label editabil */}
            <View style={styles.fieldInfo}>
              {editingLabel === field.id ? (
                <TextInput
                  style={styles.labelInput}
                  value={field.label}
                  onChangeText={(text) => updateLabel(field.id, text)}
                  onBlur={() => setEditingLabel(null)}
                  autoFocus
                  maxLength={40}
                />
              ) : (
                <TouchableOpacity onPress={() => setEditingLabel(field.id)}>
                  <Text style={[styles.fieldLabel, !field.visible && styles.fieldLabelHidden]}>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </Text>
                  <Text style={styles.fieldId}>{field.id}</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Controale */}
            <View style={styles.fieldControls}>
              {/* Săgeți sus/jos (mobile și web) */}
              {Platform.OS !== 'web' && (
                <View style={styles.arrows}>
                  <TouchableOpacity
                    onPress={() => moveField(index, -1)}
                    disabled={index === 0}
                    style={[styles.arrowBtn, index === 0 && styles.arrowDisabled]}
                  >
                    <Text style={styles.arrowText}>↑</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => moveField(index, 1)}
                    disabled={index === fields.length - 1}
                    style={[styles.arrowBtn, index === fields.length - 1 && styles.arrowDisabled]}
                  >
                    <Text style={styles.arrowText}>↓</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Toggle vizibilitate */}
              <Switch
                value={field.visible}
                onValueChange={() => toggleVisible(field.id)}
                disabled={field.id === 'title'}
                trackColor={{ false: '#D0D8F0', true: '#4A6CF7' }}
                thumbColor={field.visible ? '#fff' : '#f4f3f4'}
                accessibilityLabel={`${field.visible ? 'Ascunde' : 'Arată'} câmpul ${field.label}`}
              />
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Preview */}
      <View style={styles.previewSection}>
        <Text style={styles.previewTitle}>Preview ordine câmpuri:</Text>
        <Text style={styles.previewText}>
          {fields.filter((f) => f.visible).map((f) => f.label).join(' → ')}
        </Text>
      </View>

      {/* Buton salvare */}
      {schemaError ? <Text style={styles.errorText}>{schemaError}</Text> : null}
      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.saveBtn, saved && styles.saveBtnSuccess]}
          onPress={() => saveSchema(fields)}
        >
          <Text style={styles.saveBtnText}>{saved ? '✅ Salvat!' : '💾 Salvează'}</Text>
        </TouchableOpacity>
        {Platform.OS === 'web' && (
          <>
            <TouchableOpacity style={styles.importBtn} onPress={importSchema}>
              <Text style={styles.saveBtnText}>📂 Importă JSON</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.exportBtn} onPress={downloadSchema}>
              <Text style={styles.saveBtnText}>⬇️ Descarcă JSON</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      {Platform.OS === 'web' && (
        <Text style={styles.webHint}>Importul aplică schema în aplicație și o salvează local.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 12,
    backgroundColor: '#4A6CF7',
  },
  backBtn: { padding: 8 },
  backBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800', color: '#fff' },
  resetBtn: { padding: 8 },
  resetBtnText: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
  subtitle: {
    fontSize: 12,
    color: '#7B8AB8',
    textAlign: 'center',
    padding: 12,
    backgroundColor: '#E8EDFF',
  },
  list: { padding: 16, paddingBottom: 8 },
  fieldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#2C3E6B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: '#4A6CF7',
    cursor: Platform.OS === 'web' ? 'grab' : 'default',
  },
  fieldCardHidden: {
    opacity: 0.5,
    borderLeftColor: '#D0D8F0',
  },
  fieldCardDragging: {
    opacity: 0.4,
    borderLeftColor: '#F5A623',
  },
  fieldIcon: { fontSize: 24, marginRight: 12 },
  fieldInfo: { flex: 1 },
  fieldLabel: { fontSize: 15, fontWeight: '700', color: '#2C3E6B' },
  fieldLabelHidden: { color: '#9BA8C0', textDecorationLine: 'line-through' },
  fieldId: { fontSize: 11, color: '#9BA8C0', marginTop: 2 },
  labelInput: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2C3E6B',
    borderBottomWidth: 2,
    borderBottomColor: '#4A6CF7',
    paddingBottom: 2,
    minWidth: 120,
  },
  fieldControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrows: { flexDirection: 'column', gap: 4 },
  arrowBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E8EDFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowDisabled: { opacity: 0.3 },
  arrowText: { fontSize: 14, color: '#4A6CF7', fontWeight: '700' },
  previewSection: {
    margin: 16,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E8EDFF',
  },
  previewTitle: { fontSize: 12, fontWeight: '700', color: '#7B8AB8', marginBottom: 6 },
  previewText: { fontSize: 13, color: '#2C3E6B', lineHeight: 20 },
  saveBtn: {
    flex: 1,
    backgroundColor: '#4A6CF7',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4,
  },
  importBtn: {
    flex: 1,
    backgroundColor: '#27AE60',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  exportBtn: {
    flex: 1,
    backgroundColor: '#7B8AB8',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnSuccess: { backgroundColor: '#27AE60' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  errorText: {
    color: '#E74C3C',
    textAlign: 'center',
    marginHorizontal: 16,
    marginTop: 8,
  },
  webHint: {
    textAlign: 'center',
    fontSize: 12,
    color: '#7B8AB8',
    marginHorizontal: 16,
    marginBottom: 16,
    lineHeight: 18,
  },
});
