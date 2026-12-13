import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const DEMO_SESSION_KEY = "TaskManager_demo_session";
export const DEMO_USER_ID = "demo-device";

// SecureStore acceptă doar [a-zA-Z0-9._-]
function sanitizeKey(key) {
  return key.replace(/[^a-zA-Z0-9._-]/g, "_");
}

// Fetch custom — adaugă headerul apikey pentru cheile sb_publishable_
const customFetch = (url, options = {}) => {
  const headers = new Headers(options.headers || {});
  if (supabaseAnonKey) {
    headers.set("apikey", supabaseAnonKey);
    if (!headers.get("Authorization")) {
      headers.set("Authorization", `Bearer ${supabaseAnonKey}`);
    }
  }
  return fetch(url, { ...options, headers });
};

// Web: localStorage fallback (SecureStore nu există în browser)
const webStorage = {
  getItem: (key) => {
    try { return Promise.resolve(localStorage.getItem(sanitizeKey(key))); }
    catch { return Promise.resolve(null); }
  },
  setItem: (key, value) => {
    try { localStorage.setItem(sanitizeKey(key), value); } catch {}
    return Promise.resolve();
  },
  removeItem: (key) => {
    try { localStorage.removeItem(sanitizeKey(key)); } catch {}
    return Promise.resolve();
  },
};

// Native: SecureStore cu chunking pentru tokeni mari
const nativeStorage = {
  async getItem(key) {
    const safeKey = sanitizeKey(key);
    const count = await SecureStore.getItemAsync(`${safeKey}_chunk_count`);
    if (count === null) return SecureStore.getItemAsync(safeKey);
    const chunkCount = Number(count);
    if (!Number.isInteger(chunkCount) || chunkCount < 0 || chunkCount > 100) {
      throw new Error("Sesiunea securizată are un format invalid. Autentifică-te din nou.");
    }
    const chunks = await Promise.all(
      Array.from({ length: chunkCount }, (_, i) =>
        SecureStore.getItemAsync(`${safeKey}_chunk_${i}`)
      )
    );
    if (chunks.some((c) => c === null)) {
      throw new Error("Sesiunea securizată este incompletă. Autentifică-te din nou.");
    }
    return chunks.join("");
  },
  async setItem(key, value) {
    const safeKey = sanitizeKey(key);
    const codePoints = Array.from(value);
    const chunks = [];
    for (let i = 0; i < codePoints.length; i += 350) {
      chunks.push(codePoints.slice(i, i + 350).join(""));
    }
    const previousCount = Number(
      (await SecureStore.getItemAsync(`${safeKey}_chunk_count`)) || 0
    );
    await Promise.all(
      chunks.map((chunk, i) =>
        SecureStore.setItemAsync(`${safeKey}_chunk_${i}`, chunk)
      )
    );
    await SecureStore.setItemAsync(`${safeKey}_chunk_count`, String(chunks.length));
    await Promise.all(
      Array.from({ length: Math.max(0, previousCount - chunks.length) }, (_, i) =>
        SecureStore.deleteItemAsync(`${safeKey}_chunk_${chunks.length + i}`)
      )
    );
    await SecureStore.deleteItemAsync(safeKey);
  },
  async removeItem(key) {
    const safeKey = sanitizeKey(key);
    const count = Number(
      (await SecureStore.getItemAsync(`${safeKey}_chunk_count`)) || 0
    );
    await Promise.all([
      SecureStore.deleteItemAsync(safeKey),
      SecureStore.deleteItemAsync(`${safeKey}_chunk_count`),
      ...Array.from({ length: count }, (_, i) =>
        SecureStore.deleteItemAsync(`${safeKey}_chunk_${i}`)
      ),
    ]);
  },
};

const secureStorage = Platform.OS === "web" ? webStorage : nativeStorage;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const hasDemoSession = async () => {
  if (Platform.OS === "web") {
    try { return localStorage.getItem(sanitizeKey(DEMO_SESSION_KEY)); }
    catch { return null; }
  }
  return SecureStore.getItemAsync(DEMO_SESSION_KEY);
};

async function getStoredDemoSession() {
  if (Platform.OS === "web") {
    try { return localStorage.getItem(sanitizeKey(DEMO_SESSION_KEY)); }
    catch { return null; }
  }
  return SecureStore.getItemAsync(DEMO_SESSION_KEY);
}

export const getDemoSessionName = async () => {
  const sessionValue = await getStoredDemoSession();
  if (sessionValue?.startsWith("id:")) {
    return sessionValue.split("|name:").slice(1).join("|") || "Utilizator demo";
  }
  return sessionValue?.startsWith("name:")
    ? sessionValue.slice("name:".length)
    : "Utilizator demo";
};

export const getDemoSessionUserId = async () => {
  const sessionValue = await getStoredDemoSession();
  const match = /^id:([^|]+)\|name:/.exec(sessionValue || "");
  return match?.[1] || DEMO_USER_ID;
};

export const isDemoUserId = (userId) =>
  userId === DEMO_USER_ID || String(userId || "").startsWith("demo-account-");

export const startDemoSession = (name = "Utilizator demo", userId = DEMO_USER_ID) => {
  const val = `id:${userId}|name:${name.trim()}`;
  if (Platform.OS === "web") {
    try { localStorage.setItem(sanitizeKey(DEMO_SESSION_KEY), val); } catch {}
    return Promise.resolve();
  }
  return SecureStore.setItemAsync(DEMO_SESSION_KEY, val);
};

export const endDemoSession = () => {
  if (Platform.OS === "web") {
    try { localStorage.removeItem(sanitizeKey(DEMO_SESSION_KEY)); } catch {}
    return Promise.resolve();
  }
  return SecureStore.deleteItemAsync(DEMO_SESSION_KEY);
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: secureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
      global: {
        fetch: customFetch,
      },
    })
  : null;

export const requireSupabase = () => {
  if (!supabase) {
    throw new Error(
      "Supabase nu este configurat. Completează EXPO_PUBLIC_SUPABASE_URL și EXPO_PUBLIC_SUPABASE_ANON_KEY în fișierul .env."
    );
  }
  return supabase;
};
