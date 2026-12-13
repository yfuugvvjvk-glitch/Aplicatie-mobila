/**
 * Ecranul de Mesaje
 * Structură:
 *  - Tab-uri: Mesaj nou | Trimise | Primite | Istoric | Modificări
 *  - Mesaj nou: Destinatar → Atașează task/subtask → Text → Trimite
 *  - Primite: buton "Salvează ca task personal" — task-ul devine al tău, nu mai e vizibil celuilalt
 *  - Istoric: tot ce s-a trimis/primit + modificări
 *  - Modificări: task-urile modificate după trimitere
 */
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTask } from '../context/TaskContext';
import { DEMO_TEST_ACCOUNTS } from '../utils/demoAccounts';
import { generateId } from '../utils/uuid';

// ─── Utilitare ────────────────────────────────────────────────────────────────
function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('ro-RO', {
    day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit',
  });
}

function getAccountName(id) {
  return DEMO_TEST_ACCOUNTS.find((a) => a.id === id)?.name || id;
}

// ─── Componentă card mesaj ────────────────────────────────────────────────────
function MessageCard({ message, currentUserId, tasks, onSaveAsPersonal, onEdit, onDelete, navigation }) {
  const [expanded, setExpanded] = useState(false);
  const isOwn = message.senderId === currentUserId;
  const isReceived = (message.recipientIds || []).includes(currentUserId);
  const task = tasks.find((t) => t.id === message.taskId);

  const recipientNames = (message.recipientIds || []).map(getAccountName).join(', ');
  const senderName = getAccountName(message.senderId);

  return (
    <View style={[styles.msgCard, isOwn && styles.msgCardOwn]}>
      {/* Header */}
      <TouchableOpacity style={styles.msgHeader} onPress={() => setExpanded((v) => !v)}>
        <View style={styles.msgHeaderLeft}>
          <View style={[styles.msgAvatar, { backgroundColor: isOwn ? '#4A6CF7' : '#27AE60' }]}>
            <Text style={styles.msgAvatarText}>{senderName[0]?.toUpperCase()}</Text>
          </View>
          <View style={styles.msgHeaderInfo}>
            <Text style={styles.msgSender}>
              {isOwn ? `Către: ${recipientNames}` : `De la: ${senderName}`}
            </Text>
            <Text style={styles.msgTime}>{formatDate(message.createdAt)}</Text>
          </View>
        </View>
        <Text style={styles.msgExpandIcon}>{expanded ? '▼' : '▶'}</Text>
      </TouchableOpacity>

      {/* Text mesaj */}
      {message.text ? (
        <Text style={styles.msgText} numberOfLines={expanded ? undefined : 2}>
          {message.text}
        </Text>
      ) : null}

      {/* Task atașat */}
      {message.taskSnapshot && (
        <View style={styles.msgTaskBox}>
          <Text style={styles.msgTaskIcon}>📋</Text>
          <View style={styles.msgTaskInfo}>
            <Text style={styles.msgTaskTitle}>{message.taskSnapshot.title}</Text>
            <Text style={[
              styles.msgTaskStatus,
              { color: message.taskSnapshot.completed ? '#27AE60' : '#F5A623' },
            ]}>
              {message.taskSnapshot.completed ? '✅ Finalizat' : '⏳ Activ'}
            </Text>
            {expanded && (message.taskSnapshot.subTasks || []).length > 0 && (
              <View style={styles.msgSubTasks}>
                {(message.taskSnapshot.subTasks || []).map((st, i) => (
                  <Text key={i} style={styles.msgSubTask}>
                    {typeof st === 'string'
                      ? `• ${st}`
                      : `${st.completed ? '✅' : '○'} ${st.title}`}
                  </Text>
                ))}
              </View>
            )}
          </View>
        </View>
      )}

      {/* Status modificare */}
      {message.status === 'edited' && (
        <Text style={styles.msgStatusBadge}>✏️ Mesaj editat</Text>
      )}
      {message.status === 'progress_updated' && (
        <Text style={styles.msgStatusBadge}>🔄 Progres actualizat</Text>
      )}

      {/* Acțiuni */}
      {expanded && (
        <View style={styles.msgActions}>
          {/* Primit — salvare ca task personal + editare */}
          {isReceived && message.taskSnapshot && (
            <View style={styles.msgReceivedActions}>
              {!message.savedAsPersonal ? (
                <TouchableOpacity
                  style={styles.btnSave}
                  onPress={() => onSaveAsPersonal(message)}
                  accessibilityRole="button"
                  accessibilityLabel="Salvează ca task personal"
                >
                  <Text style={styles.btnSaveText}>💾 Salvează ca task personal</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.savedBadge}>✅ Salvat</Text>
              )}
              {/* Buton Editare — vizibil mereu pentru task-urile primite */}
              <TouchableOpacity
                style={styles.btnEdit}
                onPress={async () => {
                  if (message.savedAsPersonal && task) {
                    // Task deja salvat — deschide editare directă
                    navigation.navigate('Home', { screen: 'AddTask', params: { taskId: task.id } });
                  } else {
                    // Salvează mai întâi ca task personal, apoi deschide editare
                    await onSaveAsPersonal(message);
                    // Mic delay pentru ca task-ul să apară în store
                    setTimeout(() => {
                      if (message.taskId) {
                        navigation.navigate('Home', { screen: 'AddTask', params: { taskId: message.taskId } });
                      }
                    }, 500);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Editează task ca task personal"
              >
                <Text style={styles.btnEditText}>✏️ Editează task</Text>
              </TouchableOpacity>
            </View>
          )}
          {isReceived && !message.taskSnapshot && (
            <Text style={styles.savedBadge}>📩 Mesaj fără task atașat</Text>
          )}

          {/* Deschide task (propriu) */}
          {isOwn && task && (
            <TouchableOpacity
              style={styles.btnOpen}
              onPress={() => navigation.navigate('Home', {
                screen: 'TaskDetail',
                params: { taskId: task.id },
              })}
            >
              <Text style={styles.btnOpenText}>🔗 Deschide task</Text>
            </TouchableOpacity>
          )}

          {/* Editare / Ștergere (propriu) */}
          {isOwn && (
            <View style={styles.msgOwnActions}>
              <TouchableOpacity style={styles.btnEdit} onPress={() => onEdit(message)}>
                <Text style={styles.btnEditText}>✏️ Editează</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnDelete} onPress={() => onDelete(message)}>
                <Text style={styles.btnDeleteText}>🗑️ Șterge</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Ecranul principal ────────────────────────────────────────────────────────
const TABS = [
  { key: 'nou', label: '✉️ Mesaj nou' },
  { key: 'trimise', label: '📤 Trimise' },
  { key: 'primite', label: '📥 Primite' },
  { key: 'istoric', label: '📜 Istoric' },
  { key: 'modificari', label: '🔄 Modificări' },
];

export default function MessagingScreen({ navigation }) {
  const {
    user, tasks, categories,
    demoMessages, sendDemoMessage,
    editDemoMessage, deleteDemoMessage,
    addTask,
  } = useTask();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState('nou');

  // ── Stare Mesaj Nou ──
  const [recipientId, setRecipientId] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [showTaskPicker, setShowTaskPicker] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [busy, setBusy] = useState(false);

  // ── Stare Editare ──
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');

  // ── Date ──
  const recipients = DEMO_TEST_ACCOUNTS.filter((a) => a.id !== user?.id);

  const messages = useMemo(() => {
    if (!demoMessages) return [];
    return demoMessages
      .filter((m) => !m.deleted)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [demoMessages]);

  const sentMessages = messages.filter((m) => m.senderId === user?.id);
  const receivedMessages = messages.filter((m) => (m.recipientIds || []).includes(user?.id));
  const modifiedMessages = messages.filter((m) =>
    m.status === 'edited' || m.status === 'progress_updated'
  );

  // Task-uri grupate pe categorii pentru picker
  const categoriesWithTasks = useMemo(() => {
    const used = new Set(tasks.map((t) => t.categoryId).filter(Boolean));
    return categories.filter((c) => used.has(c.id));
  }, [tasks, categories]);

  const tasksInCategory = useMemo(() =>
    selectedCategoryId ? tasks.filter((t) => t.categoryId === selectedCategoryId) : [],
    [tasks, selectedCategoryId]
  );

  // ── Handlers ──
  const toggleTask = (taskId) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const handleSend = async () => {
    if (!recipientId) {
      const msg = 'Selectează un destinatar.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Mesaj', msg);
      return;
    }
    if (!messageText.trim() && selectedTaskIds.length === 0) {
      const msg = 'Scrie un mesaj sau atașează un task.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Mesaj', msg);
      return;
    }
    setBusy(true);
    try {
      // Trimite câte un mesaj pentru fiecare task selectat (sau unul singur fără task)
      if (selectedTaskIds.length === 0) {
        await sendDemoMessage({ recipientIds: [recipientId], text: messageText });
      } else {
        for (const taskId of selectedTaskIds) {
          await sendDemoMessage({
            recipientIds: [recipientId],
            text: messageText,
            taskId,
          });
        }
      }
      setMessageText('');
      setSelectedTaskIds([]);
      setSelectedCategoryId(null);
      setRecipientId(null);
      setActiveTab('trimise');
    } catch (error) {
      const msg = error.message || 'Mesajul nu a putut fi trimis.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Eroare', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAsPersonal = async (message) => {
    const sourceTask = tasks.find((t) => t.id === message.taskId);
    if (!sourceTask) {
      const msg = 'Task-ul nu mai este disponibil.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Task personal', msg);
      return;
    }
    try {
      await addTask({
        ...sourceTask,
        id: generateId(),
        title: sourceTask.title,
        visibility: 'personal',
        completed: false,
        completedAt: null,
        createdAt: new Date().toISOString(),
        recurrenceSeriesId: null,
        recurrenceIndex: 0,
      });
      // Marchează mesajul ca salvat
      if (typeof editDemoMessage === 'function') {
        await editDemoMessage(message.id, message.text || '', { savedAsPersonal: true });
      }
      const msg = `Task-ul "${sourceTask.title}" a fost salvat ca task personal. Nu mai este vizibil celuilalt utilizator.`;
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('✅ Salvat', msg);
    } catch (error) {
      const msg = error.message || 'Task-ul nu a putut fi salvat.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Eroare', msg);
    }
  };

  const handleEdit = (message) => {
    setEditingId(message.id);
    setEditingText(message.text || '');
  };

  const handleEditSave = async () => {
    try {
      await editDemoMessage(editingId, editingText);
      setEditingId(null);
      setEditingText('');
    } catch (error) {
      const msg = error.message || 'Mesajul nu a putut fi modificat.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Eroare', msg);
    }
  };

  const handleDelete = (message) => {
    const remove = () => deleteDemoMessage(message.id).catch((e) => {
      Platform.OS === 'web' ? window.alert(e.message) : Alert.alert('Eroare', e.message);
    });
    if (Platform.OS === 'web') {
      if (window.confirm('Ștergi acest mesaj?')) remove();
    } else {
      Alert.alert('Șterge mesaj', 'Ești sigur?', [
        { text: 'Anulează', style: 'cancel' },
        { text: 'Șterge', style: 'destructive', onPress: remove },
      ]);
    }
  };

  const renderMessages = (list) => {
    if (list.length === 0) {
      return (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyText}>Niciun mesaj.</Text>
        </View>
      );
    }
    return list.map((msg) => {
      if (editingId === msg.id) {
        return (
          <View key={msg.id} style={[styles.msgCard, styles.msgCardOwn]}>
            <TextInput
              style={styles.editInput}
              value={editingText}
              onChangeText={setEditingText}
              multiline
              autoFocus
            />
            <View style={styles.msgActions}>
              <TouchableOpacity style={styles.btnSave} onPress={handleEditSave}>
                <Text style={styles.btnSaveText}>💾 Salvează</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnOpen} onPress={() => setEditingId(null)}>
                <Text style={styles.btnOpenText}>Anulează</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      }
      return (
        <MessageCard
          key={msg.id}
          message={msg}
          currentUserId={user?.id}
          tasks={tasks}
          onSaveAsPersonal={handleSaveAsPersonal}
          onEdit={handleEdit}
          onDelete={handleDelete}
          navigation={navigation}
        />
      );
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F0F4FF" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>💬 Mesaje</Text>
        <Text style={styles.headerSub}>
          {sentMessages.length} trimise · {receivedMessages.length} primite
        </Text>
      </View>

      {/* Tab-uri */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll}>
        <View style={styles.tabsRow}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
              {tab.key === 'primite' && receivedMessages.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{receivedMessages.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Tab: Mesaj Nou ── */}
        {activeTab === 'nou' && (
          <View style={styles.composeCard}>
            {/* 1. Destinatar */}
            <Text style={styles.sectionLabel}>1. Destinatar</Text>
            <View style={styles.recipientsRow}>
              {recipients.map((acc) => (
                <TouchableOpacity
                  key={acc.id}
                  style={[styles.recipientChip, recipientId === acc.id && styles.recipientChipActive]}
                  onPress={() => setRecipientId(recipientId === acc.id ? null : acc.id)}
                >
                  <Text style={[styles.recipientText, recipientId === acc.id && styles.recipientTextActive]}>
                    {acc.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* 2. Mesaj */}
            <Text style={styles.sectionLabel}>2. Mesaj</Text>
            <TextInput
              style={styles.msgInput}
              value={messageText}
              onChangeText={setMessageText}
              placeholder="Scrie mesajul tău..."
              multiline
              numberOfLines={3}
              accessibilityLabel="Mesaj"
            />

            {/* 3. Atașează task */}
            <Text style={styles.sectionLabel}>3. Atașează task-uri (opțional)</Text>
            <TouchableOpacity
              style={styles.btnAttach}
              onPress={() => setShowTaskPicker(true)}
            >
              <Text style={styles.btnAttachText}>
                📎 {selectedTaskIds.length > 0 ? `${selectedTaskIds.length} task-uri selectate` : 'Alege task-uri'}
              </Text>
            </TouchableOpacity>
            {selectedTaskIds.length > 0 && (
              <View style={styles.selectedTasksRow}>
                {selectedTaskIds.map((id) => {
                  const t = tasks.find((tk) => tk.id === id);
                  return t ? (
                    <View key={id} style={styles.selectedTaskChip}>
                      <Text style={styles.selectedTaskText} numberOfLines={1}>{t.title}</Text>
                      <TouchableOpacity onPress={() => toggleTask(id)}>
                        <Text style={styles.selectedTaskRemove}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null;
                })}
              </View>
            )}

            {/* 4. Trimite */}
            <TouchableOpacity
              style={[styles.btnSend, busy && styles.btnSendDisabled]}
              onPress={handleSend}
              disabled={busy}
            >
              <Text style={styles.btnSendText}>{busy ? 'Se trimite...' : '📤 Trimite'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Tab: Trimise ── */}
        {activeTab === 'trimise' && (
          <>
            <Text style={styles.tabTitle}>📤 Mesaje trimise ({sentMessages.length})</Text>
            {renderMessages(sentMessages)}
          </>
        )}

        {/* ── Tab: Primite ── */}
        {activeTab === 'primite' && (
          <>
            <Text style={styles.tabTitle}>📥 Mesaje primite ({receivedMessages.length})</Text>
            {renderMessages(receivedMessages)}
          </>
        )}

        {/* ── Tab: Istoric ── */}
        {activeTab === 'istoric' && (
          <>
            <Text style={styles.tabTitle}>📜 Istoric complet ({messages.length})</Text>
            {messages.map((msg) => (
              <View key={msg.id} style={styles.historyRow}>
                <Text style={styles.historyTime}>{formatDate(msg.createdAt)}</Text>
                <View style={styles.historyContent}>
                  <Text style={styles.historyFrom}>
                    {getAccountName(msg.senderId)} → {(msg.recipientIds || []).map(getAccountName).join(', ')}
                  </Text>
                  {msg.text ? (
                    <Text style={styles.historyText} numberOfLines={2}>{msg.text}</Text>
                  ) : null}
                  {msg.taskSnapshot ? (
                    <Text style={styles.historyTask}>📋 {msg.taskSnapshot.title}</Text>
                  ) : null}
                  {msg.status === 'edited' && <Text style={styles.historyBadge}>Editat</Text>}
                  {msg.status === 'progress_updated' && <Text style={styles.historyBadge}>Progres actualizat</Text>}
                </View>
              </View>
            ))}
            {messages.length === 0 && (
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>📭</Text>
                <Text style={styles.emptyText}>Niciun mesaj în istoric.</Text>
              </View>
            )}
          </>
        )}

        {/* ── Tab: Modificări ── */}
        {activeTab === 'modificari' && (
          <>
            <Text style={styles.tabTitle}>🔄 Taskuri modificate ({modifiedMessages.length})</Text>
            {modifiedMessages.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyIcon}>✅</Text>
                <Text style={styles.emptyText}>Nu există modificări recente.</Text>
              </View>
            ) : modifiedMessages.map((msg) => (
              <View key={msg.id} style={styles.modCard}>
                <Text style={styles.modTitle}>{msg.taskSnapshot?.title || 'Task'}</Text>
                <Text style={styles.modMeta}>
                  {msg.status === 'edited' ? '✏️ Mesaj editat' : '🔄 Progres actualizat'} ·{' '}
                  {formatDate(msg.createdAt)}
                </Text>
                <Text style={styles.modWho}>
                  De: {getAccountName(msg.senderId)} → {(msg.recipientIds || []).map(getAccountName).join(', ')}
                </Text>
                {(msg.recipientIds || []).includes(user?.id) && msg.taskSnapshot && (
                  <TouchableOpacity
                    style={styles.btnSave}
                    onPress={() => handleSaveAsPersonal(msg)}
                  >
                    <Text style={styles.btnSaveText}>💾 Salvează ca task personal</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>

      {/* ── Modal Task Picker ── */}
      <Modal
        visible={showTaskPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTaskPicker(false)}
      >
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerCard}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Alege task-uri</Text>
              <TouchableOpacity onPress={() => setShowTaskPicker(false)}>
                <Text style={styles.pickerClose}>✕ Închide</Text>
              </TouchableOpacity>
            </View>

            {/* Categorii */}
            <Text style={styles.pickerSectionLabel}>Categorie</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.pickerCategoriesRow}>
                <TouchableOpacity
                  style={[styles.pickerCatChip, !selectedCategoryId && styles.pickerCatChipActive]}
                  onPress={() => setSelectedCategoryId(null)}
                >
                  <Text style={[styles.pickerCatText, !selectedCategoryId && styles.pickerCatTextActive]}>
                    Toate
                  </Text>
                </TouchableOpacity>
                {categoriesWithTasks.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.pickerCatChip,
                      selectedCategoryId === cat.id && { backgroundColor: cat.color, borderColor: cat.color },
                    ]}
                    onPress={() => setSelectedCategoryId(cat.id)}
                  >
                    <Text style={styles.pickerCatIcon}>{cat.icon}</Text>
                    <Text style={[
                      styles.pickerCatText,
                      selectedCategoryId === cat.id && styles.pickerCatTextActive,
                    ]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {/* Task-uri */}
            <Text style={styles.pickerSectionLabel}>
              Task-uri {selectedCategoryId ? `(${tasksInCategory.length})` : `(${tasks.length})`}
            </Text>
            <ScrollView style={styles.pickerTasksList}>
              {(selectedCategoryId ? tasksInCategory : tasks).map((task) => {
                const isSelected = selectedTaskIds.includes(task.id);
                const cat = categories.find((c) => c.id === task.categoryId);
                return (
                  <TouchableOpacity
                    key={task.id}
                    style={[styles.pickerTaskRow, isSelected && styles.pickerTaskRowActive]}
                    onPress={() => toggleTask(task.id)}
                  >
                    <View style={[styles.pickerTaskCheck, isSelected && { backgroundColor: '#4A6CF7' }]}>
                      {isSelected && <Text style={{ color: '#fff', fontSize: 12 }}>✓</Text>}
                    </View>
                    <View style={styles.pickerTaskInfo}>
                      <Text style={styles.pickerTaskTitle} numberOfLines={1}>{task.title}</Text>
                      {cat && (
                        <Text style={[styles.pickerTaskCat, { color: cat.color }]}>
                          {cat.icon} {cat.name}
                        </Text>
                      )}
                    </View>
                    <Text style={styles.pickerTaskStatus}>
                      {task.completed ? '✅' : '⏳'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.btnSend}
              onPress={() => setShowTaskPicker(false)}
            >
              <Text style={styles.btnSendText}>
                ✓ Confirmă ({selectedTaskIds.length} selectate)
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Stiluri ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },

  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#2C3E6B' },
  headerSub: { fontSize: 12, color: '#9BA8C0', marginTop: 2 },

  tabsScroll: { flexGrow: 0, marginBottom: 4 },
  tabsRow: { flexDirection: 'row', paddingHorizontal: 12, gap: 8, paddingVertical: 8 },
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20,
    backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#D0D8F0',
  },
  tabActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#7B8AB8' },
  tabTextActive: { color: '#fff' },
  tabBadge: {
    backgroundColor: '#E74C3C', borderRadius: 8,
    minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3,
  },
  tabBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },

  content: { flex: 1 },
  contentInner: { paddingHorizontal: 16, paddingBottom: 40 },
  tabTitle: { fontSize: 15, fontWeight: '700', color: '#2C3E6B', marginBottom: 12, marginTop: 4 },

  // Compose
  composeCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 8, elevation: 3,
  },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#5A6A9A', marginBottom: 8, marginTop: 12 },
  recipientsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recipientChip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20,
    backgroundColor: '#F8FAFF', borderWidth: 1.5, borderColor: '#D0D8F0',
  },
  recipientChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  recipientText: { fontSize: 13, fontWeight: '600', color: '#5A6A9A' },
  recipientTextActive: { color: '#fff' },
  msgInput: {
    borderWidth: 1.5, borderColor: '#D0D8F0', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: '#2C3E6B', backgroundColor: '#FAFBFF',
    minHeight: 80, textAlignVertical: 'top',
  },
  btnAttach: {
    backgroundColor: '#E8EDFF', borderRadius: 12, paddingVertical: 12,
    paddingHorizontal: 16, alignItems: 'center',
    borderWidth: 1.5, borderColor: '#4A6CF7', borderStyle: 'dashed',
  },
  btnAttachText: { color: '#4A6CF7', fontWeight: '700', fontSize: 14 },
  selectedTasksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  selectedTaskChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#E8EDFF', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6,
  },
  selectedTaskText: { fontSize: 12, color: '#4A6CF7', fontWeight: '600', maxWidth: 150 },
  selectedTaskRemove: { fontSize: 14, color: '#E74C3C', fontWeight: '700' },
  btnSend: {
    backgroundColor: '#4A6CF7', borderRadius: 12, paddingVertical: 14,
    alignItems: 'center', marginTop: 16,
  },
  btnSendDisabled: { opacity: 0.6 },
  btnSendText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // Message card
  msgCard: {
    backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
    borderLeftWidth: 3, borderLeftColor: '#D0D8F0',
  },
  msgCardOwn: { borderLeftColor: '#4A6CF7' },
  msgHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  msgHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  msgAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  msgAvatarText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  msgHeaderInfo: { flex: 1 },
  msgSender: { fontSize: 13, fontWeight: '700', color: '#2C3E6B' },
  msgTime: { fontSize: 11, color: '#9BA8C0', marginTop: 1 },
  msgExpandIcon: { fontSize: 11, color: '#9BA8C0' },
  msgText: { fontSize: 14, color: '#5A6A9A', lineHeight: 20, marginBottom: 8 },
  msgTaskBox: {
    flexDirection: 'row', backgroundColor: '#F8FAFF', borderRadius: 10,
    padding: 12, gap: 10, alignItems: 'flex-start', marginBottom: 8,
  },
  msgTaskIcon: { fontSize: 20 },
  msgTaskInfo: { flex: 1 },
  msgTaskTitle: { fontSize: 14, fontWeight: '700', color: '#2C3E6B' },
  msgTaskStatus: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  msgSubTasks: { marginTop: 8 },
  msgSubTask: { fontSize: 12, color: '#7B8AB8', lineHeight: 20 },
  msgStatusBadge: { fontSize: 11, color: '#F5A623', fontWeight: '600', marginTop: 4 },
  msgActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  msgOwnActions: { flexDirection: 'row', gap: 8 },
  msgReceivedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  btnSave: {
    backgroundColor: '#27AE60', borderRadius: 10, paddingVertical: 10,
    paddingHorizontal: 14, alignItems: 'center',
  },
  btnSaveText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  savedBadge: { fontSize: 12, color: '#27AE60', fontWeight: '600' },
  btnOpen: {
    backgroundColor: '#E8EDFF', borderRadius: 10, paddingVertical: 10,
    paddingHorizontal: 14,
  },
  btnOpenText: { color: '#4A6CF7', fontWeight: '700', fontSize: 13 },
  btnEdit: {
    backgroundColor: '#FEF5E7', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12,
  },
  btnEditText: { color: '#F5A623', fontWeight: '700', fontSize: 12 },
  btnDelete: {
    backgroundColor: '#FDECEA', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12,
  },
  btnDeleteText: { color: '#E74C3C', fontWeight: '700', fontSize: 12 },
  editInput: {
    borderWidth: 1.5, borderColor: '#4A6CF7', borderRadius: 10, padding: 12,
    minHeight: 80, textAlignVertical: 'top', fontSize: 14, color: '#2C3E6B',
    backgroundColor: '#F8FAFF',
  },

  // Istoric
  historyRow: {
    flexDirection: 'row', gap: 10, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#F0F4FF',
  },
  historyTime: { fontSize: 11, color: '#9BA8C0', width: 70 },
  historyContent: { flex: 1 },
  historyFrom: { fontSize: 12, fontWeight: '700', color: '#2C3E6B' },
  historyText: { fontSize: 12, color: '#7B8AB8', marginTop: 2 },
  historyTask: { fontSize: 12, color: '#4A6CF7', marginTop: 2 },
  historyBadge: {
    alignSelf: 'flex-start', marginTop: 4, fontSize: 10, fontWeight: '700',
    color: '#F5A623', backgroundColor: '#FEF5E7', borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
  },

  // Modificări
  modCard: {
    backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8,
    borderLeftWidth: 3, borderLeftColor: '#F5A623',
  },
  modTitle: { fontSize: 15, fontWeight: '700', color: '#2C3E6B' },
  modMeta: { fontSize: 12, color: '#F5A623', fontWeight: '600', marginTop: 2 },
  modWho: { fontSize: 12, color: '#9BA8C0', marginTop: 2, marginBottom: 8 },

  // Empty
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 15, color: '#9BA8C0' },

  // Task picker modal
  pickerOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  pickerCard: {
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, maxHeight: '85%',
  },
  pickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  pickerTitle: { fontSize: 18, fontWeight: '800', color: '#2C3E6B' },
  pickerClose: { fontSize: 14, color: '#E74C3C', fontWeight: '600' },
  pickerSectionLabel: { fontSize: 13, fontWeight: '700', color: '#7B8AB8', marginBottom: 8 },
  pickerCategoriesRow: { flexDirection: 'row', gap: 8, marginBottom: 16, paddingVertical: 4 },
  pickerCatChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#F8FAFF', borderWidth: 1.5, borderColor: '#D0D8F0',
  },
  pickerCatChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  pickerCatIcon: { fontSize: 14 },
  pickerCatText: { fontSize: 13, fontWeight: '600', color: '#5A6A9A' },
  pickerCatTextActive: { color: '#fff' },
  pickerTasksList: { maxHeight: 300, marginBottom: 12 },
  pickerTaskRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10,
    borderBottomWidth: 1, borderBottomColor: '#F0F4FF',
  },
  pickerTaskRowActive: { backgroundColor: '#E8EDFF' },
  pickerTaskCheck: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#D0D8F0',
    alignItems: 'center', justifyContent: 'center',
  },
  pickerTaskInfo: { flex: 1 },
  pickerTaskTitle: { fontSize: 14, fontWeight: '600', color: '#2C3E6B' },
  pickerTaskCat: { fontSize: 11, marginTop: 2 },
  pickerTaskStatus: { fontSize: 16 },
});
