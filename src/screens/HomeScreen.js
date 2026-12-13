/**
 * Ecranul principal — dashboard cu statistici, filtre, sortare și drag-and-drop
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  RefreshControl,
  StatusBar,
  Platform,
  Modal,
} from 'react-native';
import { useTask } from '../context/TaskContext';
import TaskCard from '../components/TaskCard';
import StatCard from '../components/StatCard';

const FILTERS = [
  { key: 'all', label: 'Toate' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Finalizate' },
];

const TASK_PAGE_SIZE = 40;

const SORT_OPTIONS = [
  { key: 'default', label: '📋 Implicit (active primele)' },
  { key: 'dueDate_asc', label: '📅 Dată scadentă ↑' },
  { key: 'dueDate_desc', label: '📅 Dată scadentă ↓' },
  { key: 'priority_high', label: '🔴 Prioritate (ridicată)' },
  { key: 'priority_low', label: '🟢 Prioritate (scăzută)' },
  { key: 'title_az', label: '🔤 Titlu A→Z' },
  { key: 'title_za', label: '🔤 Titlu Z→A' },
  { key: 'created_new', label: '🕐 Cele mai noi' },
  { key: 'created_old', label: '🕐 Cele mai vechi' },
];

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

function sortTasks(tasks, sortKey) {
  const arr = [...tasks];
  switch (sortKey) {
    case 'dueDate_asc':
      return arr.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate) - new Date(b.dueDate);
      });
    case 'dueDate_desc':
      return arr.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(b.dueDate) - new Date(a.dueDate);
      });
    case 'priority_high':
      return arr.sort((a, b) => (PRIORITY_ORDER[a.priority] || 1) - (PRIORITY_ORDER[b.priority] || 1));
    case 'priority_low':
      return arr.sort((a, b) => (PRIORITY_ORDER[b.priority] || 1) - (PRIORITY_ORDER[a.priority] || 1));
    case 'title_az':
      return arr.sort((a, b) => a.title.localeCompare(b.title));
    case 'title_za':
      return arr.sort((a, b) => b.title.localeCompare(a.title));
    case 'created_new':
      return arr.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    case 'created_old':
      return arr.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    default:
      return arr.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.dueDate && b.dueDate) return new Date(a.dueDate) - new Date(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }
}

export default function HomeScreen({ navigation }) {
  const { user, getFilteredTasks, getStats, filter, setFilter, categories, refreshData } = useTask();
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sortKey, setSortKey] = useState('default');
  const [showSortModal, setShowSortModal] = useState(false);
  // Drag-and-drop state (web)
  const [dragId, setDragId] = useState(null);
  const [manualOrder, setManualOrder] = useState(null); // null = folosim sortare automată

  const stats = getStats();
  const allTasks = getFilteredTasks();

  // Filtrare după căutare
  const filtered = allTasks.filter((t) =>
    t.title.toLowerCase().includes(search.toLowerCase()) ||
    (t.description || '').toLowerCase().includes(search.toLowerCase())
  );

  // Sortare
  const sortedTasks = manualOrder
    ? manualOrder.filter((id) => filtered.find((t) => t.id === id))
        .map((id) => filtered.find((t) => t.id === id))
        .concat(filtered.filter((t) => !manualOrder.includes(t.id)))
    : sortTasks(filtered, sortKey);

  // Pe web lista nu este virtualizată: afișăm progresiv câte 40 de carduri.
  const listKey = `${search}|${filter}|${sortKey}`;
  const [pageState, setPageState] = useState({ key: listKey, count: TASK_PAGE_SIZE });
  const visibleCount = pageState.key === listKey ? pageState.count : TASK_PAGE_SIZE;
  const visibleTasks = sortedTasks.slice(0, visibleCount);
  const hasMoreTasks = sortedTasks.length > visibleTasks.length;
  const showMoreTasks = () => setPageState({ key: listKey, count: visibleCount + TASK_PAGE_SIZE });

  const onRefresh = async () => {
    setRefreshing(true);
    try { await refreshData(user?.id); } finally { setRefreshing(false); }
  };

  const getCategoryName = (categoryId) => categories.find((c) => c.id === categoryId) || null;

  // ─── Drag-and-drop web ────────────────────────────────────────────────────────
  const handleDragStart = (taskId) => setDragId(taskId);
  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) return;
    const currentOrder = manualOrder || sortedTasks.map((t) => t.id);
    const fromIdx = currentOrder.indexOf(dragId);
    const toIdx = currentOrder.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const newOrder = [...currentOrder];
    newOrder.splice(fromIdx, 1);
    newOrder.splice(toIdx, 0, dragId);
    setManualOrder(newOrder);
  };
  const handleDragEnd = () => setDragId(null);

  const renderListHeader = () => (
    <>
      {/* Salut utilizator */}
      <View style={styles.greeting}>
        <View>
          <Text style={styles.greetHi}>Bună, {user?.name || 'utilizator'} 👋</Text>
          <Text style={styles.greetSub}>
            {stats.active > 0
              ? `Ai ${stats.active} task${stats.active !== 1 ? '-uri' : ''} de rezolvat`
              : 'Toate task-urile sunt rezolvate! 🎉'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => navigation.navigate('ProfileTab')}
          accessibilityLabel="Profilul meu"
          accessibilityRole="button"
        >
          <Text style={styles.profileInitial}>{(user?.name || 'U')[0].toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      {/* Statistici */}
      <View style={styles.statsRow}>
        <StatCard label="Total" value={stats.total} color="#4A6CF7" icon="📋" />
        <StatCard label="Active" value={stats.active} color="#F5A623" icon="⏳" />
        <StatCard label="Finalizate" value={stats.completed} color="#27AE60" icon="✅" />
        <StatCard label="Depășite" value={stats.overdue} color="#E74C3C" icon="⚠️" />
      </View>

      {/* Bară de căutare */}
      <View style={styles.searchWrapper}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Caută task-uri..."
          value={search}
          onChangeText={setSearch}
          accessibilityLabel="Caută task-uri"
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="Șterge căutarea">
            <Text style={styles.clearBtn}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filtre + Sortare */}
      <View style={styles.controlsRow}>
        <View style={styles.filterRow}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterActive]}
              onPress={() => { setFilter(f.key); setManualOrder(null); }}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === f.key }}
            >
              <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity
          style={styles.sortBtn}
          onPress={() => setShowSortModal(true)}
          accessibilityRole="button"
          accessibilityLabel="Sortare task-uri"
        >
          <Text style={styles.sortBtnText}>⇅</Text>
        </TouchableOpacity>
      </View>

      {/* Indicator drag-and-drop pe web */}
      {Platform.OS === 'web' && sortedTasks.length > 1 && (
        <Text style={styles.dragHint}>
          {manualOrder ? '✋ Ordine personalizată — trage pentru a reordona' : '💡 Trage task-urile pentru a le reordona'}
        </Text>
      )}

      {/* Reset ordine manuală */}
      {manualOrder && (
        <TouchableOpacity
          style={styles.resetOrderBtn}
          onPress={() => setManualOrder(null)}
        >
          <Text style={styles.resetOrderText}>↺ Resetează ordinea</Text>
        </TouchableOpacity>
      )}

      {sortedTasks.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>
            {search ? '🔍' : filter === 'completed' ? '🎉' : '📝'}
          </Text>
          <Text style={styles.emptyTitle}>
            {search ? 'Niciun rezultat' : filter === 'completed' ? 'Nicio sarcină finalizată' : 'Nicio sarcină activă'}
          </Text>
          <Text style={styles.emptyText}>
            {search
              ? 'Încearcă un alt termen'
              : 'Apasă + pentru a adăuga o sarcină nouă'}
          </Text>
        </View>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F0F4FF" />

      {Platform.OS === 'web' ? (
        // Web: div cu drag-and-drop nativ
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {renderListHeader()}
          {visibleTasks.map((item) => (
            <div
              key={item.id}
              draggable
              onDragStart={() => handleDragStart(item.id)}
              onDragOver={(e) => handleDragOver(e, item.id)}
              onDragEnd={handleDragEnd}
              style={{ opacity: dragId === item.id ? 0.4 : 1, cursor: 'grab' }}
            >
              <TaskCard
                task={item}
                category={getCategoryName(item.categoryId)}
                onPress={() => navigation.navigate('TaskDetail', { taskId: item.id })}
              />
            </div>
          ))}
          {hasMoreTasks ? (
            <TouchableOpacity
              style={{ marginTop: 8, paddingVertical: 14, alignItems: 'center' }}
              onPress={showMoreTasks}
              accessibilityRole="button"
            >
              <Text style={{ color: '#4A6CF7', fontWeight: '700', fontSize: 15 }}>
                Afișează mai multe ({sortedTasks.length - visibleTasks.length} rămase)
              </Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      ) : (
        // Mobile: FlatList normală
        <FlatList
          data={sortedTasks}
          keyExtractor={(item) => item.id}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          renderItem={({ item }) => (
            <TaskCard
              task={item}
              category={getCategoryName(item.categoryId)}
              onPress={() => navigation.navigate('TaskDetail', { taskId: item.id })}
            />
          )}
          ListHeaderComponent={renderListHeader()}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4A6CF7" />}
          showsVerticalScrollIndicator={false}
        />
      )}

      <TouchableOpacity
          style={styles.fab}
          onPress={() => navigation.navigate('AddTask')}
          accessibilityRole="button"
          accessibilityLabel="Adaugă task nou"
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>

      {/* Modal sortare */}
      <Modal
        visible={showSortModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSortModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowSortModal(false)}
        >
          <View style={styles.sortModal}>
            <Text style={styles.sortModalTitle}>Sortează task-urile</Text>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[styles.sortOption, sortKey === opt.key && styles.sortOptionActive]}
                onPress={() => { setSortKey(opt.key); setManualOrder(null); setShowSortModal(false); }}
              >
                <Text style={[styles.sortOptionText, sortKey === opt.key && styles.sortOptionTextActive]}>
                  {opt.label}
                </Text>
                {sortKey === opt.key && <Text style={styles.sortCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  list: { paddingHorizontal: 16, paddingBottom: 100 },
  greeting: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: 56, paddingBottom: 16,
  },
  greetHi: { fontSize: 22, fontWeight: '800', color: '#2C3E6B' },
  greetSub: { fontSize: 13, color: '#7B8AB8', marginTop: 2 },
  profileBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#4A6CF7',
    alignItems: 'center', justifyContent: 'center',
  },
  profileInitial: { color: '#fff', fontWeight: '700', fontSize: 18 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  searchWrapper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10,
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, color: '#2C3E6B' },
  clearBtn: { fontSize: 16, color: '#7B8AB8', paddingLeft: 8 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  filterRow: { flexDirection: 'row', flex: 1, gap: 6 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#E8EDFF' },
  filterActive: { backgroundColor: '#4A6CF7' },
  filterText: { fontSize: 13, color: '#4A6CF7', fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  sortBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: '#D0D8F0',
    shadowColor: '#2C3E6B', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  sortBtnText: { fontSize: 18, color: '#4A6CF7' },
  dragHint: { fontSize: 11, color: '#9BA8C0', textAlign: 'center', marginBottom: 8 },
  resetOrderBtn: {
    alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6,
    backgroundColor: '#FEF5E7', borderRadius: 20, marginBottom: 8,
    borderWidth: 1, borderColor: '#F5A623',
  },
  resetOrderText: { fontSize: 12, color: '#F5A623', fontWeight: '600' },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#2C3E6B', marginBottom: 6 },
  emptyText: { fontSize: 13, color: '#7B8AB8', textAlign: 'center' },
  fab: {
    position: 'absolute', bottom: 28, right: 24, width: 58, height: 58,
    borderRadius: 29, backgroundColor: '#4A6CF7', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#4A6CF7', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, fontWeight: '300', lineHeight: 34 },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end',
  },
  sortModal: {
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, paddingBottom: 36,
  },
  sortModalTitle: { fontSize: 18, fontWeight: '800', color: '#2C3E6B', marginBottom: 16 },
  sortOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 13, paddingHorizontal: 16, borderRadius: 12, marginBottom: 6,
    backgroundColor: '#F8FAFF',
  },
  sortOptionActive: { backgroundColor: '#E8EDFF', borderWidth: 1.5, borderColor: '#4A6CF7' },
  sortOptionText: { fontSize: 15, color: '#5A6A9A', fontWeight: '500' },
  sortOptionTextActive: { color: '#4A6CF7', fontWeight: '700' },
  sortCheck: { fontSize: 16, color: '#4A6CF7', fontWeight: '700' },
});
