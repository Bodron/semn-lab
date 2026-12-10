# Semn Lab

Aplicație Next.js pentru exersarea alfabetului manual american (ASL). Planșa afișează toate cele 26 de ilustrații, cu o variantă oglindită pentru mâna stângă.

## Pornire locală

Ai nevoie de Node.js 20.19 sau mai nou.

```sh
npm ci
npm run dev
```

Deschide [http://localhost:3000](http://localhost:3000), apasă **Pornește camera** și acordă accesul la cameră. Pe alt dispozitiv, accesul la cameră necesită HTTPS. Imaginile sunt procesate pe dispozitiv cu MediaPipe Hand Landmarker. Aplicația nu le înregistrează și nu le trimite către un server.

Arată semnul din lecție cu o singură mână complet vizibilă. Pentru literele statice, menține poziția până se umple bara. Pentru J și Z, trasează întreaga mișcare din ilustrație. După validare, aplicația salvează progresul în browser și trece la litera următoare.

În fila **Propoziții**, semnează propoziția afișată. Fiecare literă validată apare pe liniuța ei, iar după ultima literă aplicația trece automat la propoziția următoare din serie. Spațiile și punctuația apar automat. Diacriticele rămân în text, iar pentru semn folosești litera de bază. Pentru litere statice identice consecutive, păstrează forma mâinii până se validează și următoarea literă sau deplasează ușor mâna după prima validare.

În fila **Quizuri**, poți parcurge seturi de câte zece litere sau o serie de propoziții prestabilite. Camera validează fiecare literă și trece automat la următoarea. Seria se reia de la început după ultimul set sau ultima propoziție. **Vezi soluția** afișează ilustrația pentru litera curentă.

Poți folosi **Alfabet**, **Propoziții** și **Quizuri** fără cont. În fila **Concurs**, creează un cont cu adresa de email și o parolă sau conectează-te la un cont existent. Apasă **FIND A MATCH** pentru a căuta un jucător disponibil cu aceeași limbă de joc. Dacă nu se formează un duel în aproximativ 7 secunde, aplicația pornește un meci cu botul Alex. În duelurile online, ambii jucători au aceeași frază, iar numărătoarea pornește când ambele camere sunt gata. Primul care termină câștigă. Duelurile întrerupte înainte de un rezultat pot fi reluate printr-o căutare nouă.

Alege un nume de afișare când creezi contul sau prima dată când intri în Concurs cu un cont mai vechi. **Clasament** afișează numele alese și rezultatele meciurilor terminate. Este ordonat după numărul de victorii, apoi după cele mai puține înfrângeri și după nume. Poți căuta după o parte a numelui și îți poți vedea poziția după ce te conectezi.

Victoriile înregistrate după introducerea monedelor acordă câte 10 monede virtuale. Meciul și recompensa sunt salvate împreună în MongoDB. Vezi recompensa după victorie și soldul în **Contul meu**.

În **Shop** (`/shop`) poți previzualiza și cumpăra skinuri pentru mâna 3D. Catalogul include finisajele **Silver**, **Gold** și **Platinum**, plus **Jade**, **Ember**, **Neon**, **Nebula** și **Prism**. O achiziție echipează automat skinul. Poți schimba oricând skinul echipat din colecție sau poți alege **Graphite**, skinul implicit. În Concurs, skinul tău apare pe mâna 3D de la intrare, lângă avatar în meci și pe ecranul cu rezultatul. Într-un duel online îl vede și celălalt jucător pe mâna ta 3D. Se transmit poziția în frază și datele profilului de joc, iar imaginile camerei rămân pe dispozitiv.

Pentru autentificarea la concurs, configurează `MONGODB_URI` în fișierul local `.env` sau în variabilele de mediu ale serverului. Aplicația folosește baza `semn_lab` implicit. Poți alege alta cu `MONGODB_DB`. Utilizatorul MongoDB are nevoie de acces la citire și scriere în această bază, inclusiv de permisiunea de a crea indexuri. Potrivirea online și salvarea ambelor rezultate dintr-un duel folosesc tranzacții MongoDB, disponibile pe Atlas și pe instanțele locale configurate ca replica set.

Concursul alege propoziții în română sau engleză din colecția MongoDB `competition_sentences`. Colecția se completează automat la prima căutare de meci. Poți face importul și cu `npm run seed:competition`, folosind baza configurată în `.env`. Pentru a scoate o propoziție din selecție, setează-i `active: false`. Meciurile păstrează textul ales la început.

În **Contul meu** (`/cont`), utilizatorii își văd datele și rezultatele și pot schimba imaginea folosită în concurs și în clasament. Pentru încărcări, setează pe server `BUCKET_NAME`, `BUCKET_REGION` și credențialele AWS. Aplicația folosește prefixul privat `avatars/`, cu permisiuni `s3:PutObject`, `s3:GetObject` și `s3:DeleteObject`. MongoDB păstrează identificatorul imaginii curente, iar aplicația afișează prin server doar avatarurile asociate în prezent unui cont.

În Safari, dacă apare **Camera este în pauză**, reactivează camera din pictograma de lângă adresă sau folosește **Repornește camera** din aplicație.

MediaPipe suprapune cele 21 de puncte ale mâinii. Aplicația verifică forma, orientarea palmei și direcția degetelor. La majoritatea literelor palma privește spre cameră, chiar dacă o ții ușor oblic. La G și H rotești mâna în lateral, iar la P și Q arăți în jos cu degetul indicat. J și Z sunt validate după traiectoria degetului. Recunoașterea depinde și de lumină și de cât de clar se văd degetele.

```sh
npm run typecheck
npm run build
npm start
```

Rulează build-ul cu serverul Next.js. Folosește HTTPS pentru accesul de pe alte dispozitive. Scripturile de dezvoltare și build copiază fișierele WebAssembly din pachetul MediaPipe, astfel încât modelul și detectorul se încarcă de pe aceeași adresă cu aplicația.

## Analitice și cookie-uri

Panoul privat este la `/analitice`. Conectează-te cu contul Semn Lab indicat de `ANALYTICS_ADMIN_EMAIL`. Contul de administrator trebuie să existe deja. În `.env` sau în configurația de găzduire, setează `SITE_OPERATOR_NAME` și `SITE_PRIVACY_EMAIL` cu numele și contactul public afișate în pagina de confidențialitate. Setează variabilele și la build, și la pornirea serverului de producție.

Pentru TikTok, folosește un link precum `https://domeniul-tau/?utm_source=tiktok&utm_campaign=video-01`. Schimbă `video-01` pentru fiecare clip sau campanie. Etichetele folosesc litere latine, cifre, cratime și liniuțe de subliniere.

Statisticile includ doar vizitele și conturile create după acceptarea analizei. Un vizitator unic reprezintă un browser recunoscut prin cookie, iar timpul este estimat cât timp fila rămâne vizibilă. MongoDB elimină automat datele de analiză după 90 de zile. Preferințele se pot schimba din subsolul paginilor publice. Paginile publice de informare sunt la `/confidentialitate` și `/termeni`.

## Surse

- [MediaPipe Hand Landmarker pentru web](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web)
- [Planșa ASL de la Cleary School For The Deaf, găzduită de CDC](https://www.cdc.gov/hearing-loss-children-guide/media/pdfs/fingerspelling.pdf)
- [Orientarea palmei la alfabetul ASL, Bill Vicars](https://www.lifeprint.com/asl101/fingerspelling/fingerspelling3.htm)
- [Ilustrații wpclipart.com din domeniul public, distribuite de Stringmash](https://stringmash.com/fingerspelling-alphabet)
- [Repere capturate cu camera pentru sign-language-cv, Jordi Encabo Bataller](https://github.com/JordiEncaboBataller/sign-language-cv)
- [Repere ASL Now, Sidney Trzepacz](https://huggingface.co/datasets/sid220/asl-now-fingerspelling)
- [Repere extrase de harshittt15 din setul ASL Alphabet al lui Akash Nagaraj](https://github.com/harshittt15/sign-language-translator)
- [Fotografii pentru calibrare și verificare, ASL Alphabet Test, Dan Rasband](https://www.kaggle.com/datasets/danrasband/asl-alphabet-test)
- [Planșă fotografică pentru calibrare, American Society for Deaf Children](https://deafchildren.org/wp-content/uploads/2019/06/ASL-Alphabet-ASDC.pdf)
- Portretele personajelor fictive din Concurs, fotografii de [Aiony Haust](https://images.unsplash.com/photo-1534528741775-53994a69daeb) și [Joseph Gonzalez](https://images.unsplash.com/photo-1500648767791-00dcc994a43e).

Modelul anatomic 3D al mâinii provine din [biblioteca Innerscene](https://www.innerscene.com/tools/library/3d-parts/posable-anatomical-right-hand-f6098b4f), bazată pe MakeHuman/MPFB și distribuită sub CC0. Pentru Semn Lab, modelul are o încheietură finisată și o animație în buclă cu pozițiile A, B și L. În homepage este redat cu materialul grafit.
