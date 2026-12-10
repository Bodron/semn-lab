"use client";

import { ArrowRight, Coins } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useLocale } from "../localization";
import { SkinPreview } from "./skin-preview";
import type { SkinId } from "../shop/skins";

export type SaveStatus = "saving" | "saved" | "failed";

export function MatchResult({ won, skin, time, position, total, onFind, onDismiss, checkingSession, startFailed,
  saveStatus, coinsAwarded, onRetrySave }: {
  won: boolean;
  skin: SkinId;
  time: string;
  position: number;
  total: number;
  onFind: () => void;
  onDismiss: () => void;
  checkingSession: boolean;
  startFailed: boolean;
  saveStatus: SaveStatus;
  coinsAwarded: number;
  onRetrySave: () => void;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    title.current?.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  function dismiss() {
    dialog.current?.close();
    onDismiss();
  }

  return <dialog ref={dialog} className="race-result-dialog" data-won={won}
    aria-labelledby="race-result-title" aria-describedby="race-result-stats"
    onCancel={(event) => { event.preventDefault(); dismiss(); }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const { top, right, bottom, left } = event.currentTarget.getBoundingClientRect();
      const { clientX, clientY } = event;
      if (clientX < left || clientX > right || clientY < top || clientY > bottom) dismiss();
    }}>
    <div className="race-result-art" aria-hidden="true">
      <SkinPreview skin={skin} sign={won ? "V" : "L"} animation="result" className="race-result-gesture" />
    </div>
    <div className="race-result-copy">
      <h2 ref={title} tabIndex={-1} id="race-result-title">{won ? t("race.win") : t("race.lose")}</h2>
      <p id="race-result-stats">{time}<span aria-hidden="true">·</span>{t("race.letterCount", { position, total })}</p>
      <ResultSaveStatus status={saveStatus} coinsAwarded={coinsAwarded} onRetry={onRetrySave}
        linkClassName="hero-action hero-action-primary race-result-action" />
      {startFailed && <p role="alert">{t("race.startUnavailable")}</p>}
      <button className="hero-action hero-action-primary race-result-action" type="button" lang="en"
        disabled={checkingSession || saveStatus !== "saved"} onClick={onFind}>
        FIND A MATCH <ArrowRight size={18} aria-hidden="true" />
      </button>
    </div>
  </dialog>;
}

export function ResultSaveStatus({ status, coinsAwarded, onRetry, linkClassName = "secondary-button" }: {
  status: SaveStatus; coinsAwarded: number; onRetry: () => void; linkClassName?: string;
}) {
  const { t, locale } = useLocale();
  if (status === "saved") return <>
    {coinsAwarded > 0 && <p className="race-coin-reward" role="status">
      <Coins size={18} aria-hidden="true" />{t("coins.reward", { amount: new Intl.NumberFormat(locale).format(coinsAwarded) })}
    </p>}
    <Link className={linkClassName} href="/concurs/clasament">{t("ranking.view")}</Link>
  </>;
  if (status === "saving") return <p role="status">{t("race.savingResult")}</p>;
  return <>
    <p role="alert">{t("race.saveUnavailable")}</p>
    <button className="secondary-button" type="button" onClick={onRetry}>{t("camera.retry")}</button>
  </>;
}
