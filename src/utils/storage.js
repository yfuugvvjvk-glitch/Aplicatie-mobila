import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const CACHE_PREFIX = 'TaskManager_v2';
const QUEUE_PREFIX = 'TaskManager_sync_v1';
const ENCRYPTION_KEY = 'TaskManager_offline_encryption_key';
const LEGACY_MIGRATION_KEY = 'TaskManager_encrypted_migration_complete';
const LEGACY_KEYS = ['@TaskManager:tasks', '@TaskManager:categories', '@TaskManager:user'];
const WEB_KEY_DATABASE = 'TaskManager_secure_keys';
const WEB_KEY_STORE = 'keys';
const WEB_DATA_DATABASE = 'TaskManager_secure_data';
const WEB_DATA_STORE = 'cache';
let encryptionKeyPromise;

const EMPTY_WORKSPACE_DATA = {
  organizations: [],
  organizationMemberships: [],
  departments: [],
  departmentMemberships: [],
  organizationMembers: [],
  departmentTasks: [],
  taskChangeRequests: [],
  organizationAuditLogs: [],
  platformSuperAdmins: [],
  workspaceAccessRequests: [],
};

export const DEFAULT_CATEGORIES = [
  { id: '1', name: 'Serviciu', color: '#4A90E2', icon: '💼' },
  { id: '2', name: 'Locuință', color: '#E67E22', icon: '🏡' },
  { id: '3', name: 'Sănătate', color: '#F5A623', icon: '💪' },
  { id: '4', name: 'Dezvoltare personală', color: '#9B59B6', icon: '📚' },
  { id: '5', name: 'Cumpărături', color: '#E74C3C', icon: '🛒' },
  { id: '6', name: 'Concedii', color: '#1ABC9C', icon: '✈️' },
  { id: '7', name: 'Aniversări', color: '#E91E8C', icon: '🎂' },
  { id: '8', name: 'Buget', color: '#27AE60', icon: '💰' },
  { id: '9', name: 'Mașini', color: '#2980B9', icon: '🚗' },
  { id: '10', name: 'Taskuri între conturi', color: '#7ED321', icon: '🤝' },
];

const cacheKey = (userId) => `${CACHE_PREFIX}_${userId}`;
const queueKey = (userId) => `${QUEUE_PREFIX}_${userId}`;

function utf8Bytes(value) {
  const encoded = encodeURIComponent(value);
  const bytes = [];
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] === '%') {
      bytes.push(parseInt(encoded.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(encoded.charCodeAt(index));
    }
  }
  return new Uint8Array(bytes);
}

function bytesToUtf8(bytes) {
  const encoded = Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('');
  return decodeURIComponent(encoded);
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) {
    throw new Error('Datele locale criptate sunt corupte.');
  }
  return new Uint8Array(hex.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
}

// Android (SQLite/AsyncStorage) limitează fiecare rând la ~2 MB (CursorWindow).
// Valorile mari sunt împărțite în bucăți salvate sub chei separate, iar cheia
// principală reține doar un marcator cu numărul de bucăți.
const NATIVE_VALUE_LIMIT = 1500000;
const CHUNK_MARKER = '__chunked__';

const nativeChunkKey = (key, index) => `${key}__part${index}`;

function parseChunkCount(stored) {
  if (typeof stored === 'string' && stored.startsWith(`${CHUNK_MARKER}:`)) {
    const count = Number(stored.slice(CHUNK_MARKER.length + 1));
    return Number.isFinite(count) && count > 0 ? count : 0;
  }
  return 0;
}

async function writeNativeValue(key, hexValue) {
  const previousCount = parseChunkCount(await AsyncStorage.getItem(key));
  if (hexValue.length <= NATIVE_VALUE_LIMIT) {
    if (previousCount > 0) {
      await AsyncStorage.multiRemove(
        Array.from({ length: previousCount }, (_, index) => nativeChunkKey(key, index))
      );
    }
    await AsyncStorage.setItem(key, hexValue);
    return;
  }

  const total = Math.ceil(hexValue.length / NATIVE_VALUE_LIMIT);
  for (let index = 0; index < total; index += 1) {
    await AsyncStorage.setItem(
      nativeChunkKey(key, index),
      hexValue.slice(index * NATIVE_VALUE_LIMIT, (index + 1) * NATIVE_VALUE_LIMIT)
    );
  }
  if (previousCount > total) {
    await AsyncStorage.multiRemove(
      Array.from(
        { length: previousCount - total },
        (_, offset) => nativeChunkKey(key, total + offset)
      )
    );
  }
  await AsyncStorage.setItem(key, `${CHUNK_MARKER}:${total}`);
}

async function readNativeValue(key) {
  let stored;
  try {
    stored = await AsyncStorage.getItem(key);
  } catch {
    // Rând salvat anterior peste limita CursorWindow (~2 MB) - nu poate fi citit,
    // deci îl eliminăm pentru a permite re-salvarea pe bucăți.
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // Ignorăm: datele oricum nu pot fi recuperate.
    }
    return null;
  }
  const total = parseChunkCount(stored);
  if (total === 0) return stored;
  const parts = [];
  for (let index = 0; index < total; index += 1) {
    parts.push((await AsyncStorage.getItem(nativeChunkKey(key, index))) || '');
  }
  return parts.join('');
}

function openWebKeyDatabase() {
  if (!globalThis.indexedDB) {
    throw new Error('Stocarea securizată nu este disponibilă în acest browser.');
  }
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(WEB_KEY_DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(WEB_KEY_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(
      request.error || new Error('Baza de chei securizate nu a putut fi deschisă.')
    );
    request.onblocked = () => reject(
      new Error('Baza de chei securizate este blocată de o altă filă.')
    );
  });
}

async function getWebEncryptionKey() {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Criptarea nu este disponibilă în acest browser.');
  }
  const database = await openWebKeyDatabase();
  try {
    const readKey = () => new Promise((resolve, reject) => {
      const transaction = database.transaction(WEB_KEY_STORE, 'readonly');
      const request = transaction.objectStore(WEB_KEY_STORE).get(ENCRYPTION_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(
        request.error || new Error('Cheia de criptare nu a putut fi citită.')
      );
      transaction.onabort = () => reject(
        transaction.error || new Error('Citirea cheii de criptare a fost întreruptă.')
      );
    });
    const existingKey = await readKey();
    if (existingKey) return existingKey;

    const key = await globalThis.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    try {
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(WEB_KEY_STORE, 'readwrite');
        const request = transaction.objectStore(WEB_KEY_STORE).add(key, ENCRYPTION_KEY);
        request.onerror = () => reject(
          request.error || new Error('Cheia de criptare nu a putut fi salvată.')
        );
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(
          transaction.error || new Error('Salvarea cheii de criptare a fost întreruptă.')
        );
      });
    } catch (writeError) {
      const concurrentKey = await readKey();
      if (concurrentKey) return concurrentKey;
      throw writeError;
    }
    return key;
  } finally {
    database.close();
  }
}

function openWebDataDatabase() {
  if (!globalThis.indexedDB) {
    throw new Error('Stocarea locală IndexedDB nu este disponibilă în acest browser.');
  }
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(WEB_DATA_DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(WEB_DATA_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(
      request.error || new Error('Baza de date locală nu a putut fi deschisă.')
    );
    request.onblocked = () => reject(
      new Error('Baza de date locală este blocată de o altă filă.')
    );
  });
}

let webDataDatabasePromise;

function getWebDataDatabase() {
  if (!webDataDatabasePromise) {
    webDataDatabasePromise = openWebDataDatabase();
  }
  return webDataDatabasePromise;
}

async function readWebData(key) {
  const database = await getWebDataDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(WEB_DATA_STORE, 'readonly');
    const request = transaction.objectStore(WEB_DATA_STORE).get(key);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(
      request.error || new Error('Datele locale nu au putut fi citite.')
    );
    transaction.onabort = () => reject(
      transaction.error || new Error('Citirea datelor locale a fost întreruptă.')
    );
  });
}

async function writeWebData(key, value) {
  const database = await getWebDataDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(WEB_DATA_STORE, 'readwrite');
    const request = transaction.objectStore(WEB_DATA_STORE).put(value, key);
    request.onerror = () => reject(
      request.error || new Error('Datele locale nu au putut fi salvate.')
    );
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(
      transaction.error || new Error('Salvarea datelor locale a fost întreruptă.')
    );
  });
}

export async function getCacheRevision(userId) {
  if (Platform.OS !== 'web') return null;
  try {
    return await readWebData(`${cacheKey(userId)}:rev`);
  } catch {
    return null;
  }
}

function parseLegacyArray(json, label) {
  if (!json) return [];
  const data = JSON.parse(json);
  if (!Array.isArray(data)) throw new Error(`Datele locale vechi (${label}) au un format invalid.`);
  return data;
}

async function migrateLegacyData(userId, currentData) {
  if (await AsyncStorage.getItem(LEGACY_MIGRATION_KEY)) return currentData;

  const legacyValues = await AsyncStorage.multiGet(LEGACY_KEYS);
  const legacyTasks = parseLegacyArray(legacyValues[0][1], 'task-uri');
  const legacyCategories = parseLegacyArray(legacyValues[1][1], 'categorii');
  const tasksById = new Map(legacyTasks.map((task) => [task.id, task]));
  const categoriesById = new Map(legacyCategories.map((category) => [category.id, category]));
  for (const task of currentData.tasks) tasksById.set(task.id, task);
  for (const category of currentData.categories) categoriesById.set(category.id, category);
  const migrated = {
    ...currentData,
    tasks: [...tasksById.values()],
    categories: [...categoriesById.values()],
    activityEntries: currentData.activityEntries || [],
  };

  const changes = await getPendingChanges(userId);
  const pendingIds = new Set(changes.map((change) => change.id));
  for (const task of legacyTasks) {
    const id = `legacy-task:${task.id}`;
    if (!pendingIds.has(id)) {
      changes.push({ id, entity: 'task', operation: 'upsert', record: task });
      pendingIds.add(id);
    }
  }
  for (const category of legacyCategories) {
    const id = `legacy-category:${category.id}`;
    if (!pendingIds.has(id)) {
      changes.push({ id, entity: 'category', operation: 'upsert', record: category });
      pendingIds.add(id);
    }
  }

  if (legacyValues.some(([, value]) => value !== null)) {
    await writeEncrypted(queueKey(userId), changes);
    await saveCachedData(userId, migrated);
  }
  await AsyncStorage.multiRemove(LEGACY_KEYS);
  await AsyncStorage.setItem(LEGACY_MIGRATION_KEY, 'true');
  return migrated;
}

async function getEncryptionKey() {
  if (!encryptionKeyPromise) {
    encryptionKeyPromise = (async () => {
      if (Platform.OS === 'web') return getWebEncryptionKey();

      let keyHex = await SecureStore.getItemAsync(ENCRYPTION_KEY);
      if (!keyHex) {
        const key = await AESEncryptionKey.generate(256);
        keyHex = await key.encoded('hex');
        await SecureStore.setItemAsync(ENCRYPTION_KEY, keyHex);
      }
      return await AESEncryptionKey.import(keyHex, 'hex');
    })();
  }
  try {
    return await encryptionKeyPromise;
  } catch (error) {
    encryptionKeyPromise = undefined;
    throw error;
  }
}

async function readEncrypted(key) {
  if (Platform.OS === 'web') {
    const storedInIdb = await readWebData(key);
    if (storedInIdb !== null) {
      try {
        const combined = storedInIdb instanceof Uint8Array
          ? storedInIdb
          : storedInIdb instanceof ArrayBuffer
            ? new Uint8Array(storedInIdb)
            : hexToBytes(String(storedInIdb));
        const iv = combined.slice(0, 12);
        const ciphertext = combined.slice(12);
        const plaintext = await globalThis.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          await getEncryptionKey(),
          ciphertext
        );
        return JSON.parse(bytesToUtf8(new Uint8Array(plaintext)));
      } catch (error) {
        throw new Error(`Datele locale nu au putut fi decriptate: ${error.message}`);
      }
    }

    // Migrare din localStorage (versiunile anterioare) în IndexedDB.
    const legacyStored = await AsyncStorage.getItem(key);
    if (legacyStored === null) return null;
    let parsed;
    try {
      parsed = JSON.parse(legacyStored);
    } catch {
      parsed = undefined;
    }
    if (parsed === undefined) {
      try {
        const combined = hexToBytes(legacyStored);
        const iv = combined.slice(0, 12);
        const ciphertext = combined.slice(12);
        const plaintext = await globalThis.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          await getEncryptionKey(),
          ciphertext
        );
        parsed = JSON.parse(bytesToUtf8(new Uint8Array(plaintext)));
      } catch (error) {
        throw new Error(`Datele locale nu au putut fi decriptate: ${error.message}`);
      }
    }
    await writeEncrypted(key, parsed);
    await AsyncStorage.removeItem(key);
    return parsed;
  }

  const stored = await readNativeValue(key);
  if (stored === null) return null;
  try {
    const encryptionKey = await getEncryptionKey();
    const sealedData = AESSealedData.fromCombined(hexToBytes(stored));
    const plaintext = await aesDecryptAsync(sealedData, encryptionKey, { output: 'bytes' });
    return JSON.parse(bytesToUtf8(plaintext));
  } catch (error) {
    throw new Error(`Datele locale nu au putut fi decriptate: ${error.message}`);
  }
}

async function writeEncrypted(key, value) {
  if (Platform.OS === 'web') {
    try {
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await globalThis.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        await getEncryptionKey(),
        utf8Bytes(JSON.stringify(value))
      );
      const combined = new Uint8Array(iv.length + ciphertext.byteLength);
      combined.set(iv);
      combined.set(new Uint8Array(ciphertext), iv.length);
      await writeWebData(key, combined);
      // Marker mic pentru sincronizarea între file (IndexedDB nu emite evenimente „storage”).
      await writeWebData(`${key}:rev`, Date.now());
    } catch (error) {
      throw new Error(`Datele locale nu au putut fi criptate: ${error.message}`);
    }
    return;
  }
  const encryptionKey = await getEncryptionKey();
  const sealedData = await aesEncryptAsync(utf8Bytes(JSON.stringify(value)), encryptionKey);
  await writeNativeValue(key, bytesToHex(await sealedData.combined()));
}

export async function getCachedData(userId) {
  const data = await readEncrypted(cacheKey(userId));
  if (data !== null && (
    !data ||
    !Array.isArray(data.tasks) ||
    !Array.isArray(data.categories)
  )) {
    throw new Error('Cache-ul local are un format invalid.');
  }
  const currentData = data ? {
    ...EMPTY_WORKSPACE_DATA,
    ...data,
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
    activityEntries: Array.isArray(data.activityEntries) ? data.activityEntries : [],
  } : {
    ...EMPTY_WORKSPACE_DATA,
    tasks: [],
    categories: [],
    activityEntries: [],
  };
  if (!Array.isArray(currentData.activityEntries)) currentData.activityEntries = [];
  Object.entries(EMPTY_WORKSPACE_DATA).forEach(([key, defaultValue]) => {
    if (!Array.isArray(currentData[key])) currentData[key] = defaultValue;
  });
  return migrateLegacyData(userId, currentData);
}

export async function saveCachedData(userId, data) {
  await writeEncrypted(cacheKey(userId), {
    ...EMPTY_WORKSPACE_DATA,
    ...data,
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
    activityEntries: Array.isArray(data.activityEntries) ? data.activityEntries : [],
    ...Object.fromEntries(
      Object.keys(EMPTY_WORKSPACE_DATA).map((key) => [
        key,
        Array.isArray(data[key]) ? data[key] : [],
      ])
    ),
  });
}

export async function getPendingChanges(userId) {
  const changes = await readEncrypted(queueKey(userId));
  if (changes === null) return [];
  if (!Array.isArray(changes)) {
    throw new Error('Coada de sincronizare locală este invalidă.');
  }
  return changes;
}

export async function queueChange(userId, entity, operation, record) {
  const changes = await getPendingChanges(userId);
  changes.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    entity,
    operation,
    record,
  });
  await writeEncrypted(queueKey(userId), changes);
}

export async function removePendingChange(userId, changeId) {
  const changes = await getPendingChanges(userId);
  await writeEncrypted(queueKey(userId), changes.filter((change) => change.id !== changeId));
}
