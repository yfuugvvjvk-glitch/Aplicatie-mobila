/**
 * Ecranul de profil — statistici avansate, setări, delogare
 */
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  StatusBar,
  Platform,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTask } from "../context/TaskContext";
import { getCloudTaskSummary } from "../services/sync";
import { requireSupabase } from "../services/supabase";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { buildTaskHtml, buildTaskCsv, buildTaskExcel, buildTaskJson, downloadTaskPdf, downloadTextFile } from "../utils/exportData";
import { DEMO_TEST_ACCOUNTS, DEMO_TEST_PASSWORD } from "../utils/demoAccounts";

const DEMO_ROLE_LABELS = {
  admin: "Administrator demo",
  demo: "Utilizator demo",
  manager: "Manager",
  employee: "Membru de echipă",
  student: "Student",
};

let pendingInstallPrompt = null;
if (Platform.OS === "web" && typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pendingInstallPrompt = event;
  });
}

export default function ProfileScreen({ navigation }) {
  const {
    user,
    supportSession,
    platformSuperAdmins,
    updateProfileDetails,
    searchUsersForSupport,
    startUserSupport,
    endUserSupport,
    getSupportAuditLogs,
    sendAdminPasswordReset,
    logout,
    getStats,
    tasks,
    categories,
    importTasks,
    organizations,
    departments,
    syncStatus,
    syncError,
    pendingChanges,
    refreshData,
  } = useTask();
  const insets = useSafeAreaInsets();
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [profileName, setProfileName] = useState(user?.name || "");
  const [profilePhone, setProfilePhone] = useState(user?.phone || "");
  const [profileAddress, setProfileAddress] = useState(user?.address || "");
  const [profileAvatar, setProfileAvatar] = useState(user?.avatarUrl || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState("");
  const [importingTasks, setImportingTasks] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [cloudSummary, setCloudSummary] = useState(null);
  const [cloudSummaryLoading, setCloudSummaryLoading] = useState(false);
  const [cloudSummaryError, setCloudSummaryError] = useState("");
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(() => (
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.__taskManagerInstallPrompt || pendingInstallPrompt
      : null
  ));
  const [appInstalled, setAppInstalled] = useState(() => (
    Platform.OS === "web"
    && typeof window !== "undefined"
    && ((typeof window.matchMedia === "function"
      && window.matchMedia("(display-mode: standalone)").matches)
      || window.navigator.standalone === true)
  ));
  const [showInstallInstructions, setShowInstallInstructions] = useState(() => (
    Platform.OS === "web"
    && typeof navigator !== "undefined"
    && /electron|vscode|code\/\d/i.test(navigator.userAgent)
  ));
  const [installModalVisible, setInstallModalVisible] = useState(false);
  const [supportSearch, setSupportSearch] = useState("");
  const [supportResults, setSupportResults] = useState([]);
  const [selectedSupportUser, setSelectedSupportUser] = useState(null);
  const [supportReason, setSupportReason] = useState("");
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [supportAuditLogs, setSupportAuditLogs] = useState([]);
  const [lastSupportSessionId, setLastSupportSessionId] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteOrganizationId, setInviteOrganizationId] = useState("");
  const [inviteDepartmentIds, setInviteDepartmentIds] = useState([]);
  const [inviteRole, setInviteRole] = useState("employee");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteInfo, setInviteInfo] = useState("");
  const stats = getStats();
  const isPlatformSuperAdmin = !user?.isDemo
    && !supportSession
    && platformSuperAdmins.some((admin) => admin.userId === user?.id);
  const activeInviteOrganizationId = inviteOrganizationId || organizations[0]?.id || "";
  const inviteDepartments = departments.filter(
    (department) => department.organizationId === activeInviteOrganizationId
  );

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return undefined;
    const handleInstallPrompt = (event) => {
      event.preventDefault();
      pendingInstallPrompt = event;
      window.__taskManagerInstallPrompt = event;
      setDeferredInstallPrompt(event);
    };
    const handleAppInstalled = () => {
      pendingInstallPrompt = null;
      window.__taskManagerInstallPrompt = null;
      setAppInstalled(true);
      setDeferredInstallPrompt(null);
      setShowInstallInstructions(false);
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleSupportSearch = async () => {
    if (supportBusy) return;
    setSupportBusy(true);
    setSupportError("");
    try {
      setSupportResults(await searchUsersForSupport(supportSearch));
    } catch (error) {
      setSupportError(error.message || "Utilizatorii nu au putut fi căutați.");
    } finally {
      setSupportBusy(false);
    }
  };

  const handleSendPasswordReset = async (email) => {
    if (!email) {
      setSupportError("Utilizatorul nu are o adresă de e-mail configurată.");
      return;
    }
    setSupportBusy(true);
    setSupportError("");
    try {
      await sendAdminPasswordReset(email);
      setSupportError("Instrucțiunile de resetare au fost trimise pe e-mail.");
    } catch (error) {
      setSupportError(error.message || "Resetarea parolei nu a putut fi trimisă.");
    } finally {
      setSupportBusy(false);
    }
  };

  const toggleInviteDepartment = (departmentId) => {
    setInviteDepartmentIds((current) => current.includes(departmentId)
      ? current.filter((id) => id !== departmentId)
      : [...current, departmentId]);
  };

  const handleInviteUser = async () => {
    if (inviteBusy) return;
    if (inviteName.trim().length < 2 || !inviteEmail.trim() || !activeInviteOrganizationId
      || !inviteDepartmentIds.length) {
      setInviteError("Completează numele, e-mailul, organizația și cel puțin un departament.");
      return;
    }
    setInviteBusy(true);
    setInviteError("");
    setInviteInfo("");
    try {
      const { data, error } = await requireSupabase().functions.invoke("admin-create-user", {
        body: {
          displayName: inviteName.trim(),
          email: inviteEmail.trim(),
          phone: invitePhone.trim(),
          organizationId: activeInviteOrganizationId,
          departments: inviteDepartmentIds.map((departmentId) => ({
            departmentId,
            role: inviteRole,
          })),
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.warning) {
        setInviteError(data.warning);
      } else {
        setInviteInfo("Contul cloud a fost creat. Invitația de activare a fost trimisă la adresa introdusă.");
      }
      setInviteName("");
      setInviteEmail("");
      setInvitePhone("");
      setInviteDepartmentIds([]);
      try {
        await refreshData(user.id);
      } catch (refreshError) {
        setInviteError(
          `Contul a fost creat, dar lista locală nu s-a actualizat: ${refreshError.message || "încearcă reîncărcarea."}`
        );
      }
    } catch (error) {
      setInviteError(error.message || "Contul nu a putut fi creat sau invitat.");
    } finally {
      setInviteBusy(false);
    }
  };

  const handleStartSupport = async () => {
    if (!selectedSupportUser || supportBusy) return;
    setSupportBusy(true);
    setSupportError("");
    try {
      const session = await startUserSupport(selectedSupportUser, supportReason);
      setLastSupportSessionId(session.id);
      setSelectedSupportUser(null);
      setSupportResults([]);
      setSupportSearch("");
      setSupportReason("");
    } catch (error) {
      setSupportError(error.message || "Sesiunea de suport nu a putut fi pornită.");
    } finally {
      setSupportBusy(false);
    }
  };

  const handleEndSupport = async () => {
    if (supportBusy) return;
    setSupportBusy(true);
    setSupportError("");
    try {
      await endUserSupport();
    } catch (error) {
      setSupportError(error.message || "Sesiunea de suport nu a putut fi încheiată.");
    } finally {
      setSupportBusy(false);
    }
  };

  const handleLoadSupportAudit = async () => {
    if (!lastSupportSessionId || supportBusy) return;
    setSupportBusy(true);
    setSupportError("");
    try {
      setSupportAuditLogs(await getSupportAuditLogs(lastSupportSessionId));
    } catch (error) {
      setSupportError(error.message || "Jurnalul sesiunii nu a putut fi încărcat.");
    } finally {
      setSupportBusy(false);
    }
  };

  const loadCloudSummary = async () => {
    if (cloudSummaryLoading) return;
    setCloudSummaryLoading(true);
    setCloudSummaryError("");
    try {
      setCloudSummary(await getCloudTaskSummary());
    } catch (error) {
      setCloudSummaryError(
        error.message || "Rezumatul cloud nu este disponibil.",
      );
    } finally {
      setCloudSummaryLoading(false);
    }
  };

  const handleInstallApp = async () => {
    if (Platform.OS !== "web") return;
    if (!deferredInstallPrompt) {
      setShowInstallInstructions(true);
      setInstallModalVisible(true);
      return;
    }
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      pendingInstallPrompt = null;
      window.__taskManagerInstallPrompt = null;
      setDeferredInstallPrompt(null);
      if (choice.outcome === "accepted") {
        setAppInstalled(true);
        setShowInstallInstructions(false);
      } else {
        setShowInstallInstructions(true);
        setInstallModalVisible(true);
      }
    } catch (error) {
      setShowInstallInstructions(true);
      setInstallModalVisible(true);
      Alert.alert(
        "Instalarea nu a pornit",
        error.message || "Încearcă pașii de instalare din ghid.",
      );
    }
  };

  // Ghid de instalare adaptat platformei și securității conexiunii.
  const installGuide = (() => {
    if (Platform.OS !== "web" || typeof navigator === "undefined") {
      return { title: "Instalare", steps: ["Folosești deja versiunea instalată a aplicației."], note: "" };
    }
    const ua = navigator.userAgent;
    const hostname = typeof window !== "undefined" ? window.location?.hostname || "" : "";
    const isSecure = typeof window !== "undefined" && (window.isSecureContext
      || hostname === "localhost" || hostname === "127.0.0.1");
    const note = isSecure
      ? ""
      : "Instalarea funcționează doar pe o adresă HTTPS (sau localhost). Dacă testezi pe un IP din rețea, deschide versiunea publicată pe HTTPS.";
    if (/iphone|ipad|ipod/i.test(ua)) {
      return {
        title: "Instalare pe iPhone / iPad (Safari)",
        steps: [
          "Deschide aplicația în Safari.",
          "Apasă butonul Partajare (pătratul cu săgeată în sus) din bara de jos.",
          "Derulează în listă și alege „Adaugă la ecranul principal”.",
          "Apasă „Adaugă”. Aplicația apare ca o iconiță pe ecran.",
        ],
        note,
      };
    }
    if (/android/i.test(ua)) {
      return {
        title: "Instalare pe Android (Chrome)",
        steps: [
          "Deschide aplicația în Chrome.",
          "Apasă butonul „Instalează aplicația” de pe acest ecran sau meniul ⋮ din dreapta sus.",
          "Alege „Instalează aplicația” sau „Adaugă pe ecranul de pornire”.",
          "Confirmă „Instalează”.",
        ],
        note,
      };
    }
    if (/electron|vscode|code\/\d/i.test(ua)) {
      return {
        title: "Browserul din VS Code nu poate instala aplicația",
        steps: [
          "Deschide adresa aplicației într-un browser real (Chrome sau Edge).",
          "Pe calculator: folosește iconița de instalare din bara de adrese sau meniul ⋮ → „Instalează TaskManager”.",
          "Pe telefon: deschide aplicația pe o adresă HTTPS accesibilă de pe telefon (localhost-ul calculatorului nu este accesibil de pe telefon).",
          "Urmează pașii pentru Android sau iPhone de mai sus.",
        ],
        note,
      };
    }
    return {
      title: "Instalare pe calculator (Chrome / Edge)",
      steps: [
        "Deschide aplicația în Chrome sau Edge.",
        "Apasă iconița de instalare (⊕ / ecran cu săgeată) din bara de adrese.",
        "Sau deschide meniul ⋮ → „Instalează TaskManager”.",
        "Apasă „Instalează” în fereastra de confirmare.",
      ],
      note,
    };
  })();

  const installInstructions = installGuide.note
    ? `${installGuide.title}. ${installGuide.note}`
    : installGuide.title;

  const openProfileEditor = () => {
    setProfileName(user?.name || "");
    setProfilePhone(user?.phone || "");
    setProfileAddress(user?.address || "");
    setProfileAvatar(user?.avatarUrl || "");
    setProfileSaveError("");
    setProfileModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileSaveError("");
    try {
      await updateProfileDetails({
        name: profileName,
        phone: profilePhone,
        address: profileAddress,
        avatarUrl: profileAvatar,
      });
      setProfileModalVisible(false);
    } catch (error) {
      setProfileSaveError(
        error.message || "Profilul nu a putut fi salvat. Încearcă din nou.",
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setProfileSaveError("Permite accesul la galerie pentru alegerea unei poze.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: false,
    });
    if (!result.canceled) setProfileAvatar(result.assets[0].uri);
  };

  const exportTasks = async (format) => {
    try {
      const enrichedTasks = tasks.map((task) => ({
        ...task,
        categoryName: categories.find((category) => category.id === task.categoryId)?.name || '',
      }));
      if (format === 'json') {
        await downloadTextFile(
          'taskmanager-taskuri.json',
          buildTaskJson(enrichedTasks, categories),
          'application/json',
        );
      } else if (format === 'xls') {
        await downloadTextFile(
          'taskmanager-raport.xls',
          buildTaskExcel(enrichedTasks, 'Raport task-uri TaskManager', categories),
          'application/vnd.ms-excel',
        );
      } else if (format === 'csv') {
        await downloadTextFile(
          'taskmanager-taskuri.csv',
          buildTaskCsv(enrichedTasks, categories),
          'text/csv;charset=utf-8',
        );
      } else if (format === 'word') {
        await downloadTextFile(
          'taskmanager-taskuri.doc',
          buildTaskHtml(enrichedTasks, 'Raport task-uri TaskManager', categories),
          'application/msword',
        );
      } else if (format === 'pdf') {
        if (Platform.OS === 'web') {
          downloadTaskPdf(enrichedTasks, 'Raport task-uri TaskManager', categories);
        } else {
          const html = buildTaskHtml(enrichedTasks, 'Raport task-uri TaskManager', categories);
          const file = await Print.printToFileAsync({ html });
          if (!(await Sharing.isAvailableAsync())) {
            throw new Error('Partajarea fișierelor nu este disponibilă pe acest dispozitiv.');
          }
          await Sharing.shareAsync(file.uri, {
            UTI: 'com.adobe.pdf',
            mimeType: 'application/pdf',
          });
        }
      }
    } catch (error) {
      setProfileSaveError(error.message || 'Exportul nu a putut fi creat.');
    }
  };

  // Citește conținutul unui fișier ales (web: File/blob, nativ: expo-file-system).
  const readPickedFileText = async (asset) => {
    if (Platform.OS === 'web') {
      if (asset.file && typeof asset.file.text === 'function') {
        return asset.file.text();
      }
      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error('Fișierul nu a putut fi citit.');
      return response.text();
    }
    const { File } = require('expo-file-system');
    const file = new File(asset.uri);
    return file.text();
  };

  // Importă task-uri dintr-un fișier JSON exportat anterior (transfer între
  // dispozitive). Se face merge — înregistrările existente sunt ignorate.
  const importTasksFromFile = async () => {
    setImportMessage('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const rawText = await readPickedFileText(result.assets[0]);
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('Fișierul selectat nu este un JSON valid.');
      }
      const tasksToImport = Array.isArray(parsed) ? parsed : parsed?.tasks;
      if (!Array.isArray(tasksToImport) || !tasksToImport.length) {
        throw new Error('Fișierul nu conține task-uri de importat.');
      }
      const categoriesToImport = Array.isArray(parsed?.categories) ? parsed.categories : [];
      const message = `Fișierul conține ${tasksToImport.length} task-uri și ${categoriesToImport.length} categorii. `
        + 'Vor fi adăugate în contul curent (cele care există deja sunt ignorate). Continuați?';
      const confirmed = await new Promise((resolve) => {
        if (Platform.OS === 'web') {
          resolve(window.confirm(message));
          return;
        }
        Alert.alert('Import task-uri', message, [
          { text: 'Anulează', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Importă', style: 'default', onPress: () => resolve(true) },
        ]);
      });
      if (!confirmed) return;
      setImportingTasks(true);
      const summary = await importTasks({ tasks: tasksToImport, categories: categoriesToImport });
      const doneMessage = `Import finalizat: ${summary.tasksAdded} task-uri adăugate, `
        + `${summary.categoriesAdded} categorii adăugate`
        + (summary.tasksSkipped ? `, ${summary.tasksSkipped} deja existente (ignorate)` : '')
        + '.';
      setImportMessage(doneMessage);
      await refreshData();
    } catch (error) {
      setImportMessage(error.message || 'Importul a eșuat.');
    } finally {
      setImportingTasks(false);
    }
  };

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Ești sigur că vrei să te deconectezi?')) {
        logout().catch((error) => window.alert(error.message || 'Eroare la deconectare.'));
      }
      return;
    }
    Alert.alert("Deconectare", "Ești sigur că vrei să te deconectezi?", [
      { text: "Anulează", style: "cancel" },
      {
        text: "Deconectează-te",
        style: "destructive",
        onPress: async () => {
          try {
            await logout();
          } catch (error) {
            Alert.alert(
              "Deconectare eșuată",
              error.message || "Încearcă din nou.",
            );
          }
        },
      },
    ]);
  };

  // Calcul productivitate pe categorii
  const categoryStats = categories
    .map((cat) => {
      const catTasks = tasks.filter((t) => t.categoryId === cat.id);
      const completed = catTasks.filter((t) => t.completed).length;
      return { ...cat, total: catTasks.length, completed };
    })
    .filter((c) => c.total > 0);

  // Task-uri cu prioritate ridicată necompletate
  const urgentTasks = tasks.filter(
    (t) => t.priority === "high" && !t.completed,
  );

  const formatDate = (iso) => {
    if (!iso) return "Necunoscut";
    return new Date(iso).toLocaleDateString("ro-RO", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const completionRate =
    stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 40 + insets.bottom },
        ]}
      >
        <StatusBar barStyle="light-content" backgroundColor="#4A6CF7" />

        {/* Header profil */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            {user?.avatarUrl ? (
              <Image
                source={{ uri: user.avatarUrl }}
                style={{ width: '100%', height: '100%', borderRadius: 40 }}
              />
            ) : (
              <Text style={styles.avatarText}>
                {(user?.name || "U")[0].toUpperCase()}
              </Text>
            )}
          </View>
          <Text style={styles.userName}>{user?.name || "Utilizator"}</Text>
          <TouchableOpacity
              style={styles.editProfileButton}
              onPress={openProfileEditor}
              accessibilityRole="button"
              accessibilityLabel="Modifică numele profilului"
            >
              <Text style={styles.editProfileText}>Modifică profilul</Text>
            </TouchableOpacity>
          <Text style={styles.userEmail}>{user?.email || ""}</Text>
          <Text style={styles.memberSince}>
            Membru din {formatDate(user?.createdAt)}
          </Text>
        </View>

        <View style={styles.installCard}>
          <View style={styles.installHeader}>
            <View style={styles.syncTextBlock}>
              <Text style={styles.syncTitle}>Aplicație pe dispozitiv</Text>
              <Text style={styles.syncSubtitle}>
                {Platform.OS === "web"
                  ? appInstalled
                    ? "TaskManager este instalată și se deschide separat de browser."
                    : "Instalează versiunea web ca aplicație pe dispozitivul curent."
                  : "Folosești deja versiunea instalată a aplicației."}
              </Text>
            </View>
            {Platform.OS === "web" && !appInstalled ? (
              <TouchableOpacity
                style={styles.installButton}
                onPress={handleInstallApp}
                accessibilityRole="button"
                accessibilityLabel="Instalează TaskManager pe acest dispozitiv"
              >
                <Text style={styles.installButtonText}>⬇ Instalează aplicația</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {Platform.OS === "web" && !appInstalled ? (
            <TouchableOpacity
              onPress={() => setInstallModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Vezi pașii de instalare"
            >
              <Text style={styles.installLink}>Cum instalez? Vezi pașii pentru dispozitivul meu</Text>
            </TouchableOpacity>
          ) : null}
          {Platform.OS === "web" && showInstallInstructions && !appInstalled && installGuide.note ? (
            <Text style={styles.installHelp}>{installInstructions}</Text>
          ) : null}
        </View>

        {user?.isDemo && user?.demoRole === "admin" ? (
          <View style={styles.demoAccountDirectory}>
            <Text style={styles.demoAccountDirectoryTitle}>Conturi de test locale</Text>
            <Text style={styles.demoAccountDirectoryHint}>
              Date demonstrative numai pe acest dispozitiv · parola comună: {DEMO_TEST_PASSWORD}
            </Text>
            {DEMO_TEST_ACCOUNTS.map((account) => (
              <View key={account.id} style={styles.demoAccountDirectoryRow}>
                <View style={styles.demoAccountDirectoryIdentity}>
                  <Text style={styles.demoAccountDirectoryName}>{account.name}</Text>
                  <Text style={styles.demoAccountDirectoryDetails}>
                    Utilizator: {account.username} · {DEMO_ROLE_LABELS[account.role] || account.role}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {isPlatformSuperAdmin && (
          <View style={styles.supportCard}>
            <Text style={styles.supportTitle}>Conturi reale în cloud</Text>
            <Text style={styles.supportDescription}>
              Creează un utilizator Supabase și trimite invitația de activare la adresa reală introdusă.
            </Text>
            <TextInput
              style={styles.supportInput}
              value={inviteName}
              onChangeText={setInviteName}
              placeholder="Nume și prenume"
              accessibilityLabel="Numele noului utilizator"
            />
            <TextInput
              style={styles.supportInput}
              value={inviteEmail}
              onChangeText={setInviteEmail}
              placeholder="Adresa de e-mail reală"
              keyboardType="email-address"
              autoCapitalize="none"
              accessibilityLabel="E-mailul noului utilizator"
            />
            <TextInput
              style={styles.supportInput}
              value={invitePhone}
              onChangeText={setInvitePhone}
              placeholder="Telefon (opțional)"
              keyboardType="phone-pad"
              maxLength={32}
              accessibilityLabel="Telefonul noului utilizator"
            />
            <Text style={styles.adminSelectionLabel}>Organizație</Text>
            <View style={styles.adminSelectionRow}>
              {organizations.map((organization) => (
                <TouchableOpacity
                  key={organization.id}
                  style={[
                    styles.adminSelectionChip,
                    activeInviteOrganizationId === organization.id && styles.adminSelectionChipActive,
                  ]}
                  onPress={() => {
                    setInviteOrganizationId(organization.id);
                    setInviteDepartmentIds([]);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: activeInviteOrganizationId === organization.id }}
                >
                  <Text style={[
                    styles.adminSelectionText,
                    activeInviteOrganizationId === organization.id && styles.adminSelectionTextActive,
                  ]}>
                    {organization.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {!organizations.length ? (
              <Text style={styles.supportDescription}>
                Creează mai întâi o organizație în secțiunea Echipa.
              </Text>
            ) : null}
            <Text style={styles.adminSelectionLabel}>Departamente (poți selecta mai multe)</Text>
            <View style={styles.adminSelectionRow}>
              {inviteDepartments.map((department) => {
                const selected = inviteDepartmentIds.includes(department.id);
                return (
                  <TouchableOpacity
                    key={department.id}
                    style={[
                      styles.adminSelectionChip,
                      selected && styles.adminSelectionChipActive,
                    ]}
                    onPress={() => toggleInviteDepartment(department.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                  >
                    <Text style={[
                      styles.adminSelectionText,
                      selected && styles.adminSelectionTextActive,
                    ]}>
                      {department.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.adminSelectionLabel}>Rolul în departamentele selectate</Text>
            <View style={styles.adminSelectionRow}>
              {[
                ["manager", "Manager"],
                ["employee", "Angajat"],
                ["secretary", "Secretar"],
                ["accountant", "Contabil"],
                ["student", "Student"],
              ].map(([role, label]) => (
                <TouchableOpacity
                  key={role}
                  style={[
                    styles.adminSelectionChip,
                    inviteRole === role && styles.adminSelectionChipActive,
                  ]}
                  onPress={() => setInviteRole(role)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: inviteRole === role }}
                >
                  <Text style={[
                    styles.adminSelectionText,
                    inviteRole === role && styles.adminSelectionTextActive,
                  ]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {inviteError ? <Text style={styles.supportError}>{inviteError}</Text> : null}
            {inviteInfo ? <Text style={styles.supportSuccess}>{inviteInfo}</Text> : null}
            <TouchableOpacity
              style={styles.syncButton}
              onPress={handleInviteUser}
              disabled={inviteBusy}
              accessibilityRole="button"
            >
              <Text style={styles.syncButtonText}>
                {inviteBusy ? "Se creează..." : "Creează cont și trimite invitația"}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {isPlatformSuperAdmin && (
          <View style={styles.supportCard}>
            <Text style={styles.supportTitle}>Asistență pentru utilizatori</Text>
            <Text style={styles.supportDescription}>
              Accesul este temporar, motivat și jurnalizat. Nu cere parola utilizatorului.
            </Text>
            {supportSession ? (
              <>
                <Text style={styles.supportDescription}>
                  Sesiune activă pentru {supportSession.targetName}: {supportSession.reason}
                </Text>
                <TouchableOpacity
                  style={styles.syncButton}
                  onPress={handleEndSupport}
                  disabled={supportBusy}
                  accessibilityRole="button"
                >
                  <Text style={styles.syncButtonText}>
                    {supportBusy ? "Se încheie..." : "Încheie sesiunea"}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TextInput
                  style={styles.supportInput}
                  value={supportSearch}
                  onChangeText={(value) => {
                    setSupportSearch(value);
                    setSelectedSupportUser(null);
                    setSupportError("");
                  }}
                  placeholder="Caută după nume sau e-mail"
                  accessibilityLabel="Caută utilizator pentru suport"
                />
                <TouchableOpacity
                  style={styles.syncButton}
                  onPress={handleSupportSearch}
                  disabled={supportBusy}
                  accessibilityRole="button"
                >
                  <Text style={styles.syncButtonText}>
                    {supportBusy ? "Se caută..." : "Caută utilizatori"}
                  </Text>
                </TouchableOpacity>
                {supportResults.map((result) => (
                  <TouchableOpacity
                    key={result.user_id}
                    style={[
                      styles.supportResult,
                      selectedSupportUser?.user_id === result.user_id && styles.supportResultSelected,
                    ]}
                    onPress={() => setSelectedSupportUser(result)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedSupportUser?.user_id === result.user_id }}
                  >
                    <Text style={styles.supportResultName}>{result.display_name}</Text>
                    <Text style={styles.supportDescription}>{result.email || "Fără e-mail"}</Text>
                    {result.email ? (
                      <TouchableOpacity
                        style={[styles.syncButton, { marginTop: 8 }]}
                        onPress={() => handleSendPasswordReset(result.email)}
                        disabled={supportBusy}
                        accessibilityRole="button"
                      >
                        <Text style={styles.syncButtonText}>Trimite resetarea parolei</Text>
                      </TouchableOpacity>
                    ) : null}
                  </TouchableOpacity>
                ))}
                {selectedSupportUser && (
                  <>
                    <TextInput
                      style={[styles.supportInput, styles.supportReasonInput]}
                      value={supportReason}
                      onChangeText={setSupportReason}
                      placeholder="Motivul accesului (minim 10 caractere)"
                      multiline
                      maxLength={500}
                      accessibilityLabel="Motivul sesiunii de suport"
                    />
                    <TouchableOpacity
                      style={styles.supportStartButton}
                      onPress={handleStartSupport}
                      disabled={supportBusy}
                      accessibilityRole="button"
                    >
                      <Text style={styles.supportStartText}>
                        {supportBusy ? "Se pornește..." : `Începe suport: ${selectedSupportUser.display_name}`}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
            {supportError ? <Text style={styles.cloudSummaryError}>{supportError}</Text> : null}
            {!supportSession && lastSupportSessionId ? (
              <>
                <TouchableOpacity
                  style={[styles.syncButton, styles.supportAuditButton]}
                  onPress={handleLoadSupportAudit}
                  disabled={supportBusy}
                  accessibilityRole="button"
                >
                  <Text style={styles.syncButtonText}>
                    {supportBusy ? "Se încarcă..." : "Vezi jurnalul sesiunii încheiate"}
                  </Text>
                </TouchableOpacity>
                {supportAuditLogs.map((log) => (
                  <View key={log.id} style={styles.supportAuditEntry}>
                    <Text style={styles.supportAuditLine}>
                      {new Date(log.created_at).toLocaleString("ro-RO")} · {log.operation} · {log.table_name} · {log.record_id || "—"}
                    </Text>
                    <Text style={styles.supportAuditData}>
                      {JSON.stringify(log.after_data || log.before_data || {})}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        )}

        <View style={styles.syncCard}>
          <View style={styles.syncTextBlock}>
            <Text style={styles.syncTitle}>
              {user?.isDemo
                ? syncStatus === "syncing"
                  ? "Se sincronizează..."
                  : syncStatus === "synced"
                    ? "Mod demo — date sincronizate"
                    : "Mod demo — local"
                : syncStatus === "synced"
                  ? "Date sincronizate"
                  : syncStatus === "syncing"
                    ? "Se sincronizează..."
                    : syncStatus === "error"
                      ? "Sincronizare indisponibilă"
                      : pendingChanges
                        ? "Modificări în așteptare"
                        : "Date salvate local"}
            </Text>
            <Text style={styles.syncSubtitle}>
              {user?.isDemo
                ? syncStatus === "synced"
                  ? "Datele din contul demo se sincronizează între dispozitive prin cloud."
                  : "Datele din contul demo se sincronizează automat între dispozitive când există conexiune."
                : syncError ||
                  (pendingChanges
                    ? `${pendingChanges} modificări vor fi reîncercate automat.`
                    : "Datele offline sunt criptate pe acest dispozitiv.")}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.syncButton}
            onPress={() => refreshData(user?.id)}
            accessibilityRole="button"
            accessibilityLabel="Sincronizează datele acum"
            disabled={syncStatus === "syncing"}
          >
            <Text style={styles.syncButtonText}>Reîncearcă</Text>
          </TouchableOpacity>
        </View>

        {!user?.isDemo && (
          <View style={styles.cloudSummaryCard}>
            <View style={styles.cloudSummaryHeader}>
              <View style={styles.cloudSummaryCopy}>
                <Text style={styles.cloudSummaryTitle}>
                  Rezumat calculat în cloud
                </Text>
                <Text style={styles.syncSubtitle}>
                  Edge Function autentificată, cu acces la datele utilizatorului
                  prin RLS.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.syncButton}
                onPress={loadCloudSummary}
                disabled={cloudSummaryLoading}
                accessibilityRole="button"
                accessibilityLabel="Încarcă rezumatul de sarcini din cloud"
              >
                <Text style={styles.syncButtonText}>
                  {cloudSummaryLoading ? "Se încarcă..." : "Încarcă"}
                </Text>
              </TouchableOpacity>
            </View>
            {cloudSummary ? (
              <Text style={styles.cloudSummaryResult}>
                {cloudSummary.total} total · {cloudSummary.completed} finalizate
                · {cloudSummary.overdue} depășite ·{" "}
                {cloudSummary.highPriorityActive} urgente ·{" "}
                {cloudSummary.categories} categorii
              </Text>
            ) : null}
            {cloudSummaryError ? (
              <Text style={styles.cloudSummaryError}>{cloudSummaryError}</Text>
            ) : null}
          </View>
        )}

        {/* Rată de finalizare */}
        <View style={styles.rateCard}>
          <Text style={styles.rateLabel}>Rată de finalizare</Text>
          <Text style={styles.rateValue}>{completionRate}%</Text>
          <View style={styles.rateBar}>
            <View style={[styles.rateFill, { width: `${completionRate}%` }]} />
          </View>
          <Text style={styles.rateSubtitle}>
            {stats.completed} din {stats.total} task-uri finalizate
          </Text>
        </View>

        {/* Statistici detaliate */}
        <Text style={styles.sectionTitle}>📊 Statistici</Text>
        <View style={styles.statsGrid}>
          {[
            {
              label: "Total",
              value: stats.total,
              icon: "📋",
              color: "#4A6CF7",
            },
            {
              label: "Finalizate",
              value: stats.completed,
              icon: "✅",
              color: "#27AE60",
            },
            {
              label: "Active",
              value: stats.active,
              icon: "⏳",
              color: "#F5A623",
            },
            {
              label: "Depășite",
              value: stats.overdue,
              icon: "⚠️",
              color: "#E74C3C",
            },
          ].map((s) => (
            <View
              key={s.label}
              style={[styles.statItem, { borderLeftColor: s.color }]}
            >
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={[styles.statValue, { color: s.color }]}>
                {s.value}
              </Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Task-uri urgente */}
        {urgentTasks.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>
              🔴 Task-uri urgente ({urgentTasks.length})
            </Text>
            {urgentTasks.slice(0, 3).map((t) => (
              <TouchableOpacity
                key={t.id}
                style={styles.urgentCard}
                onPress={() =>
                  navigation.navigate("Home", {
                    screen: "TaskDetail",
                    params: { taskId: t.id },
                  })
                }
                accessibilityRole="button"
              >
                <Text style={styles.urgentTitle}>{t.title}</Text>
                {t.dueDate && (
                  <Text style={styles.urgentDate}>
                    Scadent: {formatDate(t.dueDate)}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </>
        )}

        {/* Progres pe categorii */}
        {categoryStats.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>📁 Progres pe categorii</Text>
            {categoryStats.map((cat) => (
              <View key={cat.id} style={styles.catStatRow}>
                <Text style={styles.catStatIcon}>{cat.icon}</Text>
                <View style={styles.catStatInfo}>
                  <View style={styles.catStatHeader}>
                    <Text style={styles.catStatName}>{cat.name}</Text>
                    <Text style={[styles.catStatPercent, { color: cat.color }]}>
                      {cat.total > 0
                        ? Math.round((cat.completed / cat.total) * 100)
                        : 0}
                      %
                    </Text>
                  </View>
                  <View style={styles.catStatBar}>
                    <View
                      style={[
                        styles.catStatFill,
                        {
                          width:
                            cat.total > 0
                              ? `${(cat.completed / cat.total) * 100}%`
                              : "0%",
                          backgroundColor: cat.color,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.catStatCount}>
                    {cat.completed}/{cat.total} task-uri
                  </Text>
                </View>
              </View>
            ))}
          </>
        )}

        {/* Buton Editor Formular */}
      {!user?.isDemo && (
        <TouchableOpacity
          style={styles.editorBtn}
          onPress={() => navigation.navigate('Home', { screen: 'SchemaEditor' })}
          accessibilityRole="button"
          accessibilityLabel="Deschide editorul de formular"
        >
          <Text style={styles.editorBtnText}>🎛️ Editor formular (Low-code)</Text>
        </TouchableOpacity>
      )}

      <View style={styles.exportCard}>
        <Text style={styles.exportTitle}>Exportă task-urile personale</Text>
        <View style={styles.exportActions}>
          {[
            ['pdf', '📄 PDF'],
            ['word', '📝 Word'],
            ['xls', '📊 Excel'],
            ['csv', '📋 CSV'],
            ['json', '🧾 JSON'],
          ].map(([format, label]) => (
            <TouchableOpacity
              key={format}
              style={styles.exportButton}
              onPress={() => exportTasks(format)}
              accessibilityRole="button"
            >
              <Text style={styles.exportButtonText}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.importLabel}>
          Importă task-uri din fișier JSON (transfer între dispozitive):
        </Text>
        <View style={styles.exportActions}>
          <TouchableOpacity
            style={[styles.exportButton, styles.importButton]}
            onPress={importTasksFromFile}
            disabled={importingTasks}
            accessibilityRole="button"
            accessibilityLabel="Importă task-uri dintr-un fișier JSON"
          >
            <Text style={styles.exportButtonText}>
              {importingTasks ? '⏳ Se importă...' : '📥 Importă JSON'}
            </Text>
          </TouchableOpacity>
        </View>
        {importMessage ? (
          <Text style={styles.importMessage}>{importMessage}</Text>
        ) : null}
      </View>

      {/* Buton delogare */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Deconectează-te din aplicație"
        >
          <Text style={styles.logoutText}>🚪 Deconectare</Text>
        </TouchableOpacity>
      </ScrollView>
      <Modal
        visible={installModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInstallModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{installGuide.title}</Text>
            {installGuide.steps.map((step, index) => (
              <Text key={step} style={styles.installStep}>
                {`${index + 1}. ${step}`}
              </Text>
            ))}
            {installGuide.note ? (
              <Text style={styles.installNote}>{installGuide.note}</Text>
            ) : null}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalSaveButton}
                onPress={() => setInstallModalVisible(false)}
                accessibilityRole="button"
              >
                <Text style={styles.modalSaveText}>Am înțeles</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={profileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Modifică profilul</Text>
            <Text style={styles.modalLabel}>Nume afișat</Text>
            <TextInput
              style={styles.profileInput}
              value={profileName}
              onChangeText={(value) => {
                setProfileName(value);
                setProfileSaveError("");
              }}
              maxLength={60}
              autoCapitalize="words"
              accessibilityLabel="Nume afișat în profil"
            />
            <Text style={styles.modalLabel}>Număr de telefon</Text>
            <TextInput
              style={styles.profileInput}
              value={profilePhone}
              onChangeText={setProfilePhone}
              keyboardType="phone-pad"
              maxLength={32}
              placeholder="+40..."
              accessibilityLabel="Număr de telefon"
            />
            <Text style={styles.modalLabel}>Adresă completă</Text>
            <TextInput
              style={[styles.profileInput, { minHeight: 70, textAlignVertical: 'top' }]}
              value={profileAddress}
              onChangeText={setProfileAddress}
              multiline
              maxLength={500}
              placeholder="Stradă, număr, oraș, țară"
              accessibilityLabel="Adresă completă"
            />
            <TouchableOpacity
              style={styles.syncButton}
              onPress={handlePickAvatar}
              accessibilityRole="button"
            >
              <Text style={styles.syncButtonText}>
                {profileAvatar ? 'Schimbă poza de profil' : 'Alege poza de profil'}
              </Text>
            </TouchableOpacity>
            {profileAvatar ? (
              <Image
                source={{ uri: profileAvatar }}
                style={{ width: 72, height: 72, borderRadius: 36, alignSelf: 'center', marginTop: 10 }}
              />
            ) : null}
            {profileSaveError ? (
              <Text style={styles.profileSaveError}>{profileSaveError}</Text>
            ) : null}
            <Text style={styles.modalHint}>
              Adresa de e-mail nu se modifică aici.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelButton}
                onPress={() => setProfileModalVisible(false)}
                disabled={savingProfile}
              >
                <Text style={styles.modalCancelText}>Anulează</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalSaveButton,
                  savingProfile && styles.modalSaveDisabled,
                ]}
                onPress={handleSaveProfile}
                disabled={savingProfile}
                accessibilityRole="button"
              >
                <Text style={styles.modalSaveText}>
                  {savingProfile ? "Se salvează..." : "Salvează"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F0F4FF" },
  content: { paddingBottom: 40 },
  profileHeader: {
    backgroundColor: "#4A6CF7",
    alignItems: "center",
    paddingTop: 60,
    paddingBottom: 32,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.5)",
  },
  avatarText: { fontSize: 36, fontWeight: "800", color: "#fff" },
  userName: { fontSize: 22, fontWeight: "800", color: "#fff", marginBottom: 4 },
  editProfileButton: {
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  editProfileText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  userEmail: { fontSize: 14, color: "rgba(255,255,255,0.8)", marginBottom: 4 },
  memberSince: { fontSize: 12, color: "rgba(255,255,255,0.6)" },
  syncCard: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  syncTextBlock: { flex: 1 },
  syncTitle: { color: "#2C3E6B", fontSize: 14, fontWeight: "700" },
  syncSubtitle: {
    color: "#7B8AB8",
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  syncButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#E8EDFF",
    borderRadius: 9,
  },
  syncButtonText: { color: "#4A6CF7", fontSize: 12, fontWeight: "700" },
  installCard: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 14,
    gap: 10,
  },
  installHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  installButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#4A6CF7",
    borderRadius: 9,
  },
  installButtonText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  installLink: { color: "#4A6CF7", fontSize: 12, fontWeight: "700", textDecorationLine: "underline" },
  installHelp: { color: "#5A6A9A", fontSize: 12, lineHeight: 18 },
  installStep: { color: "#42506E", fontSize: 13, lineHeight: 20, marginTop: 8 },
  installNote: {
    color: "#B45309",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
    backgroundColor: "#FFF7E6",
    borderRadius: 8,
    padding: 10,
  },
  demoAccountDirectory: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 14,
  },
  demoAccountDirectoryTitle: { color: "#2C3E6B", fontSize: 15, fontWeight: "800" },
  demoAccountDirectoryHint: { color: "#7B8AB8", fontSize: 11, lineHeight: 16, marginTop: 4, marginBottom: 5 },
  demoAccountDirectoryRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#EDF0F8" },
  demoAccountDirectoryIdentity: { flex: 1 },
  demoAccountDirectoryName: { color: "#2C3E6B", fontSize: 11, fontWeight: "700" },
  demoAccountDirectoryDetails: { color: "#596A92", fontSize: 10, marginTop: 2 },
  supportCard: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 14,
    gap: 10,
  },
  supportTitle: { color: "#2C3E6B", fontSize: 16, fontWeight: "800" },
  supportDescription: { color: "#7B8AB8", fontSize: 12, lineHeight: 17 },
  adminSelectionLabel: { color: "#53648D", fontSize: 12, fontWeight: "700" },
  adminSelectionRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  adminSelectionChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DDE4F2",
    backgroundColor: "#F7F9FD",
  },
  adminSelectionChipActive: { backgroundColor: "#E8EDFF", borderColor: "#4A6CF7" },
  adminSelectionText: { color: "#66769E", fontSize: 11, fontWeight: "700" },
  adminSelectionTextActive: { color: "#3657D6" },
  supportError: { color: "#C0392B", fontSize: 12, lineHeight: 17 },
  supportSuccess: { color: "#20854B", fontSize: 12, lineHeight: 17 },
  supportInput: {
    borderWidth: 1,
    borderColor: "#D0D8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#2C3E6B",
  },
  supportReasonInput: { minHeight: 72, textAlignVertical: "top" },
  supportResult: {
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E7F5",
    borderRadius: 10,
  },
  supportResultSelected: { borderColor: "#4A6CF7", backgroundColor: "#F1F4FF" },
  supportResultName: { color: "#2C3E6B", fontSize: 13, fontWeight: "700" },
  supportStartButton: {
    backgroundColor: "#4A6CF7",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: "center",
  },
  supportStartText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  supportAuditButton: { alignSelf: "flex-start", marginTop: 4 },
  supportAuditLine: { color: "#5A6A9A", fontSize: 11, lineHeight: 16 },
  supportAuditEntry: { borderTopWidth: 1, borderTopColor: "#E8EDFF", paddingTop: 8 },
  supportAuditData: { color: "#7B8AB8", fontSize: 10, lineHeight: 14, marginTop: 3 },
  cloudSummaryCard: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 16,
    backgroundColor: "#fff",
    borderRadius: 14,
  },
  cloudSummaryHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  cloudSummaryCopy: { flex: 1 },
  cloudSummaryTitle: { color: "#2C3E6B", fontSize: 14, fontWeight: "700" },
  cloudSummaryResult: {
    color: "#2C3E6B",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  cloudSummaryError: {
    color: "#B42318",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  rateCard: {
    margin: 20,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#2C3E6B",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  rateLabel: {
    fontSize: 13,
    color: "#7B8AB8",
    fontWeight: "600",
    marginBottom: 4,
  },
  rateValue: {
    fontSize: 36,
    fontWeight: "800",
    color: "#4A6CF7",
    marginBottom: 8,
  },
  rateBar: {
    height: 10,
    backgroundColor: "#E8EDFF",
    borderRadius: 5,
    overflow: "hidden",
    marginBottom: 8,
  },
  rateFill: {
    height: "100%",
    backgroundColor: "#4A6CF7",
    borderRadius: 5,
  },
  rateSubtitle: { fontSize: 13, color: "#7B8AB8" },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#2C3E6B",
    marginHorizontal: 20,
    marginBottom: 12,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 24,
  },
  statItem: {
    flex: 1,
    minWidth: "44%",
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 16,
    borderLeftWidth: 4,
    shadowColor: "#2C3E6B",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    alignItems: "center",
  },
  statIcon: { fontSize: 22, marginBottom: 4 },
  statValue: { fontSize: 26, fontWeight: "800", marginBottom: 2 },
  statLabel: { fontSize: 11, color: "#9BA8C0", fontWeight: "600" },
  urgentCard: {
    backgroundColor: "#FDECEA",
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 20,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#E74C3C",
  },
  urgentTitle: { fontSize: 14, fontWeight: "700", color: "#2C3E6B" },
  urgentDate: { fontSize: 12, color: "#E74C3C", marginTop: 2 },
  catStatRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  catStatIcon: { fontSize: 24, marginRight: 12 },
  catStatInfo: { flex: 1 },
  catStatHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  catStatName: { fontSize: 14, fontWeight: "700", color: "#2C3E6B" },
  catStatPercent: { fontSize: 13, fontWeight: "700" },
  catStatBar: {
    height: 6,
    backgroundColor: "#E8EDFF",
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: 3,
  },
  catStatFill: { height: "100%", borderRadius: 3 },
  catStatCount: { fontSize: 11, color: "#9BA8C0" },
  exportCard: {
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
  },
  exportTitle: { color: "#2C3E6B", fontSize: 14, fontWeight: "800", marginBottom: 10 },
  exportActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  exportButton: {
    backgroundColor: "#E9EFFF",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  exportButtonText: { color: "#425FBD", fontSize: 11, fontWeight: "700" },
  importLabel: { color: "#5A6A9A", fontSize: 12, fontWeight: "600", marginTop: 14, marginBottom: 8 },
  importButton: { backgroundColor: "#E5F6EC" },
  importMessage: { color: "#2C3E6B", fontSize: 12, lineHeight: 17, marginTop: 10 },
  logoutBtn: {
    margin: 20,
    marginTop: 8,
    backgroundColor: "#FDECEA",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#F5B7B1",
  },
  logoutText: { color: "#E74C3C", fontWeight: "700", fontSize: 15 },
  editorBtn: {
    margin: 20,
    marginTop: 24,
    marginBottom: 8,
    backgroundColor: '#E8EDFF',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#4A6CF7',
  },
  editorBtnText: { color: '#4A6CF7', fontWeight: '700', fontSize: 15 },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(25,35,65,0.45)",
  },
  modalCard: { padding: 20, borderRadius: 18, backgroundColor: "#fff" },
  modalTitle: {
    color: "#2C3E6B",
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 18,
  },
  modalLabel: {
    color: "#5A6A9A",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
  },
  profileInput: {
    borderWidth: 1,
    borderColor: "#D0D8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: "#2C3E6B",
    fontSize: 15,
  },
  profileSaveError: {
    color: "#B42318",
    fontSize: 12,
    marginTop: 8,
    lineHeight: 17,
  },
  modalHint: { color: "#7B8AB8", fontSize: 12, marginTop: 8 },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 20,
  },
  modalCancelButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  modalCancelText: { color: "#5A6A9A", fontWeight: "700" },
  modalSaveButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: "#4A6CF7",
  },
  modalSaveDisabled: { opacity: 0.6 },
  modalSaveText: { color: "#fff", fontWeight: "700" },
});
