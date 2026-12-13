/**
 * Sistem de navigare al aplicației
 * - Tab Navigator pentru ecranele principale
 * - Stack Navigator pentru flux de detalii
 */
import React, { useEffect, useState } from 'react';
import { Alert, Platform, View, Text, ActivityIndicator, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTask } from '../context/TaskContext';

import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import ProfileScreen from '../screens/ProfileScreen';
import AddTaskScreen from '../screens/AddTaskScreen';
import TaskDetailScreen from '../screens/TaskDetailScreen';
import SchemaEditorScreen from '../screens/SchemaEditorScreen';
import ProgressScreen from '../screens/ProgressScreen';
import BudgetScreen from '../screens/BudgetScreen';
import NavigationAssistant from '../components/NavigationAssistant';
import CalendarWidget from '../components/CalendarWidget';

const MessagingScreen = require('../screens/MessagingScreen').default;

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// ─── Stack pentru tab-ul Home ─────────────────────────────────────────────────
function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={HomeScreen} />
      <Stack.Screen
        name="TaskDetail"
        component={TaskDetailScreen}
        options={{
          headerShown: true,
          title: 'Detalii task',
          headerStyle: { backgroundColor: '#F0F4FF' },
          headerTintColor: '#2C3E6B',
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
        }}
      />
      <Stack.Screen
        name="AddTask"
        component={AddTaskScreen}
        options={({ route }) => ({
          headerShown: true,
          title: route.params?.taskId ? 'Editare task' : 'Task nou',
          headerStyle: { backgroundColor: '#F0F4FF' },
          headerTintColor: '#2C3E6B',
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
        })}
      />
      <Stack.Screen
        name="SchemaEditor"
        component={SchemaEditorScreen}
        options={{
          headerShown: false,
        }}
      />
    </Stack.Navigator>
  );
}

// ─── Tab Navigator principal ──────────────────────────────────────────────────
function MainTabs() {
  const { getStats, supportSession, endUserSupport } = useTask();
  const navigation = useNavigation();
  const stats = getStats();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWideScreen = width >= 768;
  const [currentClock, setCurrentClock] = useState(() => new Date());
  const [locationText, setLocationText] = useState('Locație locală');
  const [calendarVisible, setCalendarVisible] = useState(false);

  useEffect(() => {
    const clock = setInterval(() => setCurrentClock(new Date()), 1000);
    if (Platform.OS === 'web' && globalThis.navigator?.geolocation) {
      globalThis.navigator.geolocation.getCurrentPosition(
        (position) => setLocationText(
          `Lat ${position.coords.latitude.toFixed(3)} · Lon ${position.coords.longitude.toFixed(3)}`
        ),
        () => setLocationText('Locație locală'),
        { maximumAge: 300000, timeout: 5000 },
      );
    }
    return () => clearInterval(clock);
  }, []);

  return (
    <View style={styles.mainContainer}>
      {supportSession && (
        <View style={styles.supportBanner}>
          <View style={styles.supportBannerCopy}>
            <Text style={styles.supportBannerTitle}>Sesiune de suport activă</Text>
            <Text style={styles.supportBannerText}>
              Context: {supportSession.targetName} · expiră {new Date(supportSession.expiresAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.supportEndButton}
            onPress={() => endUserSupport().catch((error) => {
              const message = error.message || 'Sesiunea nu a putut fi încheiată.';
              if (Platform.OS === 'web') window.alert(message);
              else Alert.alert('Eroare', message);
            })}
            accessibilityRole="button"
            accessibilityLabel="Încheie sesiunea de suport"
          >
            <Text style={styles.supportEndText}>Încheie</Text>
          </TouchableOpacity>
        </View>
      )}
      {isWideScreen ? (
        <>
          <TouchableOpacity
            style={styles.bottomLocationCard}
            onPress={() => setCalendarVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Deschide calendarul"
          >
            <Text style={styles.calendarIcon}>📅</Text>
            <Text style={styles.bottomLocationTime}>
              {currentClock.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
            </Text>
            <Text style={styles.bottomLocationDate}>
              {currentClock.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
            <Text style={styles.bottomLocationText} numberOfLines={1}>{locationText}</Text>
          </TouchableOpacity>
          <CalendarWidget
            visible={calendarVisible}
            onClose={() => setCalendarVisible(false)}
            navigation={navigation}
          />
        </>
      ) : null}
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarPosition: isWideScreen ? 'left' : 'bottom',
          tabBarVariant: isWideScreen ? 'material' : 'uikit',
          tabBarLabelPosition: isWideScreen ? 'below-icon' : undefined,
          tabBarStyle: isWideScreen ? {
            backgroundColor: '#fff',
            width: 104,
            borderRightWidth: 0,
            elevation: 12,
            shadowColor: '#2C3E6B',
            shadowOffset: { width: 2, height: 0 },
            shadowOpacity: 0.1,
            shadowRadius: 12,
            paddingVertical: 16,
          } : {
            backgroundColor: '#fff',
            borderTopWidth: 0,
            elevation: 20,
            shadowColor: '#2C3E6B',
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.1,
            shadowRadius: 12,
            height: 64 + insets.bottom,
            paddingBottom: Math.max(insets.bottom, 8),
            paddingTop: 8,
          },
          tabBarActiveTintColor: '#4A6CF7',
          tabBarInactiveTintColor: '#9BA8C0',
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeStack}
          options={{
            title: 'Task-uri',
            tabBarIcon: () => (
              <View style={styles.tabIcon}>
                <Text style={{ fontSize: 22 }}>📋</Text>
                {stats.active > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{stats.active > 9 ? '9+' : stats.active}</Text>
                  </View>
                )}
              </View>
            ),
          }}
        />
        <Tab.Screen
          name="Categories"
          component={CategoriesScreen}
          options={{
            title: 'Categorii',
            tabBarIcon: () => <Text style={{ fontSize: 22 }}>📁</Text>,
          }}
        />
        <Tab.Screen
          name="Progress"
          component={ProgressScreen}
          options={{
            title: 'Progres',
            tabBarIcon: () => <Text style={{ fontSize: 22 }}>📈</Text>,
          }}
        />
        <Tab.Screen
          name="Budget"
          component={BudgetScreen}
          options={{
            title: 'Buget',
            tabBarIcon: () => <Text style={{ fontSize: 22 }}>💰</Text>,
          }}
        />
        <Tab.Screen
          name="Messaging"
          component={MessagingScreen}
          options={{
            title: 'Mesaje',
            tabBarIcon: () => <Text style={{ fontSize: 22 }}>💬</Text>,
          }}
        />
        <Tab.Screen
          name="ProfileTab"
          component={ProfileScreen}
          options={{
            title: 'Profil',
            tabBarIcon: () => <Text style={{ fontSize: 22 }}>👤</Text>,
          }}
        />
      </Tab.Navigator>
      <NavigationAssistant navigation={navigation} />
    </View>
  );
}

// ─── Navigator root ───────────────────────────────────────────────────────────
export default function AppNavigator() {
  const { user, loading } = useTask();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingLogo}>✅</Text>
        <Text style={styles.loadingTitle}>TaskManager</Text>
        <ActivityIndicator size="large" color="#4A6CF7" style={{ marginTop: 24 }} />
        <Text style={styles.loadingText}>Se încarcă...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user ? (
        <MainTabs />
      ) : (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  mainContainer: { flex: 1 },
  bottomLocationCard: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    width: 88,
    zIndex: 20,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#E8EDFF',
    shadowColor: '#2C3E6B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 4,
  },
  calendarIcon: { fontSize: 16, marginBottom: 2 },
  bottomLocationTime: { color: '#2C3E6B', fontSize: 10, fontWeight: '800' },
  bottomLocationDate: { color: '#7B8AB8', fontSize: 8, marginTop: 1, textAlign: 'center' },
  bottomLocationText: { color: '#9BA8C0', fontSize: 7, marginTop: 2, maxWidth: 82, textAlign: 'center' },
  supportBanner: {
    backgroundColor: '#FFF4D6',
    borderBottomWidth: 1,
    borderBottomColor: '#F0D88B',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  supportBannerCopy: { flex: 1 },
  supportBannerTitle: { color: '#6B4E00', fontSize: 13, fontWeight: '800' },
  supportBannerText: { color: '#80631A', fontSize: 12, marginTop: 2 },
  supportEndButton: {
    backgroundColor: '#8B3F18',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  supportEndText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogo: { fontSize: 64, marginBottom: 8 },
  loadingTitle: { fontSize: 28, fontWeight: '800', color: '#2C3E6B' },
  loadingText: { color: '#7B8AB8', marginTop: 12, fontSize: 14 },
  tabIcon: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#E74C3C',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
