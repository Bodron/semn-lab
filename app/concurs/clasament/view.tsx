"use client";

import Link from "next/link";
import { useLocale } from "../../localization";
import { RaceHeader } from "../race-account";
import { nameMaxLength, type LeaderboardEntry } from "../competition";
import { PlayerAvatar } from "../player-avatar";
import styles from "./view.module.css";

const path = "/concurs/clasament";

export function Leaderboard({ board, query, page, signedIn }: {
  board: { rows: LeaderboardEntry[]; personal: LeaderboardEntry | null; pages: number } | null;
  query: string; page: number; signedIn: boolean;
}) {
  const { locale, t } = useLocale();
  const number = new Intl.NumberFormat(locale);

  function pageLink(index: number) {
    const params = new URLSearchParams({ pagina: String(index) });
    if (query) params.set("q", query);
    return `${path}?${params}`;
  }

  return <div className="practice-viewport">
    <RaceHeader ready signedIn={signedIn} page="leaderboard" />
    <main className={styles.layout}>
      <header className={styles.title}>
        <h1>{t("ranking.title")}</h1>
        <p>{t("ranking.order")}</p>
      </header>
      {board && signedIn && <section className={styles.personal} aria-labelledby="leaderboard-personal-title">
        <h2 id="leaderboard-personal-title">{t("ranking.personal")}</h2>
        {board.personal ? <dl>
          <div><dt>{t("ranking.position")}</dt><dd>#{number.format(board.personal.rank)}</dd></div>
          <div><dt>{t("ranking.wins")}</dt><dd>{number.format(board.personal.wins)}</dd></div>
          <div><dt>{t("ranking.losses")}</dt><dd>{number.format(board.personal.losses)}</dd></div>
          <div><dt>{t("ranking.matches")}</dt><dd>{number.format(board.personal.wins + board.personal.losses)}</dd></div>
        </dl> : <p>{t("ranking.playFirst")}</p>}
      </section>}
      <section className={styles.results}>
        <form className={styles.search} action={path} method="get" role="search">
          <label htmlFor="leaderboard-query">{t("ranking.search")}</label>
          <div>
            <input id="leaderboard-query" name="q" type="search" defaultValue={query} maxLength={nameMaxLength} />
            <button type="submit" className="primary-button">{t("ranking.submit")}</button>
            {query && <Link className={styles.textAction} href={path}>{t("ranking.clear")}</Link>}
          </div>
        </form>
        {!board ? <p role="status">{t("ranking.unavailable")}</p>
          : board.rows.length === 0 ? <p role="status">{t(query ? "ranking.noMatches" : "ranking.empty")}</p>
          : <table aria-label={t("ranking.title")}>
            <thead><tr>
              <th scope="col">#</th>
              <th scope="col">{t("ranking.player")}</th>
              <th scope="col" aria-label={t("ranking.wins")}><abbr title={t("ranking.wins")}>W</abbr></th>
              <th scope="col" aria-label={t("ranking.losses")}><abbr title={t("ranking.losses")}>L</abbr></th>
              <th scope="col">{t("ranking.matches")}</th>
            </tr></thead>
            <tbody>{board.rows.map(({ rank, name, wins, losses, isYou, avatarId }) => <tr key={rank}>
              <td>{number.format(rank)}</td>
              <th scope="row">
                <div className={styles.player}>
                  <PlayerAvatar name={name} avatarId={avatarId} size={34} />
                  <span>{name}{isYou && <span className={styles.you}> · {t("race.you")}</span>}</span>
                </div>
              </th>
              <td>{number.format(wins)}</td><td>{number.format(losses)}</td><td>{number.format(wins + losses)}</td>
            </tr>)}</tbody>
          </table>}
        {board && board.pages > 1 && <nav className={styles.pages} aria-label={t("ranking.pagination")}>
          {page > 1 && <Link className={styles.textAction} href={pageLink(page - 1)}>{t("ranking.previous")}</Link>}
          <span>{t("ranking.page", { page, pages: board.pages })}</span>
          {page < board.pages && <Link className={styles.textAction} href={pageLink(page + 1)}>{t("ranking.next")}</Link>}
        </nav>}
      </section>
    </main>
  </div>;
}
