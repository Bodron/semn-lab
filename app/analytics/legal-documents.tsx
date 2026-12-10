"use client";

import Link from "next/link";
import { LanguageToggle, useLocale } from "../localization";
import { retentionDays } from "./model";

type Operator = { name: string; email: string } | null;
type Section = { title: string; body: string };

const privacy = {
  ro: [
    { title: "Cont și concurs", body: "Folosim adresa de email și un hash al parolei pentru a crea contul și a permite accesul la concurs. Păstrăm și data acceptării termenilor și versiunea acceptată. Prelucrarea este necesară pentru a furniza funcționalitatea de cont pe care o soliciți. Datele contului sunt păstrate cât timp contul rămâne activ. Poți solicita închiderea contului la adresa de contact de pe această pagină." },
    { title: "Clasamentul public", body: "Când participi la concurs, păstrăm în cont rezultatele meciurilor terminate pentru a calcula poziția în clasament. Clasamentul afișează numele sau pseudonimul ales, poziția, victoriile și înfrângerile. Adresa de email rămâne privată. Poți solicita ștergerea rezultatelor la adresa de contact." },
    { title: "Imaginea de profil", body: "Dacă alegi să încarci o imagine de profil, o folosim pentru a o afișa în concurs și în clasamentul public. Imaginea este stocată în Amazon S3. Poți schimba imaginea sau reveni la avatarul implicit din pagina Contul meu." },
    { title: "Analiza traficului", body: `Cu acordul tău, înregistrăm un identificator aleatoriu de browser, vizitele și paginile vizitate, durata estimată cât pagina este vizibilă, sursa sau eticheta campaniei, precum și dacă a existat o autentificare sau o creare de cont. Acordul este temeiul acestei prelucrări. Rapoartele sunt agregate. Înregistrările de analiză nu includ adresa ta de email, parola, imagini din cameră, adresa IP sau adresa completă a paginii de proveniență și sunt păstrate până la ${retentionDays} de zile.` },
    { title: "Camera și progresul", body: "Camera este folosită cu permisiunea dată în browser. Imaginile sunt procesate pe dispozitiv pentru recunoașterea semnelor. Progresul la exerciții și limba preferată sunt salvate local în browser." },
    { title: "Cine poate accesa datele", body: "Operatorul poate accesa rapoartele agregate. Furnizorul de găzduire și MongoDB Atlas pot prelucra datele pentru funcționarea serviciului. Detaliile despre locul prelucrării și eventualele garanții aplicabile transferurilor pot fi solicitate la adresa de contact." },
    { title: "Alegerile și drepturile tale", body: "Poți modifica oricând acordul prin Preferințe cookie, în subsolul paginii. Retragerea oprește colectarea ulterioară și șterge identificatorul de analiză din browser. Datele înregistrate anterior expiră conform perioadei indicate. Poți solicita accesul, rectificarea, ștergerea, restricționarea, opoziția sau portabilitatea datelor, după caz, și poți depune o plângere la ANSPDCP." },
  ],
  en: [
    { title: "Accounts and competition", body: "We use your email address and a password hash to create your account and give you access to the competition. We also keep when you accepted the terms and which version you accepted. We process this data to provide the account features you request. We keep account data while your account remains active. You can request account closure using the contact on this page." },
    { title: "Public leaderboard", body: "When you enter the competition, we keep completed match results with your account to calculate your rank. The leaderboard displays your chosen name or nickname, rank, wins and losses. Your email address stays private. You can request deletion of your results using the contact on this page." },
    { title: "Profile picture", body: "If you upload a profile picture, we use it to display your avatar in the competition and on the public leaderboard. The picture is stored in Amazon S3. You can change your picture or restore the default avatar from My account." },
    { title: "Traffic analytics", body: `With your consent, we record a random browser identifier, visits and pages viewed, estimated time on visible pages, the traffic source or campaign tag, and whether a sign-in or account creation took place. Consent is the basis for this processing. Reports are aggregated. Analytics records do not contain your email address, password, camera images, IP address or the full referring URL. We keep those records for up to ${retentionDays} days.` },
    { title: "Camera and progress", body: "We use the camera with the permission you grant in your browser. Images are processed on your device for sign recognition. Practice progress and language preferences are saved locally in your browser." },
    { title: "Who can access your data", body: "The operator can access aggregated reports. The hosting provider and MongoDB Atlas may process data to run the service. You can request details about where processing takes place and about any safeguards that apply to transfers." },
    { title: "Your choices and rights", body: "You can change your consent at any time using Cookie preferences in the footer. Withdrawal stops future collection and removes the analytics identifier from your browser. Previously recorded data expires after the period described here. You can request access, rectification, erasure, restriction, objection or data portability as applicable and lodge a complaint with ANSPDCP, the Romanian data protection authority." },
  ],
} satisfies Record<"ro" | "en", Section[]>;

const terms = {
  ro: [
    { title: "Folosirea Semn Lab", body: "Semn Lab oferă exerciții pentru alfabetul manual american (ASL) și o competiție bazată pe semnarea unor propoziții. Poți folosi exercițiile fără cont. Pentru concurs ai nevoie de un cont." },
    { title: "Rezultatele concursului", body: "Clasamentul public afișează numele ales și rezultatele meciurilor terminate cu alți jucători sau cu botul. Într-un duel online, adversarul îți vede numele de afișare, avatarul, skinul și progresul în frază. Alege un pseudonim dacă vrei să păstrezi numele real privat." },
    { title: "Contul tău", body: "Folosește o adresă de email pe care o controlezi și păstrează parola confidențială. Folosește serviciul astfel încât să respecți conturile și datele altor persoane și să nu împiedici funcționarea aplicației." },
    { title: "Exercițiile la cameră", body: "Exercițiile asistate de cameră necesită permisiunea din browser. Recunoașterea automată poate varia în funcție de lumină, poziția mâinii și dispozitiv. Poți folosi opțiunile browserului pentru a retrage accesul la cameră." },
  ],
  en: [
    { title: "Using Semn Lab", body: "Semn Lab offers practice exercises for the American Sign Language (ASL) manual alphabet and a sentence-signing competition. You can practise without an account. You need an account to enter the competition." },
    { title: "Competition results", body: "The public leaderboard shows your chosen name and the results of completed matches against other players or the bot. In an online duel, your opponent sees your display name, avatar, skin and progress through the sentence. Choose a nickname if you prefer to keep your real name private." },
    { title: "Your account", body: "Use an email address you control and keep your password confidential. When using the service, respect other people's accounts and data and avoid disrupting the application." },
    { title: "Camera-assisted exercises", body: "Camera-assisted exercises require browser permission. Automatic recognition may vary with lighting, hand position and device. You can withdraw camera access in your browser settings." },
  ],
} satisfies Record<"ro" | "en", Section[]>;

export function LegalDocument({ operator, kind }: { operator: Operator; kind: "privacy" | "terms" }) {
  const { t, locale } = useLocale();
  const isPrivacy = kind === "privacy";
  const ro = locale === "ro";

  return <main className="legal-document">
    <div className="legal-navigation">
      <Link href="/">{ro ? "Înapoi la Semn Lab" : "Back to Semn Lab"}</Link>
      <LanguageToggle />
    </div>
    <h1>{t(isPrivacy ? "privacy.link" : "privacy.terms")}</h1>
    {operator && <p>Operator {operator.name} · <a href={`mailto:${operator.email}`}>{operator.email}</a></p>}
    {(isPrivacy ? privacy : terms)[locale].map(({ title, body }) => <section key={title}>
      <h2>{title}</h2><p>{body}</p>
    </section>)}
    {isPrivacy ? <section>
      <h2>{ro ? "Cookie-uri și stocare în browser" : "Cookies and browser storage"}</h2>
      <dl>
        <dt>{ro ? "Sesiunea de autentificare" : "Sign-in session"}</dt>
        <dd>{ro ? "Cookie necesar pentru cont, valabil 7 zile." : "An essential account cookie that lasts 7 days."}</dd>
        <dt>{ro ? "Preferințe cookie" : "Cookie preferences"}</dt>
        <dd>{ro ? "Salvăm alegerea ta timp de 180 de zile, inclusiv dacă refuzi analiza." : "We remember your choice for 180 days, including if you reject analytics."}</dd>
        <dt>{ro ? "Identificator de analiză și vizită" : "Analytics identifier and visit"}</dt>
        <dd>{ro ? `Numai cu acord. Cookie-ul browserului expiră după ${retentionDays} de zile, iar vizita curentă este salvată în stocarea filei.`
          : `With consent only. The browser cookie expires after ${retentionDays} days, and the current visit is stored in the tab.`}</dd>
      </dl>
      <p><a href="https://www.dataprotection.ro/">{ro ? "Autoritatea română pentru protecția datelor" : "Romanian data protection authority"}</a></p>
    </section> : <p><Link href="/confidentialitate">{t("privacy.link")}</Link></p>}
  </main>;
}
