"use client";

import Link from "next/link";
import { LogOut, ShoppingBag, Trophy, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { LanguageToggle, useLocale } from "../localization";
import { termsVersion } from "../analytics/model";
import { currentVisitId } from "../analytics/visit-tracker";
import { nameMaxLength, nameMinLength, normalizeDisplayName } from "./competition";
import styles from "./race-header.module.css";

const authEndpoint = "/api/concurs/auth";
const headerAction = `hero-action hero-action-primary ${styles.action}`;

async function changeSession(action: "login" | "register" | "logout" | "name", fields?: FormData) {
  const response = await fetch(authEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action, email: fields?.get("email"), password: fields?.get("password"),
      displayName: fields?.get("displayName"),
      terms: fields?.get("terms"),
      visitId: action === "register" ? currentVisitId() : undefined,
    }),
  });
  return response.status;
}

export function RaceHeader({ ready, signedIn, page = "race" }: {
  ready: boolean; signedIn?: boolean; page?: "race" | "leaderboard" | "account" | "shop";
}) {
  const { t } = useLocale();

  return <header className={`site-header race-back-header ${styles.header}`} data-ready={ready}>
    <div className={`header-inner ${styles.inner}`}>
      <Link className={`brand ${styles.back}`} href={page === "race" ? "/exerseaza" : "/concurs"}
        aria-label={t(page === "race" ? "race.back" : "ranking.back")}>
        <img src="/concurs/back-hand.png" alt="" width={176} height={100} />
      </Link>
      <div className={styles.actions}>
        {signedIn && page !== "account" && <Link className={`${headerAction} ${styles.iconAction}`} href="/cont"
          aria-label={t("account.title")} title={t("account.title")}>
          <UserRound size={16} aria-hidden="true" /><span>{t("account.title")}</span>
        </Link>}
        {page !== "leaderboard" && <Link className={`${headerAction} ${styles.iconAction}`} href="/concurs/clasament"
          aria-label={t("ranking.title")} title={t("ranking.title")}>
          <Trophy size={16} aria-hidden="true" /><span>{t("ranking.title")}</span>
        </Link>}
        {page !== "shop" && <Link className={`${headerAction} ${styles.iconAction}`} href="/shop"
          aria-label={t("shop.title")} title={t("shop.title")}>
          <ShoppingBag size={16} aria-hidden="true" /><span>{t("shop.title")}</span>
        </Link>}
        {signedIn && <RaceSignOut />}
        <LanguageToggle className={headerAction} />
      </div>
    </div>
  </header>;
}

function RaceSignOut() {
  const { t } = useLocale();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    const status = await changeSession("logout").catch(() => 0);
    if (status === 204) {
      window.location.reload();
      return;
    }
    setPending(false);
    setFailed(true);
  }

  return <div className="race-account">
    <button className={`${headerAction} ${styles.iconAction}`} type="button" onClick={signOut} disabled={pending}
      aria-label={t("auth.logout")} title={t("auth.logout")}>
      <LogOut className={styles.mobileIcon} size={16} aria-hidden="true" /><span>{t("auth.logout")}</span>
    </button>
    {failed && <p className="race-account-error" role="alert">{t("auth.unavailable")}</p>}
  </div>;
}

const errors = {
  400: "auth.invalid",
  401: "auth.credentials",
  409: "auth.existing",
  422: "auth.termsRequired",
  429: "auth.limited",
} as const;

export function RaceSignIn() {
  return <div className="practice-viewport">
    <RaceHeader ready />
    <main className="race-sign-in">
      <section className="card race-auth-card" aria-labelledby="race-auth-title">
        <h1 id="race-auth-title" lang="en">Speed Signing</h1>
        <AccountForm />
      </section>
    </main>
  </div>;
}

export function AccountForm({ loginOnly = false }: { loginOnly?: boolean }) {
  const { t } = useLocale();
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<(typeof errors)[keyof typeof errors] | "auth.unavailable" | "auth.nameInvalid">();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    if (registering && !normalizeDisplayName(fields.get("displayName"))) {
      setError("auth.nameInvalid");
      return;
    }
    setPending(true);
    setError(undefined);
    const status = await changeSession(registering ? "register" : "login", fields)
      .catch(() => 0);
    if (status === 204) {
      window.location.reload();
      return;
    }
    setError(errors[status as keyof typeof errors] ?? "auth.unavailable");
    setPending(false);
  }

  return <>
    {!loginOnly && <p>{t(registering ? "auth.registerPrompt" : "auth.loginPrompt")}</p>}
    <form method="post" onSubmit={submit} aria-busy={pending}>
      {registering && <NameField />}
      <label>
        {t("auth.email")}
        <input name="email" type="email" autoComplete="email" maxLength={254} required />
      </label>
      <label>
        {t("auth.password")}
        <input key={String(registering)} name="password" type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? 8 : undefined} maxLength={64}
          aria-describedby={registering ? "race-password-hint" : undefined} required />
      </label>
      {registering && <>
        <p id="race-password-hint">{t("auth.passwordHint")}</p>
        <label className="race-terms">
          <input type="checkbox" name="terms" value={termsVersion} required />
          <span>{t("auth.termsAccept")} <Link href="/termeni" target="_blank">{t("auth.termsLink")}</Link>.</span>
        </label>
      </>}
      {error && <p className="race-account-error" role="alert">{t(error)}</p>}
      <button className="primary-button" type="submit" disabled={pending}>
        {t(pending ? "auth.pending" : registering ? "auth.register" : "auth.login")}
      </button>
    </form>
    {!loginOnly && <button className="secondary-button" type="button" disabled={pending} onClick={() => {
      setRegistering(!registering);
      setError(undefined);
    }}>
      {t(registering ? "auth.login" : "auth.register")}
    </button>}
  </>;
}

function NameField() {
  const { t } = useLocale();
  return <label>
    {t("auth.displayName")}
    <input name="displayName" autoComplete="nickname" autoCapitalize="words"
      minLength={nameMinLength} maxLength={nameMaxLength} aria-describedby="display-name-hint" required />
    <span id="display-name-hint">{t("auth.namePublic")}</span>
  </label>;
}

export function RaceNameSetup() {
  const { t } = useLocale();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"auth.nameInvalid" | "auth.unavailable">();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    if (!normalizeDisplayName(fields.get("displayName"))) {
      setError("auth.nameInvalid");
      return;
    }
    setPending(true);
    setError(undefined);
    const status = await changeSession("name", fields).catch(() => 0);
    if (status === 204 || status === 401 || status === 409) {
      window.location.reload();
      return;
    }
    setError(status === 422 ? "auth.nameInvalid" : "auth.unavailable");
    setPending(false);
  }

  return <div className="practice-viewport">
    <RaceHeader ready signedIn />
    <main className="race-sign-in">
      <section className="card race-auth-card" aria-labelledby="race-name-title">
        <h1 id="race-name-title">{t("auth.chooseName")}</h1>
        <form method="post" onSubmit={submit} aria-busy={pending}>
          <NameField />
          {error && <p className="race-account-error" role="alert">{t(error)}</p>}
          <button className="primary-button" type="submit" disabled={pending}>{t("auth.saveName")}</button>
        </form>
      </section>
    </main>
  </div>;
}
