/**
 * Ecran de autentificare — validare input, login/register simplu
 * cu stocare locală (fără backend extern, dar arhitectura permite integrare)
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTask } from '../context/TaskContext';
import { isSupabaseConfigured } from '../services/supabase';
import { DEMO_TEST_ACCOUNTS, DEMO_TEST_PASSWORD } from '../utils/demoAccounts';

const DEMO_ROLE_LABELS = {
  admin: 'Administrator demo',
  demo: 'Utilizator demo',
  manager: 'Manager de echipă',
  employee: 'Membru de echipă',
  student: 'Student',
};

const DEMO_DEPARTMENT_NAMES = {
  'demo-dept-secretariat': 'Secretariat',
  'demo-dept-hr': 'Resurse umane',
  'demo-dept-students': 'Studenți',
  'demo-dept-finance': 'Finanțare',
};

export default function LoginScreen() {
  const { login, register, continueAsDemo } = useTask();
  const insets = useSafeAreaInsets();
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [formMessage, setFormMessage] = useState(null);

  // Validare câmpuri
  const validate = () => {
    const newErrors = {};
    const identifier = email.trim().toLowerCase();
    const isDemoIdentifier = DEMO_TEST_ACCOUNTS.some((account) =>
      (account.email && account.email.toLowerCase() === identifier)
      || account.username === identifier,
    );
    if (isRegister && name.trim().length < 2) {
      newErrors.name = 'Numele trebuie să aibă minim 2 caractere.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) && !(isDemoIdentifier && !isRegister)) {
      newErrors.email = 'Introdu o adresă de email validă sau un utilizator demo.';
    }
    if (password.length < (isRegister ? 8 : 1)) {
      newErrors.password = isRegister
        ? 'Parola trebuie să aibă minim 8 caractere.'
        : 'Introdu parola.';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    setFormMessage(null);
    try {
      if (isRegister) {
        const result = await register({ name, email, password });
        if (result.confirmationRequired) {
          setFormMessage({
            type: 'success',
            text: 'Contul a fost creat. Confirmă adresa din mesajul primit, apoi autentifică-te.',
          });
        }
      } else {
        await login({ email, password });
      }
    } catch (error) {
      setFormMessage({
        type: 'error',
        text: error.message || 'Autentificarea a eșuat. Încearcă din nou.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setFormMessage(null);
    try {
      await continueAsDemo();
    } catch (error) {
      setFormMessage({
        type: 'error',
        text: error.message || 'Aplicația nu a putut porni. Încearcă din nou.',
      });
    } finally {
      setLoading(false);
    }
  };

  const selectDemoAccount = (account) => {
    setIsRegister(false);
    setEmail(account.username);
    setPassword(DEMO_TEST_PASSWORD);
    setErrors({});
    setFormMessage(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 24 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.emoji}>✅</Text>
          <Text style={styles.appName}>TaskManager</Text>
          <Text style={styles.subtitle}>Organizează-ți ziua cu ușurință</Text>
        </View>

        {/* Card formular */}
        <View style={styles.card}>
          {isSupabaseConfigured ? (
            <>
              <Text style={styles.title}>{isRegister ? 'Cont nou' : 'Bun venit!'}</Text>
              {formMessage ? (
                <Text style={formMessage.type === 'error' ? styles.formError : styles.formSuccess}>
                  {formMessage.text}
                </Text>
              ) : null}

          {isRegister && (
            <View style={styles.field}>
              <Text style={styles.label}>Nume complet</Text>
              <TextInput
                style={[styles.input, errors.name && styles.inputError]}
                placeholder="Ion Popescu"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                accessibilityLabel="Câmp pentru nume"
              />
              {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Email sau utilizator</Text>
            <TextInput
              style={[styles.input, errors.email && styles.inputError]}
              placeholder="email sau utilizator demo"
              value={email}
              onChangeText={setEmail}
              keyboardType="default"
              autoCapitalize="none"
              autoComplete="email"
              accessibilityLabel="Câmp pentru email sau utilizator"
            />
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Parolă</Text>
            <TextInput
              style={[styles.input, errors.password && styles.inputError]}
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={isRegister ? 'new-password' : 'password'}
              accessibilityLabel="Câmp pentru parolă"
            />
            {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
          </View>

          <TouchableOpacity
            style={[styles.btn, loading && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={loading || !isSupabaseConfigured}
            accessibilityRole="button"
            accessibilityLabel={isRegister ? 'Creează cont' : 'Intră în aplicație'}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>
                {isRegister ? 'Creează cont' : 'Intră în aplicație'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.switchBtn}
            onPress={() => { setIsRegister(!isRegister); setErrors({}); }}
            accessibilityRole="button"
          >
            <Text style={styles.switchText}>
              {isRegister
                ? 'Ai deja cont? Autentifică-te'
                : 'Nu ai cont? Înregistrează-te'}
            </Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>sau</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.demoBtn, loading && styles.btnDisabled]}
            onPress={handleDemo}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Continuă fără cont în modul demo"
          >
            <Text style={styles.demoBtnText}>Continuă fără cont (demo)</Text>
          </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.title}>Începe fără cont</Text>
              {formMessage ? <Text style={styles.formError}>{formMessage.text}</Text> : null}
              <Text style={styles.configurationNotice}>
                Autentifică-te cu unul dintre conturile demonstrative locale sau continuă ca demo.
                Datele sunt criptate și rămân numai pe acest dispozitiv.
              </Text>
              <View style={styles.field}>
                <Text style={styles.label}>Cont demo</Text>
                <TextInput
                  style={[styles.input, errors.email && styles.inputError]}
                  placeholder="ex: demo sau manager"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  accessibilityLabel="Numele sau emailul contului demo"
                />
                {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Parolă</Text>
                <TextInput
                  style={[styles.input, errors.password && styles.inputError]}
                  placeholder={DEMO_TEST_PASSWORD}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  accessibilityLabel="Parola contului demo"
                />
                {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
              </View>
              <TouchableOpacity
                style={[styles.btn, loading && styles.btnDisabled]}
                onPress={handleSubmit}
                disabled={loading}
                accessibilityRole="button"
              >
                {loading ? <ActivityIndicator color="#fff" /> : (
                  <Text style={styles.btnText}>Intră în contul demo local</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, loading && styles.btnDisabled]}
                onPress={handleDemo}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Continuă în modul demo"
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Continuă în modul demo</Text>
                )}
              </TouchableOpacity>
              <Text style={styles.demoFootnote}>
                Pentru conturi și sincronizare între dispozitive, administratorul trebuie
                să configureze proiectul Supabase.
              </Text>
            </>
          )}
          <View style={styles.demoDirectory}>
            <Text style={styles.demoDirectoryTitle}>Conturi de test locale</Text>
            <Text style={styles.demoDirectoryHint}>
              Parola comună: {DEMO_TEST_PASSWORD}. Atinge un cont pentru a completa datele de autentificare.
            </Text>
            {DEMO_TEST_ACCOUNTS.map((account) => {
              const departmentNames = account.departmentIds
                .map((departmentId) => DEMO_DEPARTMENT_NAMES[departmentId])
                .filter(Boolean);
              return (
                <TouchableOpacity
                  key={account.id}
                  style={styles.demoAccountRow}
                  onPress={() => selectDemoAccount(account)}
                  accessibilityRole="button"
                  accessibilityLabel={`Selectează contul ${account.username}, ${DEMO_ROLE_LABELS[account.role] || account.role}`}
                >
                  <View style={styles.demoAccountIdentity}>
                    <Text style={styles.demoAccountName}>{account.name}</Text>
                    <Text style={styles.demoAccountDetails}>
                      Utilizator: {account.username} · {DEMO_ROLE_LABELS[account.role] || account.role}
                    </Text>
                    <Text style={styles.demoAccountDepartments}>
                      Departamente: {departmentNames.length ? departmentNames.join(', ') : 'personal'}
                    </Text>
                  </View>
                  <Text style={styles.demoAccountSelect}>Selectează</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', marginBottom: 32 },
  emoji: { fontSize: 56, marginBottom: 8 },
  appName: { fontSize: 28, fontWeight: '800', color: '#2C3E6B', letterSpacing: 1 },
  subtitle: { fontSize: 14, color: '#7B8AB8', marginTop: 4 },
  configurationNotice: {
    color: '#A34600',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 18,
  },
  formError: {
    color: '#B42318',
    backgroundColor: '#FDECEA',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    fontSize: 13,
    lineHeight: 18,
  },
  formSuccess: {
    color: '#176B3A',
    backgroundColor: '#E8F7EE',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 28,
    shadowColor: '#2C3E6B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  title: { fontSize: 22, fontWeight: '700', color: '#2C3E6B', marginBottom: 20 },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: '#5A6A9A', marginBottom: 6 },
  input: {
    borderWidth: 1.5,
    borderColor: '#D0D8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#2C3E6B',
    backgroundColor: '#FAFBFF',
  },
  inputError: { borderColor: '#E74C3C' },
  errorText: { color: '#E74C3C', fontSize: 12, marginTop: 4 },
  btn: {
    backgroundColor: '#4A6CF7',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  switchBtn: { marginTop: 16, alignItems: 'center' },
  switchText: { color: '#4A6CF7', fontSize: 14, fontWeight: '600' },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E0E6F0' },
  dividerText: { color: '#9BA8C0', fontSize: 13, fontWeight: '600' },
  demoBtn: {
    borderWidth: 1.5,
    borderColor: '#D0D8F0',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  demoBtnText: { color: '#5A6A9A', fontWeight: '600', fontSize: 15 },
  demoDirectory: { backgroundColor: '#F8FAFF', borderRadius: 13, padding: 12, marginTop: 18 },
  demoDirectoryTitle: { color: '#2C3E6B', fontSize: 14, fontWeight: '800' },
  demoDirectoryHint: { color: '#7B8AB8', fontSize: 10, lineHeight: 15, marginTop: 4, marginBottom: 5 },
  demoAccountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#E8ECF5' },
  demoAccountIdentity: { flex: 1 },
  demoAccountName: { color: '#2C3E6B', fontSize: 11, fontWeight: '800' },
  demoAccountDetails: { color: '#596A92', fontSize: 10, lineHeight: 15, marginTop: 2 },
  demoAccountDepartments: { color: '#8B97B2', fontSize: 9, lineHeight: 13 },
  demoAccountSelect: { color: '#4A6CF7', fontSize: 9, fontWeight: '800' },
  demoFootnote: {
    color: '#9BA8C0',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },
});
