# TaskManager — Aplicație Mobilă React Native / Expo

## 📌 Prezentare generală

**TaskManager** este o aplicație cross-platform pentru Android, iOS și web, dezvoltată cu **React Native** și **Expo SDK 58**, ca proiect academic pentru cursul de Dezvoltare Aplicații Mobile.

Aplicația permite utilizatorilor să gestioneze sarcini și remindere recurente, plus un jurnal de progres pentru sănătate, muncă și călătorii. Înregistrările includ dată/oră, durată, măsurători sau evaluare și note; graficele pot fi filtrate pe intervale de la o zi până la întregul istoric. Progresul task-urilor este agregat și pe categorii.

## 📄 Materiale pentru predare

- [Raport tehnic Word — TaskManager](./documentatie/TaskManager_Raport_Tehnic.docx): cerințe, alegerea platformei, arhitectură, funcționalități, Supabase, securitate, verificări, limitări și scenariu demonstrativ.
- [Prezentare PowerPoint — TaskManager](./documentatie/TaskManager_Prezentare.pptx): sinteza proiectului pentru prezentarea orală.
- [Discurs de prezentare — TaskManager](./documentatie/TaskManager_Discurs_Prezentare.docx): text de susținere de aproximativ 5 minute și repere pentru demonstrația live.

Raportul, prezentarea și discursul sunt completate cu autorul **Petrescu Cristian**, programul **Informatică** și anul **III**. Materialele disting funcțiile implementate de serviciile care necesită configurare externă și de dezvoltările viitoare.

---

## 📱 Pornirea aplicației pe telefon

### Cerințe

- Node.js LTS și Git instalate pe calculator.
- Expo Go instalat pe telefon din Google Play sau App Store și compatibil cu Expo SDK 58 folosit de proiect.
- Telefonul și calculatorul conectate la aceeași rețea Wi-Fi pentru conexiunea LAN.

### 1. Obține proiectul

Clonează repository-ul:

```bash
git clone https://github.com/yfuugvvjvk-glitch/Aplicatie-mobila.git
cd Aplicatie-mobila
```

Sau deschide terminalul în folderul proiectului deja descărcat.

### 2. Instalează pachetele și verifică proiectul

Din folderul rădăcină al proiectului:

```bash
npm ci
npx expo lint
```

`npm ci` instalează versiunile fixate în `package-lock.json`. Dacă ai schimbat pachetele și lockfile-ul nu mai corespunde, folosește `npm install`.

### 3. Alege modul de utilizare

**Demo/local:** pornește aplicația și apasă „Continuă fără cont (demo)” sau autentifică-te cu unul dintre conturile demonstrative de mai jos. Fără proiect Supabase sau fișier `.env`, fiecare cont are date locale separate, criptate pe dispozitiv. Dacă Supabase este configurat, conturile demo își sincronizează datele între dispozitive când sunt autentificate pe același cont demo (prin tabela `demo_snapshots`). Conturile și taskurile echipelor sunt fictive; nu sunt utilizatori Supabase și nu trimit mesaje reale.

Există **4 conturi demonstrative** predefinite, toate cu parola `12345678`:

| Utilizator | Rol demonstrativ | Departamente |
| --- | --- | --- |
| `admin` | Administrator al organizației demo | Secretariat, Resurse umane, Studenți, Finanțare |
| `demo` | Utilizator demo cu acces la toate departamentele | Secretariat, Resurse umane, Studenți, Finanțare |
| `tester1` | Angajat fără departament (test mesagerie și taskuri partajate) | — |
| `tester2` | Angajat fără departament (test mesagerie și taskuri partajate) | — |

Conturile `tester1` și `tester2` pot trimite mesaje și taskuri, edita sau șterge propriile mesaje și actualiza progresul taskurilor partajate în modul demonstrativ local. Conturile fără departament pot trimite o cerere de repartizare. Secțiunea pentru colaborare se numește **Mesaje**.

Modul demo pornește cu un set de date demonstrativ de aproximativ **100 de taskuri** (circa 10 pentru fiecare dintre cele 10 categorii), împreună cu subtask-uri, măsurători istorice pentru grafice și mesaje fictive. Volumul a fost redus intenționat pentru ca sincronizarea și afișarea să fie rapide pe telefon.

Aceste parole sunt doar pentru profilurile fictive locale de test și nu funcționează la autentificarea Supabase. Contul `admin` este un cont local de test, fără adresă `admin@demo.invalid`; el poate administra organizația demo, dar nu este super-adminul proiectului cloud. Super-adminul cloud rămâne un utilizator Supabase real, provisionat separat în `platform_super_admins`. La schimbarea versiunii seed-ului, taskurile și mesajele demonstrative (cele cu identificatori `demo-*`) sunt regenerate integral pentru conturile demo, ca modificările din generator să se reflecte; taskurile reale sau create manual de utilizator nu sunt afectate.

**Cont și sincronizare cloud:** configurează Supabase conform secțiunii următoare înainte de a porni Expo. Înregistrarea și autentificarea cloud nu funcționează fără un proiect Supabase configurat și schema SQL aplicată.

### 4. Pornește Expo

```bash
npx expo start
```

Pentru aplicația web din browser:

```bash
npm run web
```

Pentru depanare sau după schimbarea configurației, poți curăța cache-ul:

```bash
npx expo start --clear
```

Scanează codul QR din terminal cu Expo Go pe Android. Pe iPhone poți folosi Camera sau scanerul din Expo Go. La schimbarea valorilor din `.env`, oprește serverul și pornește-l din nou, deoarece valorile `EXPO_PUBLIC_*` sunt incluse la pornirea bundle-ului.

Telefonul și calculatorul trebuie să fie pe aceeași rețea pentru conexiunea LAN. Dacă rețeaua blochează dispozitivele între ele, încearcă o rețea personală/hotspot sau pornește cu `npx expo start --tunnel`.

> Expo Go rulează proiectul pentru testare; GitHub nu găzduiește serverul Metro și nu distribuie automat o aplicație instalabilă. Pentru ca altcineva să testeze cu Expo Go, trebuie să aibă acces la serverul de dezvoltare pornit. Pentru distribuirea unei aplicații instalabile este necesar un build Android/iOS separat (de exemplu, cu EAS Build).

### Instalarea versiunii web

Pe un site publicat prin HTTPS, versiunea web poate fi instalată ca PWA din Profil cu butonul „⬇ Instalează aplicația”. Browserul integrat în VS Code nu oferă instalarea PWA; deschide site-ul în Chrome sau Edge și folosește butonul ori meniul browserului. Pentru instalarea pe telefon, site-ul trebuie să fie publicat prin HTTPS și deschis de pe telefon (adresa `localhost` a calculatorului nu este accesibilă acolo). Pagina înregistrează un service worker pentru aplicația shell și resursele vizitate. La prima încărcare este necesară conexiune; dacă promptul browserului nu apare imediat, reîncarcă pagina după înregistrarea service worker-ului și folosește meniul browserului. Pentru publicare, rulează `npx expo export --platform web` și găzduiește conținutul rezultat din `dist/`; manifestul, service worker-ul și pictogramele PWA sunt în `public/`.

Instalarea PWA nu descarcă un APK și nu face aplicația web disponibilă offline înainte de prima încărcare. Un APK/iOS instalabil nativ necesită un build separat și o adresă de distribuire.

## ☁️ Configurarea Supabase (opțional, pentru conturi și sincronizare)

Supabase este un serviciu cloud separat de GitHub. Repository-ul conține scriptul pentru baza de date, dar încărcarea codului pe GitHub **nu creează** proiectul Supabase și **nu rulează** automat SQL-ul.

### 1. Creează proiectul cloud

1. Creează sau deschide un proiect în [Supabase](https://supabase.com/).
2. Așteaptă ca baza de date să fie pornită.
3. În Dashboard, deschide **SQL Editor**, creează o interogare nouă, copiază tot conținutul din `supabase/schema.sql` și apasă **Run**.
4. Verifică în **Table Editor** că au fost create tabelele `categories`, `tasks` și `activity_entries`. Scriptul activează Row Level Security și politicile pentru utilizatorii autentificați.
5. Din setările proiectului, copiază Project URL și cheia client **Publishable** (sau cheia legacy `anon`). Nu folosi cheia `service_role`/`secret` în aplicația mobilă.

### 2. Configurează aplicația local

Creează `.env` din exemplul inclus. În macOS/Linux folosește:

```bash
cp .env.example .env
```

În Windows PowerShell folosește `Copy-Item .env.example .env`, iar în Command Prompt folosește `copy .env.example .env`. Apoi deschide `.env` și completează valorile proiectului tău:

```env
EXPO_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_your_public_key
```

În acest repository, `.env`, `.env.example`, `.gitignore` și toate fișierele proiectului sunt incluse în Git, astfel încât proiectul să poată fi clonat și rulat direct. Cheia publishable/anon este o cheie publică prin design; dacă folosești propriul proiect Supabase, înlocuiește valorile din `.env` cu ale tale. Nu adăuga niciodată cheia `service_role`/`secret`, parole sau alte secrete în `.env`, în `EXPO_PUBLIC_*` ori în cod.

Cheia Publishable/anon este o cheie client publică și poate ajunge în pachetul mobil. Ea nu este un secret și nu înlocuiește RLS. **Nu pune niciodată `service_role`, `sb_secret_...`, parole sau alte secrete în `EXPO_PUBLIC_*`, în cod ori în GitHub.** Dacă o cheie secretă a fost expusă, roteaz-o din Dashboard-ul Supabase.

### 3. Activează autentificarea prin email

În Supabase Dashboard verifică **Authentication → Providers → Email** și stabilește dacă înregistrarea necesită confirmarea adresei. Dacă confirmarea este activată, utilizatorul trebuie să confirme mesajul primit înainte de autentificare. În modul cloud, fiecare utilizator are date separate prin politicile RLS. În demo, nu se creează cont și nu se face sincronizare.

La actualizarea proiectului, rulează din nou `supabase/schema.sql` în SQL Editor; scriptul adaugă tabelele și politicile noi fără să copieze automat datele demonstrative. Simpla actualizare a fișierului pe GitHub nu modifică baza de date deja creată.

### Spațiul de lucru pentru organizații

Schema include fundația pentru organizații și colaborarea pe departamente:

- Organizațiile noi primesc departamentele **Secretariat**, **Resurse umane**, **Studenți** și **Finanțare**.
- Un utilizator poate fi membru în mai multe departamente; task-urile de departament, propunerile de modificare și jurnalul de audit sunt separate de datele personale.
- Conturile fără departament pot trimite o cerere de repartizare. Super-adminul o poate aproba și aloca unui departament; până atunci contul nu vede task-uri ori membri ai echipei.
- Formularul de task permite alegerea spațiului personal sau a unui departament accesibil, cu categorie, priorități, planificare, canalul notificării și data/ora exactă.
- Reminder-ele folosesc notificări locale pe dispozitiv, inclusiv la începutul subtask-urilor programate; nu cer furnizor de e-mail/SMS sau proiect push. Din detaliile unui task, butoanele SMS și E-mail deschid aplicația Mesaje/Mail cu textul pregătit; utilizatorul confirmă trimiterea. Trimiterea automată programată prin SMS/e-mail este opțională și cere servicii externe configurate.
- Recurența taskurilor poate fi zilnică, la date exacte selectate, săptămânală, lunară sau anuală; continuă până la oprirea manuală. Aparițiile sunt generate la data programată, chiar dacă apariția anterioară nu a fost finalizată.
- Task-urile de echipă au stări de lucru, statistici, căutare și filtre după stare.
- Task-urile pot include subtask-uri, poze și fișiere; taskurile de echipă pot fi private, pentru întreg departamentul sau destinate altor departamente, iar managerii pot urmări confirmările membrilor.
- Profilul acceptă nume, telefon, adresă și poză de profil; datele sunt păstrate în profilul cloud/local al contului.
- Profilul permite exportul task-urilor personale în PDF, Word/HTML, CSV (Excel) și JSON.
- Modul demo include exemple istorice fictive în toate categoriile, cu task-uri și subtask-uri finalizate și măsurători comparative pentru grafice. Aceste înregistrări sunt locale pentru contul demo și nu creează utilizatori sau conturi Supabase.
- Un subtask „Medicamente” poate conține mai multe tratamente, fiecare cu nume, cantitate și unitate, frecvență/ore și perioadă de administrare. Alertele locale sunt programate separat pentru fiecare medicament.
- Departamentele au mesagerie de grup cu conversații, trimitere, ștergere și tabelă SQL pentru ședințe video. Conferințele audio/video reale necesită un provider RTC (WebRTC/LiveKit/Twilio) configurat separat.
- Modificările propuse la un task comun așteaptă acceptarea sau respingerea destinatarului. Accesul la datele din cloud este controlat de politicile RLS.
- Super-adminul poate invita utilizatori cloud din Profil după publicarea funcției securizate; managerii organizației pot asocia conturi deja confirmate.
- Modul demo include task-uri și subtask-uri de probă pentru toate categoriile, date istorice pentru grafice, patru departamente, task-uri și membri fictivi cu roluri diferite. Profilul local `demo` poate vedea departamentele; celelalte profiluri demo văd departamentul lor. Aceste date sunt locale și nu oferă privilegii de super-admin în Supabase.

După aplicarea schemei actualizate, verifică tabelele organizaționale și politicile RLS într-un proiect de test înainte de a folosi date reale. Creează mai întâi utilizatorul administrator în Auth cu adresa sa reală și confirmă e-mailul, apoi rulează în SQL Editor, înlocuind placeholderul:

```sql
insert into public.platform_super_admins (user_id)
select id
from auth.users
where lower(email) = lower('ADRESA_ADMIN_REALĂ')
  and email_confirmed_at is not null
on conflict (user_id) do nothing;
```

Nu dezactiva RLS și nu pune cheia `service_role` în aplicație.

Pentru invitații de conturi reale, publică funcția securizată `supabase/functions/admin-create-user` cu Supabase CLI (`supabase functions deploy admin-create-user`). Funcția verifică rolul super-admin pe server și folosește cheia service-role doar în mediul Edge Function. Configurează serviciul de e-mail Auth și URL-ul de redirect pentru invitații; fără acestea conturile nu pot primi invitația de activare. Ecranul Profil > Conturi reale în cloud trimite invitația la e-mailul introdus și repartizează utilizatorul în departamentele selectate cu rol de manager, angajat, secretar, contabil sau student. Nu folosi adrese fictive dacă persoana trebuie să activeze contul sau să primească resetarea parolei.

Schema conține sesiuni temporare de suport cu motiv obligatoriu, expirare și jurnal al modificărilor; super-adminul poate căuta un utilizator și deschide sesiunea din Profil. Această extensie SQL și funcțiile Edge trebuie aplicate/deployate în proiectul Supabase țintă înainte de utilizare; nu au fost aplicate/deployate automat de repository. Sesiunea nu folosește parola utilizatorului și modificările se înregistrează în jurnal.

Taskurile create de super-admin pot fi trimise simultan către mai multe departamente. Fiecare manager desemnat le acceptă sau le respinge din Echipa > Aprobări; decizia și eventualul refuz sunt înregistrate în jurnalul organizației. Ecranul Progres separă taskul de subtask, indică categoria și starea explicită și afișează linia cumulativă de finalizare pentru rândurile selectate.

Resetarea parolei prin e-mail este disponibilă super-adminului; editarea tuturor câmpurilor altor profiluri, confirmarea telefonului și ștergerea conturilor nu sunt încă disponibile. Mesageria între departamente, partajarea efectivă de fișiere și conferințele audio/video sunt funcționalități viitoare, nu servicii active în versiunea curentă.

### Notificări SMS și e-mail

Notificările locale pe dispozitiv funcționează fără servicii externe. Butoanele SMS/E-mail din detaliile taskului deschid aplicația de mesaje implicită și cer confirmarea utilizatorului. Doar expedierea automată programată, fără deschiderea acestor aplicații, folosește triggerul din `supabase/schema.sql` și workerul `supabase/functions/notification-dispatch/`.

Pentru activare:

1. Creează conturi Twilio și Resend. În Twilio configurează un număr E.164 (`+40...`) sau un Messaging Service; în Resend verifică domeniul expeditorului.
2. În **Supabase → Edge Functions → Secrets**, adaugă `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, unul dintre `TWILIO_FROM_NUMBER` / `TWILIO_MESSAGING_SERVICE_SID`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` și `NOTIFICATION_CRON_SECRET` (un secret aleator de minimum 32 de caractere). Nu trimite valorile în chat, nu le pune în `EXPO_PUBLIC_*` și nu le comite în Git.
3. Publică funcția: `npx supabase functions deploy notification-dispatch --project-ref <PROJECT_REF>`.
4. Activează extensiile **pg_cron**, **pg_net** și **Vault** în Dashboard → Database → Extensions.
5. Deschide `supabase/notification_cron.sql`, înlocuiește `YOUR_PROJECT_REF` și placeholderul secret cu valorile tale (același `NOTIFICATION_CRON_SECRET`), apoi rulează scriptul în SQL Editor. Nu salva valorile reale în repository.
6. Pentru SMS, numărul salvat în Profil trebuie să fie în format internațional E.164. E-mailul este trimis la adresa contului/profilului.

Verifică execuțiile în `cron.job_run_details`, logurile funcției și starea din `scheduled_notifications`. Jobul expediază notificări pentru aparițiile de task/subtask deja sincronizate; generarea viitoarelor apariții recurente rămâne în fluxul existent al aplicației și are loc când apariția este creată și sincronizată.

### Ce se trimite prin GitHub și ce rămâne separat

| Resursă | Unde se păstrează | Se trimite pe GitHub? |
| --- | --- | --- |
| Codul aplicației și documentația | Repository GitHub | Da |
| `supabase/schema.sql` | Repository; se aplică separat în SQL Editor | Da |
| `.env.example` cu valori demonstrative | Repository | Da |
| `.env` cu URL/cheia proiectului demonstrativ | Repository GitHub (cheia publishable este publică) | Da |
| `node_modules/` și `package-lock.json` | Repository GitHub | Da |
| `Petrescu Cristian Aplicatie mobila.rar` (arhivă proiect) | Repository GitHub, prin Git LFS | Da |
| Chei `secret`/`service_role` și parole reale | Niciodată în client sau repository | Nu |
| Datele utilizatorilor și tabelele Supabase | Proiectul Supabase | Nu sunt încărcate prin `git push` |

Repository-ul nu exclude niciun fișier: `.gitignore` este golit intenționat, iar arhiva `.rar` este urcată cu Git LFS. O persoană care clonează proiectul poate rula aplicația direct (demo sau cu cheia publică inclusă). Pentru conturi și sincronizare proprii, trebuie să configureze un proiect Supabase (sau să primească accesul corespunzător în proiectul cloud) și să pună propriile valori în `.env`.

## 🐛 Depanare

- **Expo Go spune că proiectul nu este compatibil:** instalează/actualizează Expo Go și verifică compatibilitatea cu SDK 58. Dacă versiunea Expo Go disponibilă pe telefon nu acceptă SDK-ul folosit, este necesar un development build compatibil, nu o schimbare a cheilor Supabase.
- **QR-ul nu se conectează / apare timeout:** verifică aceeași rețea Wi-Fi, firewall-ul calculatorului și încearcă `npx expo start --tunnel`.
- **Aplicația nu vede schimbările din `.env`:** oprește Metro (`Ctrl+C`) și pornește din nou cu `npx expo start --clear`.
- **Înregistrarea sau sincronizarea cloud eșuează:** verifică URL-ul și cheia publică din `.env`, conexiunea proiectului Supabase, tabelele/politicile din `supabase/schema.sql` și confirmarea emailului. Un răspuns Supabase `503`/`PGRST002` indică o problemă de disponibilitate/schema cache la backend; verifică starea bazei în Dashboard și încearcă din nou după ce serviciul este sănătos.
- **Vrei doar să testezi aplicația:** alege „Continuă fără cont (demo)”; Supabase nu este necesar pentru utilizarea locală.

## 🚀 Actualizarea proiectului pe GitHub

GitHub păstrează codul și istoricul proiectului; nu pornește aplicația și nu publică automat schema într-o bază de date. După modificări, din folderul repository-ului:

```bash
git status
git add README.md
git commit -m "Document app setup and Supabase configuration"
git push origin master
```

Dacă ai modificat și alte fișiere urmărite, adaugă-le explicit cu `git add <cale>`. În acest repository nu se exclude nimic (`.gitignore` este golit intenționat), iar arhiva `.rar` este urcată prin **Git LFS**. Înainte de commit verifică totuși că nu adaugi secrete reale (cheia `service_role`/`secret`, parole). După push, documentația și scriptul SQL pot fi accesate de pe pagina repository-ului; schema tot trebuie rulată separat în Supabase.

---

## 🏗️ Arhitectura platformei (criterii de evaluare)

### Evaluarea platformei în raport cu criteriile

#### Dezvoltare declarativă / low-code

- React Native folosește **JSX declarativ**: interfața descrie ce trebuie afișat.
- Expo simplifică rularea și build-ul fără configurare nativă manuală în fluxul managed.
- Varianta vizuală din `variants/low-code-builder/` oferă reordonare drag-and-drop, editarea etichetelor, vizibilitatea câmpurilor, previzualizare și export/import JSON fără abonament la un builder comercial.
- Ecranul de adăugare task este randat din `src/config/taskFormSchema.json`; schema controlată vizual este model-driven și reutilizabilă în runtime-ul mobil.
- Editorul configurează câmpurile existente ale formularului; nu generează ecrane native arbitrare și nu înlocuiește un MXDP comercial/no-code complet.

#### Abordare centrată pe cod

- Cod 100% JavaScript/JSX, editabil în orice IDE (VS Code, WebStorm, Kiro)
- Nu necesită IDE proprietar
- Hot Reload și Fast Refresh pentru ciclu rapid de dezvoltare

#### Reutilizare și arhitectură

- `TaskCard` — afișare task cu prioritate, categorie, dată, checkbox
- `StatCard` — afișare metrică cu icon și culoare
- `TaskContext` separă starea și logica de interfață; `src/services/` separă backend-ul de sincronizare.
- Schema exportată JSON este portabilă între editor și aplicația mobilă; poate fi importată, versionată și reutilizată fără dependență de FlutterFlow/Mendix.
- Supabase oferă Auth, PostgreSQL și API ca BaaS. `supabase/functions/task-summary/` adaugă un endpoint serverless separat; acesta demonstrează un serviciu backend decuplat, nu o topologie completă de microservicii.

#### Servicii backend, cloud și offline

- Supabase Auth gestionează înregistrarea, confirmarea emailului și autentificarea prin email/parolă.
- Task-urile, categoriile și jurnalul de activitate se sincronizează cu PostgreSQL prin `src/services/sync.js`.
- Modificările offline sunt criptate local și puse într-o coadă per utilizator; sincronizarea se reia la revenirea în aplicație sau prin butonul din Profil.
- Profilul poate solicita sumarul cloud prin Edge Function `task-summary`; accesul la rânduri continuă să fie restricționat de RLS.
- Expo/EAS poate fi folosit separat pentru build și distribuție; configurarea unui proiect EAS/App Store/Google Play nu este inclusă.
- Edge Function se poate dezvolta local cu Supabase CLI și se publică doar după ce proiectul Supabase este disponibil: `supabase functions deploy task-summary`.

#### Securitate

- Politicile **Row Level Security** din `supabase/schema.sql` permit accesul numai la rândurile utilizatorului autentificat; tabela `anon` nu primește acces.
- Pe Android/iOS, sesiunea și cheia sunt păstrate prin `expo-secure-store`, iar datele offline și coada sunt criptate AES-GCM. În browser, cheia AES-GCM este neexportabilă și păstrată în IndexedDB, iar datele sunt criptate înainte de stocare.
- În browser, sesiunea Supabase este păstrată de client în `localStorage`; nu folosi autentificarea pe un profil public sau partajat.
- Criptarea web protejează datele stocate local, dar nu apără împotriva unui script malițios care rulează pe aceeași origine (XSS), a unei extensii compromise sau a accesului la browserul deblocat. Pentru producție, configurează HTTPS și politici CSP potrivite la hosting.
- Parolele nu sunt păstrate în aplicație. Clientul folosește cheia publishable/anon; cheia `service_role` rămâne doar pe server.
- Securitatea cloud depinde de aplicarea scriptului SQL în proiectul Supabase și de păstrarea corectă a cheilor. Cheia locală este legată de profilul aplicației de pe fiecare dispozitiv/browser, astfel încât datele cache nu se transferă automat.
- Recuperarea dintr-o ștergere/incident la nivelul bazei depinde de politica de backup disponibilă pentru planul Supabase ales. Verifică **Database → Backups** în dashboard și configurează backup-uri potrivite înainte de utilizarea cu date importante; scriptul aplicației nu activează singur backup-urile furnizorului.

#### Open source și pregătire pentru viitor

- React Native — licență MIT
- Expo — licență MIT
- `@react-navigation` — licență MIT
- `@react-native-async-storage` — licență MIT
- Backend-ul folosește API-uri PostgreSQL/Supabase, iar logica de sincronizare este separată de ecrane pentru a putea schimba sau extinde serviciile.
- Proiectul folosește React Native 0.88.2 și Expo SDK 58. Compatibilitatea versiunilor Expo/RN trebuie reverificată la fiecare upgrade SDK.

#### Varianta low-code vizuală și metadata-driven

Versiunea inițială Expo rămâne disponibilă. Proiectul include și un editor companion, fără servicii comerciale:

1. Deschide `variants/low-code-builder/index.html` într-un browser.
2. Reordonează câmpurile prin drag-and-drop sau cu butoanele săgeată; schimbă etichetele și vizibilitatea.
3. Verifică previzualizarea, apoi descarcă `taskFormSchema.json`.
4. Înlocuiește `src/config/taskFormSchema.json` cu fișierul exportat și repornește Expo.

Runtime-ul mobil citește ordinea, etichetele și câmpurile vizibile din JSON. Titlul rămâne obligatoriu, iar editorul acceptă numai câmpuri pe care aplicația le suportă. JSON-ul poate fi versionat și reutilizat; codul sursă și IDE-ul rămân complet accesibile. Schemele exportate anterior versiunii 2 primesc automat câmpurile noi pentru programarea activităților.

#### Jurnal de activitate și progres

- Fila **Progres** ține istoricul pe trei domenii: sănătate, muncă și călătorii.
- Sănătate: exercițiu, dată/oră, durată, repetări pentru flotări/genuflexiuni, greutate și note.
- Muncă: sarcina realizată, data/ora, durata efectivă în minute și detalii.
- Călătorii: destinație, interval de timp petrecut, evaluare de la 1 la 5 și note.
- Graficele agregă valorile zilnic pentru 7 sau 30 de zile; înregistrările păstrează și detaliile individuale.
- Modul demo pornește cu exemple locale explicite. Conturile reale nu primesc date fictive automat.

#### Remindere și repetiție

Reminderul taskului folosește notificarea locală a dispozitivului și data/ora exactă; nu există notificare „cu X minute înainte”. SMS-ul și e-mailul pot fi compuse din detaliile taskului în aplicația implicită, cu trimiterea confirmată de utilizator; expedierea automată programată necesită un furnizor pe server. Termenul-limită păstrează alerta automată din ziua scadenței. Pe mobil se cer permisiuni de notificare; în browser alertele locale programate funcționează doar cât timp pagina este deschisă.

Asistentul cere data și ora exactă atunci când mesajul solicită o notificare fără să precizeze un moment valid.

Recurența taskurilor și subtaskurilor nu este limitată de sfârșitul activității. Zilnic înseamnă fiecare zi, săptămânal înseamnă la 7 zile, lunar aceeași zi a lunii, anual aceeași zi și lună, iar „La interval” folosește datele exacte selectate din calendar. Oprirea se face prin editare și selectarea opțiunii „O singură dată”.

#### Edge Function serverless

`supabase/functions/task-summary/index.ts` este un endpoint TypeScript serverless care verifică sesiunea utilizatorului, citește numai date autorizate prin RLS și returnează un sumar. În Profil, conturile cloud pot cere acest rezumat.

Pentru a-l publica, instalează Supabase CLI, autentifică-te, leagă repository-ul de Project Ref-ul tău și rulează `supabase functions deploy task-summary`. Funcția nu este activă în cloud doar pentru că fișierul este pe GitHub; după deploy, testează-o cu o sesiune autentificată. Nu configura `verify_jwt=false`.

---

## 📁 Structura proiectului

```
Petrescu Cristian Aplicatie mobila/
├── App.js                         # Punct de intrare
├── index.js                       # Înregistrare rădăcină (registerRootComponent)
├── app.json                       # Configurație Expo (iconițe, permisiuni, plugins)
├── eslint.config.js               # Configurare ESLint (expo)
├── tsconfig.json                  # Configurare TypeScript
├── .env / .env.example            # Configurare Supabase (URL + cheie publishable)
├── START_APP.bat                  # Script de pornire pe Windows
├── LICENSE
├── src/
│   ├── config/
│   │   └── taskFormSchema.json    # Modelul formularului folosit de runtime-ul mobil
│   ├── context/
│   │   └── TaskContext.js         # State global (Context API + useReducer)
│   ├── navigation/
│   │   └── AppNavigator.js        # React Navigation (Stack + Tab)
│   ├── services/
│   │   ├── supabase.js            # Client Supabase + sesiune securizată
│   │   ├── sync.js                # Sincronizare cloud și coadă offline
│   │   ├── notifications.js       # Notificări locale programate
│   │   └── hotelSearch.js         # Căutare cazare (serviciu extern)
│   ├── screens/
│   │   ├── LoginScreen.js         # Autentificare / Înregistrare / Demo
│   │   ├── HomeScreen.js          # Dashboard principal + calendar
│   │   ├── AddTaskScreen.js       # Adăugare / Editare task
│   │   ├── TaskDetailScreen.js    # Detalii task, subtask-uri, atașamente
│   │   ├── CategoriesScreen.js    # Gestionare categorii
│   │   ├── BudgetScreen.js        # Buget: venituri și cheltuieli
│   │   ├── ProgressScreen.js      # Jurnal de activitate și grafice
│   │   ├── MessagingScreen.js     # Mesagerie între conturi
│   │   ├── OrganizationScreen.js  # Organizație, departamente, aprobări
│   │   ├── SchemaEditorScreen.js  # Editor pentru taskFormSchema.json
│   │   └── ProfileScreen.js       # Profil utilizator + export + admin
│   ├── components/
│   │   ├── TaskCard.js            # Card reutilizabil task
│   │   ├── StatCard.js            # Card statistici
│   │   ├── CalendarWidget.js      # Calendar cu task-uri planificate
│   │   ├── NavigationAssistant.js # Asistent de navigare/planificare
│   │   └── SubTaskSpecialEditor.js# Editor pentru subtask-uri speciale
│   └── utils/
│       ├── storage.js             # Cache/coadă offline criptate (AsyncStorage)
│       ├── categoryDefinitions.js # Categorii, subtask-uri și câmpuri speciale
│       ├── recurrence.js          # Reguli de recurență pentru task-uri
│       ├── medicationPlans.js     # Tratamente și alerte pentru medicamente
│       ├── subTaskPlans.js        # Planuri pentru subtask-uri
│       ├── budgetUtils.js         # Calcule buget (venituri/cheltuieli)
│       ├── exportData.js          # Export PDF/Word/CSV/JSON
│       ├── taskFormSchema.js      # Încărcare/validare schemă formular
│       ├── demoAccounts.js        # Conturi demonstrative
│       ├── demoData.js            # Datele demo (categorii, task-uri)
│       ├── demoTasks.js           # Generator seed demo (10/categorie)
│       └── uuid.js                # Generare identificatori
├── supabase/
│   ├── schema.sql                 # Tabele, indecși și politici RLS
│   ├── notification_cron.sql      # Job pg_cron pentru notificări programate
│   ├── config.toml                # Configurare proiect Supabase local
│   └── functions/
│       ├── task-summary/          # Edge Function serverless pentru sumar cloud
│       ├── admin-create-user/     # Edge Function pentru invitații de conturi
│       └── notification-dispatch/ # Worker pentru notificări SMS/e-mail
├── variants/
│   └── low-code-builder/
│       └── index.html             # Editor vizual pentru schema formularului
├── public/                        # Manifest PWA, service worker, pictograme
├── documentatie/                  # Raport, prezentare, discurs și imagini
├── assets/                        # Iconuri și splash screen
├── dist/                          # Build web generat (npx expo export --platform web)
└── node_modules/                  # Dependențe instalate (incluse în repository)
```

---

## 🚀 Funcționalități implementate

### 🔐 Autentificare și securitate

- Înregistrare și login prin Supabase Auth, cu validare și confirmare email configurabilă
- Sesiune persistentă în SecureStore pe mobil; pe web, sesiunea și configurarea locală folosesc stocare browser
- Delogare cu confirmare
- Izolarea task-urilor și categoriilor cu politici RLS
- Fără configurare Supabase, butonul „Continuă în modul demo” permite folosirea imediată a aplicației, cu date doar local. Cu Supabase configurat, conturile demo își sincronizează datele între dispozitive (pe același cont demo) prin tabela `demo_snapshots`, cu actualizări în timp real și la fiecare 10 secunde.

### 📋 Gestionare Task-uri

- **Adăugare** task cu: titlu, descriere, prioritate, categorie, început și sfârșit (dată și oră), termen-limită opțional, reminder la data/ora exactă și recurență configurabilă
- **Editare** task existent (ecran reutilizat)
- **Ștergere** cu dialog de confirmare
- **Marcare** completat/activ direct din listă sau ecran detalii
- **Sortare** automată: active primele, ordonate după dată scadentă

### 🔍 Filtrare și Căutare

- Filtre rapide: Toate / Active / Finalizate
- Căutare full-text în titlu și descriere

### 📁 Categorii

- 10 categorii predefinite în modul demo: **Serviciu**, **Locuință**, **Sănătate**, **Dezvoltare personală**, **Cumpărături**, **Concedii**, **Aniversări**, **Buget**, **Mașini**, **Taskuri între conturi**
- Fiecare categorie are subtask-uri specializate (venituri/cheltuieli pentru Buget, asigurare/revizie/cauciucuri/combustibil pentru Mașini, medicamente/vizite medicale pentru Sănătate etc.)
- Adăugare categorii noi cu nume, culoare și pictogramă personalizate
- Vizualizare task-uri per categorie cu progress bar

### ☁️ Offline și sincronizare

- Cache și coadă de modificări criptate AES-GCM, per utilizator
- Modificările făcute offline se trimit când aplicația revine în prim-plan; statusul și eventualele erori apar în Profil
- Pentru prima conectare este necesară o conexiune și configurarea proiectului Supabase
- În modul demo, toate funcțiile sunt locale; datele rămân criptate pe dispozitiv/browser și nu se transferă automat între dispozitive.

### 📊 Statistici și Profil

- Dashboard cu 4 metrici: Total, Active, Finalizate, Depășite
- Rată de finalizare globală cu progress bar
- Task-uri urgente (prioritate ridicată)
- Progres per categorie

### ♿ Accesibilitate

- Toate elementele interactive au `accessibilityRole` și `accessibilityLabel`
- `accessibilityState` pentru checkbox-uri și radio buttons
- Contrast vizual ridicat (WCAG AA)
- Suport KeyboardAvoidingView pentru formulare

---

## 📦 Dependențe principale

Versiunile de mai jos sunt cele fixate în `package.json`.

| Pachet | Versiune | Scop |
| --- | --- | --- |
| expo | ~58.1.3 | Framework cross-platform (SDK 58) |
| react | ^19.3.0 | Bibliotecă UI |
| react-native | ^0.88.2 | Core UI mobil |
| react-dom / react-native-web | ^19.3.0 / ^0.21.4 | Suport web |
| @expo/metro-runtime | ^58.0.19 | Runtime Metro pentru web |
| @react-navigation/native | ^7.5.0 | Navigare |
| @react-navigation/bottom-tabs | ^7.20.0 | Tab navigation |
| @react-navigation/stack | ^7.12.0 | Stack navigation |
| @react-native-async-storage/async-storage | 2.2.0 | Persistență locală |
| @react-native-community/datetimepicker | ^9.2.1 | Selector dată/oră |
| @supabase/supabase-js | ^2.118.0 | Auth și API backend |
| expo-secure-store | ~58.0.4 | Sesiune și cheie pe mobil |
| expo-crypto | ~58.0.9 | Criptare locală AES-GCM |
| expo-notifications | ~58.1.11 | Notificări locale programate |
| expo-document-picker | ~58.0.5 | Selectare fișiere/atașamente |
| expo-file-system | ~58.0.18 | Acces la fișiere |
| expo-image-picker | ~58.0.10 | Selectare imagini |
| expo-print | ~58.0.9 | Generare PDF |
| expo-sharing | ~58.0.24 | Partajare fișiere |
| expo-device | ~58.0.5 | Informații dispozitiv |
| expo-splash-screen | ~58.0.15 | Ecran de pornire |
| expo-status-bar | ~58.0.6 | Bara de stare |
| jspdf | ^4.2.1 | Export PDF în web |
| uuid | ^14.0.3 | Identificatori unici |
| react-native-url-polyfill | ^4.0.0 | Polyfill URL pentru Supabase |
| react-native-gesture-handler | ~3.3.0 | Gesturi touch |
| react-native-reanimated | ^4.7.1 | Animații fluide |
| react-native-worklets | ^0.13.0 | Peer dependency Reanimated 4 |
| react-native-safe-area-context | ~5.11.1 | Safe area |
| react-native-screens | ~4.31.0 | Optimizare ecrane |

**DevDependencies:** `eslint` ^9.0.0, `eslint-config-expo` ~58.0.4, `typescript` ~6.0.3.

---

## 🎓 Tehnologii și concepte aplicate

- **React Hooks**: `useState`, `useEffect`, `useReducer`, `useContext`
- **Context API**: state management global fără Redux
- **AsyncStorage**: persistență asincronă, pattern CRUD
- **React Navigation**: navigare declarativă Stack + Tab
- **Validare formulare**: validare sincronă cu feedback vizual
- **Componente reutilizabile**: separare logică UI/business
- **Accesibilitate mobilă**: ARIA roles pentru React Native

---

## 👤 Autor

Proiect academic — Curs Dezvoltare Aplicații Mobile
Platforma aleasă: **React Native + Expo** (Open Source, Cross-Platform, Future Ready)
