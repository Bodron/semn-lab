"use client";

import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { HandViewport } from "../hand-viewport";
import { useLocale } from "../localization";
import { PlayerAvatar, RivalAvatar, playerAvatarSource } from "./player-avatar";
import type { SkinId } from "../shop/skins";
import type { SearchRun } from "./search-timing";
import type { Rival } from "./online";

export const botOpponent = { name: "Alex", portrait: "/concurs/dorian.jpg", skin: "graphite" } as const;

export function MatchIntro({ searching, searchRun, matchup, playerName, avatarId, skin, rival, countdownEndsAt, onFind,
  onCancelSearch, onIntroComplete, checkingSession, startFailed, interrupted, countdownFailed, onRetryCountdown }: {
  searching: boolean;
  searchRun?: SearchRun;
  matchup: boolean;
  playerName: string;
  avatarId?: string;
  skin: SkinId;
  rival?: Rival;
  countdownEndsAt: number | null;
  onFind: () => void;
  onCancelSearch: () => void;
  onIntroComplete: () => void;
  checkingSession: boolean;
  startFailed: boolean;
  interrupted: boolean;
  countdownFailed: boolean;
  onRetryCountdown: () => void;
}) {
  const { t } = useLocale();
  preload("/asl/hand-alphabet.glb", { as: "fetch", crossOrigin: "anonymous" });

  return <>
    <div className="race-intro-art">
      <HandViewport className="hero-hand race-pointing-hand" pose="point" searchRun={searchRun}
        onIntroComplete={onIntroComplete} skin={skin} />
      {matchup && rival && <MatchPlayers playerName={playerName} avatarId={avatarId} rival={rival} />}
    </div>
    {(searching || matchup) && <p className="race-search-status" role="status">
      {matchup ? t("race.found") : t("race.searching")}
    </p>}
    <div className="hero-actions">
      {matchup ? countdownFailed ? <div className="race-find-controls">
        <p role="alert">{t("race.startUnavailable")}</p>
        <button className="hero-action hero-action-primary" type="button" onClick={onRetryCountdown}>
          {t("camera.retry")}
        </button>
      </div> : <MatchCountdown endsAt={countdownEndsAt} />
        : searching ? searchRun && <div className="race-find-controls">
          <SearchClock startedAt={searchRun.startedAt} />
          <button type="button" className="hero-action hero-action-secondary" onClick={onCancelSearch}>{t("camera.cancel")}</button>
        </div>
        : <div className="race-find-controls">
          {(startFailed || interrupted) && <p role="alert">{t(interrupted ? "race.interrupted" : "race.startUnavailable")}</p>}
          <button className="hero-action hero-action-primary race-find-button" type="button" lang="en"
            disabled={checkingSession} onClick={onFind}>FIND A MATCH</button>
        </div>}
    </div>
  </>;
}

function SearchClock({ startedAt }: { startedAt: number }) {
  const { t } = useLocale();
  const [tenths, setTenths] = useState(0);

  useEffect(() => {
    const tick = () => setTenths(Math.max(0, Math.floor((performance.now() - startedAt) / 100)));
    tick();
    const interval = window.setInterval(tick, 50);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  const seconds = String(Math.floor(tenths / 10)).padStart(2, "0");
  return <span className="race-search-clock" role="timer" aria-label={t("race.searchTime")}>{seconds}.{tenths % 10}</span>;
}

function MatchCountdown({ endsAt }: { endsAt: number | null }) {
  const { t } = useLocale();
  const [seconds, setSeconds] = useState(3);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => setSeconds(Math.max(1, Math.ceil((endsAt - performance.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 50);
    return () => window.clearInterval(interval);
  }, [endsAt]);

  return <span className="race-countdown" role="timer" aria-live="polite" aria-label={t("race.countdown")}>
    <span key={seconds}>{seconds}</span>
  </span>;
}

function MatchPlayers({ playerName, avatarId, rival }: { playerName: string; avatarId?: string; rival: Rival }) {
  const { t } = useLocale();
  return <section className="race-players" aria-label={t("race.players")}>
    <figure className="race-avatar" aria-label={t("race.you")}>
      <PlayerAvatar name={playerName} avatarId={avatarId} size={480} />
      <figcaption><strong>{playerName}</strong></figcaption>
    </figure>
    <figure className="race-avatar" aria-label={t("race.opponent")}>
      <RivalAvatar rival={rival} size={480} />
      <figcaption><strong>{rival.name}{rival.portrait ? ` · ${t("race.bot")}` : ""}</strong></figcaption>
    </figure>
  </section>;
}

export function preloadAvatars(avatarId?: string) {
  for (const portrait of [playerAvatarSource(avatarId), botOpponent.portrait]) {
    if (portrait) new window.Image().src = portrait;
  }
}
