"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Coins, ShoppingBag, Trophy } from "lucide-react";
import { AccountForm, RaceHeader } from "../concurs/race-account";
import { PlayerAvatar } from "../concurs/player-avatar";
import { coinsPerWin, type LeaderboardEntry } from "../concurs/competition";
import { useLocale } from "../localization";
import { avatarEndpoint, avatarFormats, maxAvatarBytes } from "./avatar";
import styles from "./view.module.css";

type Profile = { email: string; displayName?: string; avatarId?: string };
const errors = {
  409: "account.avatarConflict",
  413: "account.avatarSize",
  415: "account.avatarFormat",
  422: "account.avatarInvalid",
} as const;
type AvatarError = (typeof errors)[keyof typeof errors] | "account.avatarUnavailable";

export function AccountPage({ profile, results, coinBalance, storageAvailable }: {
  profile?: Profile;
  results?: LeaderboardEntry | null;
  coinBalance?: number | null;
  storageAvailable: boolean;
}) {
  const { t, locale } = useLocale();
  const format = new Intl.NumberFormat(locale);

  return <div className="practice-viewport">
    <RaceHeader ready signedIn={Boolean(profile)} page="account" />
    {profile ? <main className={styles.layout}>
      <header className={styles.heading}><h1>{t("account.title")}</h1></header>
      <AvatarEditor name={profile.displayName} avatarId={profile.avatarId} storageAvailable={storageAvailable} />
      <section className={styles.details} aria-labelledby="account-details-title">
        <h2 id="account-details-title">{t("account.details")}</h2>
        <dl>
          <div><dt>{t("auth.displayName")}</dt><dd>{profile.displayName ??
            <Link href="/concurs">{t("auth.chooseName")}</Link>}</dd></div>
          <div><dt>{t("auth.email")}</dt><dd>{profile.email}</dd></div>
        </dl>
      </section>
      <section className={styles.details} aria-labelledby="account-coins-title">
        <h2 id="account-coins-title">{t("coins.balance")}</h2>
        {coinBalance != null ? <p className={styles.coinAmount}>
          <Coins size={25} aria-hidden="true" />{t("coins.amount", { amount: format.format(coinBalance) })}
        </p> : <p>{t("coins.unavailable")}</p>}
        <p>{t("coins.rule", { amount: format.format(coinsPerWin) })}</p>
        <Link className={`secondary-button ${styles.ranking}`} href="/shop">
          <ShoppingBag size={16} aria-hidden="true" />{t("shop.title")}
        </Link>
      </section>
      <section className={styles.details} aria-labelledby="account-results-title">
        <h2 id="account-results-title">{t("ranking.personal")}</h2>
        {results ? <dl className={styles.stats}>
          <div><dt>{t("ranking.position")}</dt><dd>#{format.format(results.rank)}</dd></div>
          <div><dt>{t("ranking.wins")}</dt><dd>{format.format(results.wins)}</dd></div>
          <div><dt>{t("ranking.losses")}</dt><dd>{format.format(results.losses)}</dd></div>
          <div><dt>{t("ranking.matches")}</dt><dd>{format.format(results.wins + results.losses)}</dd></div>
        </dl> : <p>{t(results === null ? "ranking.playFirst" : "ranking.unavailable")}</p>}
        <Link className={`secondary-button ${styles.ranking}`} href="/concurs/clasament">
          <Trophy size={16} aria-hidden="true" />{t("ranking.view")}
        </Link>
      </section>
    </main> : <main className="race-sign-in">
      <section className="card race-auth-card" aria-labelledby="account-sign-in-title">
        <h1 id="account-sign-in-title">{t("account.title")}</h1>
        <p>{t("account.signIn")}</p>
        <AccountForm loginOnly />
      </section>
    </main>}
  </div>;
}

function AvatarEditor({ name, avatarId, storageAvailable }: { name?: string; avatarId?: string; storageAvailable: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(avatarId);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AvatarError>();
  const [message, setMessage] = useState<"account.avatarSaved" | "account.avatarRemoved">();

  useEffect(() => setCurrent(avatarId), [avatarId]);
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!selected) return;
    setMessage(undefined);
    setFile(undefined);
    if (!avatarFormats.includes(selected.type)) {
      setError("account.avatarFormat");
      return;
    }
    if (selected.size > maxAvatarBytes) {
      setError("account.avatarSize");
      return;
    }
    setError(undefined);
    setFile(selected);
  }

  async function change(method: "POST" | "DELETE") {
    if (pending || (method === "POST" && !file)) return;
    setPending(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const response = await fetch(avatarEndpoint, method === "POST" && file ? {
        method, body: file, headers: { "Content-Type": file.type },
      } : { method });
      if (!response.ok) {
        if (response.status === 401 || response.status === 409) router.refresh();
        setError(errors[response.status as keyof typeof errors] ?? "account.avatarUnavailable");
        return;
      }
      if (method === "POST") {
        const result: { avatarId: string } = await response.json();
        setCurrent(result.avatarId);
        setMessage("account.avatarSaved");
      } else {
        setCurrent(undefined);
        setMessage("account.avatarRemoved");
      }
      setFile(undefined);
      router.refresh();
    } catch {
      setError("account.avatarUnavailable");
    } finally {
      setPending(false);
    }
  }

  return <section className={styles.avatar} aria-labelledby="account-avatar-title" aria-busy={pending}>
    <PlayerAvatar name={name} avatarId={current} preview={preview} size={112} alt={t("account.avatar")} />
    <div className={styles.avatarSettings}>
      <h2 id="account-avatar-title">{t("account.avatar")}</h2>
      <p>{t("account.avatarPublic")}</p>
      <p className={styles.avatarHint}>{t("account.avatarHint")}</p>
      <input ref={picker} type="file" accept={avatarFormats.join(",")} onChange={choose} hidden />
      <div className={styles.avatarActions}>
        <button type="button" className={file ? "secondary-button" : "primary-button"}
          onClick={() => picker.current?.click()} disabled={!storageAvailable || pending}>
          <Camera size={16} aria-hidden="true" />{t("account.avatarChoose")}
        </button>
        {file && <button type="button" className="primary-button" disabled={pending} onClick={() => change("POST")}>
          {t("account.avatarSave")}
        </button>}
        {file ? <button type="button" className={styles.textAction} disabled={pending} onClick={() => {
          setFile(undefined);
          setError(undefined);
        }}>{t("camera.cancel")}</button> : current && <button type="button" className={styles.textAction}
          disabled={pending} onClick={() => change("DELETE")}>{t("account.avatarReset")}</button>}
      </div>
      {pending && <p role="status">{t("account.avatarSaving")}</p>}
      {message && <p role="status">{t(message)}</p>}
      {error && <p role="alert">{t(error)}</p>}
      {!storageAvailable && <p>{t("account.avatarUnavailable")}</p>}
    </div>
  </section>;
}
