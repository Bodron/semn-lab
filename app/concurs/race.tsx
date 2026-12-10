"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraPractice, type CameraPracticeHandle, type CameraState } from "../camera";
import { useLocale } from "../localization";
import type { Locale } from "../messages";
import { SentenceSequence } from "../sentence-practice";
import { parseSentence, type Sentence } from "../sentences";
import { MatchIntro, botOpponent, preloadAvatars } from "./match-intro";
import { MatchResult, ResultSaveStatus, type SaveStatus } from "./match-result";
import { OpponentView } from "./opponent-view";
import { RaceHeader } from "./race-account";
import { createSearchRun, searchSettleDuration, type SearchRun } from "./search-timing";
import { matchEndpoint, type MatchReceipt, type MatchTicket } from "./competition";
import { PlayerAvatar, RivalAvatar } from "./player-avatar";
import { SkinPreview } from "./skin-preview";
import type { SkinId } from "../shop/skins";
import skinStyles from "./race-skin.module.css";
import { type DuelUpdate, type MatchAssignment, type Rival } from "./online";
import { onlineRequest, useDuel } from "./use-duel";
import legacySentences from "./legacy-sentences.json";

const countdownMs = 3000;
const timeFormat = {
  ro: new Intl.NumberFormat("ro", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

type Result = { winner: "player" | "opponent"; finishedAt: number };
type Match = MatchTicket & {
  locale: Locale;
  mode: "bot" | "player";
  rival: Rival;
  rivalPosition: number;
  sentence: Sentence;
  opponentSteps: number[];
  startsAt: number | null;
  position: number;
  result: Result | null;
};
type ResultSave = { status: "saved"; receipt: MatchReceipt } | { status: Exclude<SaveStatus, "saved"> };

function createMatch(ticket: MatchTicket, locale: Locale, rival: Rival = botOpponent, mode: Match["mode"] = "bot"): Match {
  const text = ticket.course?.text ?? (ticket.courseIndex === undefined
    ? undefined : legacySentences[ticket.courseIndex]?.[locale === "ro" ? 0 : 1]);
  const sentence = text && parseSentence(text);
  if (!sentence) throw new Error("Missing match sentence");
  let totalWeight = 0;
  const stepWeights = sentence.letters.map((letter, index) => {
    const slowerSign = letter === sentence.letters[index - 1] || letter === "J" || letter === "Z";
    totalWeight += .85 + Math.random() * .3 + (slowerSign ? .25 : 0);
    return totalWeight;
  });
  const opponentSteps = stepWeights.map((weight) => weight / totalWeight * ticket.opponentDuration);
  return { ...ticket, mode, rival, rivalPosition: 0, locale, sentence, opponentSteps,
    startsAt: null, position: 0, result: null };
}

function matchRequest(payload: object) {
  return fetch(matchEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  });
}

export default function Race({ name, avatarId, skin }: { name: string; avatarId?: string; skin: SkinId }) {
  const { t, locale } = useLocale();
  const camera = useRef<CameraPracticeHandle>(null);
  const search = useRef<{ id: string; controller: AbortController }>(undefined);
  const cameraLive = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const [searchRun, setSearchRun] = useState<SearchRun>();
  const [searching, setSearching] = useState(false);
  const [countdownEndsAt, setCountdownEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [backReady, setBackReady] = useState(false);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [checkingSession, setCheckingSession] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [countdownFailed, setCountdownFailed] = useState(false);
  const [countdownAttempt, setCountdownAttempt] = useState(0);
  const [resultSave, setResultSave] = useState<ResultSave>({ status: "saving" });
  const [saveAttempt, setSaveAttempt] = useState(0);
  const resultButton = useRef<HTMLButtonElement>(null);

  const id = match?.id;
  const online = match?.mode === "player";
  const startsAt = match?.startsAt ?? null;
  const position = match?.position ?? 0;
  const result = match?.result;
  const won = resultSave.status === "saved" ? resultSave.receipt.outcome === "win" : result?.winner === "player";
  const course = match?.sentence;
  const opponentDuration = match?.opponentDuration ?? 0;
  const clockTime = result?.finishedAt ?? now;
  const elapsed = startsAt === null ? 0 : Math.max(0, clockTime - startsAt);
  const started = startsAt !== null && now >= startsAt;
  const pendingStart = id !== undefined && !searching && startsAt === null;
  const matchup = online ? startsAt !== null && !started : pendingStart && cameraReady;
  const showIntro = !match || matchup || searching;
  const opponentPosition = online ? match.rivalPosition
    : startsAt === null ? 0 : match?.opponentSteps.filter((at) => startsAt + at <= clockTime).length ?? 0;
  const targetIndex = course ? Math.min(position, course.letters.length - 1) : 0;
  const letter = course?.letters[targetIndex] ?? "A";
  const targetId = `race-${id ?? 0}-${targetIndex}`;
  const time = `${timeFormat[locale].format(elapsed / 1000)} s`;

  useEffect(() => preloadAvatars(avatarId), [avatarId]);

  const revealBack = useCallback(() => {
    setBackReady(true);
  }, []);

  const stopMatchCamera = useCallback(() => {
    cameraLive.current = false;
    camera.current?.close();
  }, []);

  const cancelSearch = useCallback(() => {
    const active = search.current;
    if (!active) return;
    search.current = undefined;
    active.controller.abort();
    void onlineRequest({ action: "cancel", id: active.id }).catch(() => undefined);
    stopMatchCamera();
    setSearching(false);
    setCheckingSession(false);
    setSearchRun(undefined);
  }, [stopMatchCamera]);

  useEffect(() => () => {
    const active = search.current;
    if (!active) return;
    active.controller.abort();
    void onlineRequest({ action: "cancel", id: active.id }).catch(() => undefined);
  }, []);

  const onlineUnavailable = useCallback(() => {
    stopMatchCamera();
    setMatch(null);
    setSearchRun(undefined);
    setInterrupted(true);
  }, [stopMatchCamera]);

  const applyDuel = useCallback((update: DuelUpdate, localStart: number | null) => {
    if (update.cancelled) {
      onlineUnavailable();
      return;
    }

    if (update.result) setResultSave({ status: "saved", receipt: update.result });
    setNow(performance.now());
    setMatch((current) => {
      if (!current || current.mode !== "player") return current;
      const start = current.startsAt ?? localStart;
      return {
        ...current,
        startsAt: start,
        position: Math.max(current.position, update.position),
        rivalPosition: update.rivalPosition,
        result: update.result && start !== null ? {
          winner: update.result.outcome === "win" ? "player" : "opponent",
          finishedAt: start + update.result.elapsedMs,
        } : null,
      };
    });
  }, [onlineUnavailable]);

  useDuel(online && !result ? id : undefined, cameraReady, position, applyDuel, onlineUnavailable);

  useEffect(() => {
    if (!matchup || online) {
      setCountdownEndsAt(null);
      return;
    }
    setCountdownFailed(false);
    setCountdownEndsAt(performance.now() + countdownMs);
    let active = true;
    const timer = window.setTimeout(async () => {
      const status = await matchRequest({ action: "start", id }).then((reply) => reply.status).catch(() => 0);
      if (!active) return;
      if (status === 401) {
        window.location.reload();
        return;
      }
      if (status === 404) {
        stopMatchCamera();
        setMatch(null);
        setStartFailed(true);
        return;
      }
      if (status !== 204) {
        setCountdownFailed(true);
        return;
      }

      const startTime = performance.now();
      setNow(startTime);
      setMatch((current) => current?.id === id && current?.startsAt === null
        ? { ...current, startsAt: startTime } : current);
    }, countdownMs);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [matchup, id, countdownAttempt, online, stopMatchCamera]);

  useEffect(() => {
    if (online || !result || startsAt === null) return;
    let active = true;
    const elapsedMs = result.winner === "player" ? Math.floor(result.finishedAt - startsAt) : opponentDuration;
    void matchRequest({ action: "finish", id, position, elapsedMs })
      .then(async (reply): Promise<ResultSave> => {
        if (!reply.ok) return { status: "failed" };
        const receipt: MatchReceipt = await reply.json();
        return { status: "saved", receipt };
      })
      .catch((): ResultSave => ({ status: "failed" }))
      .then((saved) => { if (active) setResultSave(saved); });
    return () => { active = false; };
  }, [id, opponentDuration, position, result, saveAttempt, startsAt, online]);

  useEffect(() => {
    if (startsAt === null || result) return;
    const opponentFinishesAt = startsAt + opponentDuration;
    const timer = window.setInterval(() => {
      const time = performance.now();
      setNow(time);
      if (!online && time >= opponentFinishesAt) {
        setMatch((current) => current && current.id === id && current.startsAt === startsAt && !current.result
          ? { ...current, result: { winner: "opponent", finishedAt: opponentFinishesAt } }
          : current);
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [startsAt, id, result, opponentDuration, online]);

  const updateCamera = useCallback((state: CameraState) => {
    cameraLive.current = state === "live";
    setCameraReady(cameraLive.current);
  }, []);

  const confirmSign = useCallback((confirmedId: string, confirmedLetter: string) => {
    if (!started || confirmedId !== targetId || confirmedLetter !== letter) return;
    const time = performance.now();
    setMatch((current) => {
      if (!current || current.id !== id || current.position !== position ||
          current.startsAt === null || current.result || time < current.startsAt) return current;
      if (current.mode === "player") {
        return { ...current, position: Math.min(current.position + 1, current.sentence.letters.length) };
      }
      const opponentFinishesAt = current.startsAt + current.opponentDuration;
      if (time >= opponentFinishesAt) return { ...current, result: { winner: "opponent", finishedAt: opponentFinishesAt } };

      const next = current.position + 1;
      return { ...current, position: next, result: next === current.sentence.letters.length
        ? { winner: "player", finishedAt: time }
        : null };
    });
  }, [started, targetId, letter, id, position]);

  async function findMatch() {
    if (search.current || (match && (!result || resultSave.status !== "saved"))) return;
    const searchId = crypto.randomUUID();
    const controller = new AbortController();
    search.current = { id: searchId, controller };
    const time = performance.now();
    const run = createSearchRun(time);
    const previous = match?.locale === locale ? match.course?.id ?? match.courseIndex : undefined;
    setCheckingSession(true);
    setStartFailed(false);
    setInterrupted(false);
    setNow(time);
    setSearchRun(run);
    setMatch(null);
    setCountdownFailed(false);
    setResultSave({ status: "saving" });
    setResultDismissed(true);
    setSearching(true);
    camera.current?.open();

    try {
      let action = "find";
      let failures = 0;
      while (!controller.signal.aborted) {
        const reply = await onlineRequest({ action, id: searchId, locale, previous, ready: cameraLive.current },
          controller.signal).catch(() => null);
        if (controller.signal.aborted) return;
        if (reply?.status === 401 || reply?.status === 403) {
          window.location.reload();
          return;
        }
        if (reply?.ok) {
          const assignment: MatchAssignment = await reply.json();
          if (controller.signal.aborted) return;
          if (assignment.kind !== "waiting") {
            const settleDelay = run.settleAt + searchSettleDuration - (performance.now() - time);
            if (settleDelay > 0) await new Promise((resolve) => window.setTimeout(resolve, settleDelay));
            if (controller.signal.aborted) return;
            setMatch(assignment.kind === "bot" ? createMatch(assignment.ticket, locale)
              : createMatch({ ...assignment.ticket, opponentDuration: 0 }, assignment.ticket.locale,
                assignment.ticket.rival, "player"));
            setResultDismissed(false);
            revealBack();
            return;
          }
          action = "search";
          failures = 0;
        } else if (++failures >= 5 || reply?.status === 409) {
          stopMatchCamera();
          setStartFailed(true);
          setSearchRun(undefined);
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }
    } catch {
      if (!controller.signal.aborted) {
        stopMatchCamera();
        setStartFailed(true);
        setSearchRun(undefined);
      }
    } finally {
      if (!controller.signal.aborted) {
        search.current = undefined;
        setCheckingSession(false);
        setSearching(false);
      }
    }
  }

  function retrySave() {
    setResultSave({ status: "saving" });
    setSaveAttempt((attempt) => attempt + 1);
  }

  return (
    <div className="practice-viewport race-viewport" data-intro={showIntro}>
      <RaceHeader ready={backReady} signedIn />
      <main className="sign-race-main">
        {showIntro && <section className="home-hero sign-race-intro-layer" aria-labelledby="race-title">
          <h1 className="hero-title" id="race-title" lang="en">Speed Signing</h1>
          <MatchIntro searching={searching} searchRun={searchRun} matchup={matchup} playerName={name} avatarId={avatarId} skin={skin}
            rival={match?.rival} countdownEndsAt={online ? startsAt : countdownEndsAt} onFind={findMatch}
            onCancelSearch={cancelSearch} onIntroComplete={revealBack} checkingSession={checkingSession}
            startFailed={startFailed} interrupted={interrupted}
            countdownFailed={countdownFailed} onRetryCountdown={() => {
              setCountdownFailed(false);
              setCountdownAttempt((attempt) => attempt + 1);
            }} />
        </section>}
        <div className="workspace viewport-workspace sign-race-workspace" hidden={!match && !searching}
          data-covered={showIntro} data-live={started && cameraReady && !result} inert={showIntro}>
          {match && <div className="sign-race-header">
            <div className="sign-race-board">
              <div className="sign-race-lane">
                <div className={skinStyles.player}>
                  <PlayerAvatar name={name} avatarId={avatarId} size={64} />
                  {started && skin !== "graphite" && <SkinPreview skin={skin} className={skinStyles.equipped} />}
                </div>
                <div className="sign-race-progress">
                  <label htmlFor="player-progress" title={name}>{name}</label>
                  <progress id="player-progress" max={match.sentence.letters.length} value={position} />
                </div>
              </div>
              <strong className="sign-race-time" role="timer">{time}</strong>
              <div className="sign-race-lane sign-race-opponent">
                <RivalAvatar rival={match.rival} size={64} />
                <div className="sign-race-progress">
                  <label htmlFor="opponent-progress" title={match.rival.name}>{match.rival.name}{online ? "" : ` · ${t("race.bot")}`}</label>
                  <progress id="opponent-progress" max={match.sentence.letters.length} value={opponentPosition} />
                </div>
              </div>
            </div>
            {started && <SentenceSequence sentence={match.sentence} position={position} lang={match.locale} showStatus={false} />}
          </div>}
          <div className="lesson-grid">
            <CameraPractice ref={camera} targetId={targetId} letter={letter}
              finished={result?.winner === "player" || Boolean(online && course && position === course.letters.length)}
              enabled={started && !result && Boolean(course && position < course.letters.length)} fastValidation onCorrect={confirmSign}
              onStateChange={updateCamera} />
            {match && <section className="lesson-card" aria-label={t("race.opponent")}>
              <div className="practice-media quiz-question">
                {result ? <div className="sign-race-result">
                  <p>{won ? t("race.win") : t("race.lose")}</p>
                  {resultDismissed && <ResultSaveStatus status={resultSave.status} onRetry={retrySave}
                    coinsAwarded={resultSave.status === "saved" ? resultSave.receipt.coinsAwarded : 0} />}
                  <button ref={resultButton} className="secondary-button" type="button"
                    onClick={() => setResultDismissed(false)}>{t("race.seeResult")}</button>
                </div> : started
                  ? <OpponentView rival={match.rival}
                    letter={match.sentence.letters[Math.min(opponentPosition, match.sentence.letters.length - 1)]} step={opponentPosition} />
                  : !showIntro && <p className="sign-race-waiting" role="status">{t("race.waiting")}</p>}
              </div>
            </section>}
          </div>
        </div>
      </main>
      {match && result && !resultDismissed && <MatchResult won={won} skin={skin}
        time={time} position={position} total={match.sentence.letters.length} onFind={findMatch}
        checkingSession={checkingSession} startFailed={startFailed} saveStatus={resultSave.status} onRetrySave={retrySave}
        coinsAwarded={resultSave.status === "saved" ? resultSave.receipt.coinsAwarded : 0}
        onDismiss={() => {
          setResultDismissed(true);
          resultButton.current?.focus();
        }} />}
    </div>
  );
}
