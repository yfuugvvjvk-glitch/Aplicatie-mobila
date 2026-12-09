/**
 * Punct de intrare principal al aplicației TaskManager
 * 
 * Arhitectură:
 * - React Native + Expo (cross-platform iOS/Android)
 * - Context API + useReducer pentru state management global
 * - AsyncStorage pentru persistență locală (offline-first)
 * - React Navigation (Stack + Tab) pentru navigare
 * - Componente reutilizabile, accesibilitate WCAG
 */
import 'react-native-gesture-handler';
import React from 'react';
import { LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TaskProvider } from './src/context/TaskContext';
import AppNavigator from './src/navigation/AppNavigator';

// Ascunde warning-urile de development care nu afectează funcționalitatea
LogBox.ignoreLogs([
  'The action',
  'Changing numColumns',
  'Non-serializable values',
  'VirtualizedLists should never be nested',
]);

export default function App() {
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <TaskProvider>
          <StatusBar style="auto" />
          <AppNavigator />
        </TaskProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
