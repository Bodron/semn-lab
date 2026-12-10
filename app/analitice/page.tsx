import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { analyticsEnabled, isAnalyticsAdmin } from "../analytics/config.server";
import { analyticsSummary } from "../analytics/data.server";
import { competitionCookie, competitionSessionUser } from "../concurs/auth.server";
import { AccountForm } from "../concurs/race-account";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const periods = [7, 30, 90] as const;
const number = new Intl.NumberFormat("ro-RO");
const shortDate = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", timeZone: "UTC" });
const sourceNames: Record<string, string> = {
  tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", facebook: "Facebook",
  google: "Google", direct: "Direct sau fără sursă", other: "Alte surse",
};
const pageNames = { home: "Acasă", practice: "Exerciții", competition: "Concurs" };
const formatDate = (date: string) => shortDate.format(new Date(date));

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ zile?: string }> }) {
  const token = (await cookies()).get(competitionCookie)?.value;
  const user = await competitionSessionUser(token).catch(() => null);
  if (!isAnalyticsAdmin(user)) {
    return <main className="analytics-access">
      <section className="card race-auth-card">
        <h1>Analitice Semn Lab</h1>
        <p>{user ? "Contul conectat nu are acces la acest panou." : "Conectează-te cu contul de administrator."}</p>
        {!user && <AccountForm loginOnly />}
        <Link href={user ? "/concurs" : "/"}>{user ? "Mergi la concurs pentru a schimba contul" : "Înapoi la Semn Lab"}</Link>
      </section>
    </main>;
  }

  const { zile } = await searchParams;
  const days = periods.find((period) => String(period) === zile) ?? 30;
  const summary = analyticsEnabled() ? await analyticsSummary(days).catch(() => null) : null;
  const tiktok = summary?.sources.find(({ _id }) => _id === "tiktok");
  const peak = Math.max(1, ...(summary?.daily.map(({ visits }) => visits) ?? []));
  const seconds = summary?.averageVisibleSeconds ?? 0;
  const average = seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} s`;

  return <main className="analytics-dashboard">
    <header className="analytics-heading">
      <div>
        <Link href="/">Înapoi la Semn Lab</Link>
        <h1>Analitice Semn Lab</h1>
        <p>Traficul cu acord pentru analiză. Datele sunt afișate în ora României.</p>
      </div>
      <nav aria-label="Perioada raportului">
        {periods.map((period) => <Link className="secondary-button" key={period}
          aria-current={period === days ? "page" : undefined} href={`/analitice?zile=${period}`}>{period} zile</Link>)}
      </nav>
    </header>
    {!summary ? <p role="status">{analyticsEnabled()
      ? "Statisticile sunt momentan indisponibile."
      : "Analiza se activează după configurarea datelor publice de contact."}</p> : <>
      <dl className="analytics-metrics">
        {([
          ["Vizitatori unici", summary.visitors], ["Vizite", summary.visits], ["Timp vizibil mediu pe vizită", average],
          ["Vizite fără autentificare", summary.visits - summary.signedIn], ["Vizite cu autentificare", summary.signedIn],
          ["Conturi create cu acord", summary.registrations], ["Vizite din TikTok", tiktok?.visits ?? 0],
          ["Vizitatori unici din TikTok", tiktok?.visitors ?? 0], ["Conturi atribuite TikTok", summary.tiktokRegistrations],
        ] as const).map(([label, value]) => <div className="card" key={label}>
          <dt>{label}</dt><dd>{typeof value === "number" ? number.format(value) : value}</dd>
        </div>)}
      </dl>
      <section className="card analytics-panel" aria-labelledby="analytics-trend-title">
        <h2 id="analytics-trend-title">Vizite pe zi</h2>
        <div className="analytics-chart" aria-hidden="true">
          {summary.daily.map(({ date, visits }) =>
            <span key={date} style={{ height: `${visits / peak * 100}%` }}
              title={`${formatDate(date)} · ${number.format(visits)} vizite`} />)}
        </div>
        <div className="analytics-axis" aria-hidden="true">
          <span>{formatDate(summary.daily[0].date)}</span><span>{formatDate(summary.daily[days - 1].date)}</span>
        </div>
        <details>
          <summary>Valori pe zile</summary>
          <table><thead><tr><th>Zi</th><th>Vizite</th></tr></thead>
            <tbody>{summary.daily.map(({ date, visits }) => <tr key={date}><th scope="row">{formatDate(date)}</th>
              <td>{number.format(visits)}</td></tr>)}</tbody>
          </table>
        </details>
      </section>
      <div className="analytics-breakdown">
        <section className="card analytics-panel">
          <h2>Surse de trafic</h2>
          {summary.sources.length ? <CountTable label="Sursă" rows={summary.sources} names={sourceNames} />
            : <p>Nu sunt vizite în perioada selectată.</p>}
        </section>
        <section className="card analytics-panel">
          <h2>Campanii TikTok</h2>
          {summary.tiktokCampaigns.length ? <CountTable label="Campanie" rows={summary.tiktokCampaigns} />
            : <p>Campaniile apar aici când vizitatorii ajung prin linkuri etichetate și acceptă analiza.</p>}
          <p>Link pentru un videoclip <code>/?utm_source=tiktok&amp;utm_campaign=video-01</code></p>
        </section>
        <section className="card analytics-panel">
          <h2>Pagini vizitate</h2>
          <table><thead><tr><th>Pagină</th><th>Afișări</th></tr></thead>
            <tbody>{summary.pages.map(({ page, views }) =>
              <tr key={page}><th scope="row">{pageNames[page]}</th><td>{number.format(views)}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
      <p className="analytics-note">Un vizitator unic reprezintă un browser recunoscut prin cookie. O vizită nouă începe într-o filă nouă sau după 30 de minute de inactivitate. Timpul este estimat din perioadele în care pagina rămâne vizibilă.</p>
    </>}
  </main>;
}

function CountTable({ label, rows, names }: {
  label: string;
  rows: { _id: string; visits: number; visitors: number }[];
  names?: Record<string, string>;
}) {
  return <table>
    <thead><tr><th>{label}</th><th>Vizite</th><th>Vizitatori</th></tr></thead>
    <tbody>{rows.map(({ _id, visits, visitors }) => <tr key={_id}>
      <th scope="row">{names?.[_id] ?? _id}</th><td>{number.format(visits)}</td><td>{number.format(visitors)}</td>
    </tr>)}</tbody>
  </table>;
}
