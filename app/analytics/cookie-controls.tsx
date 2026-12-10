"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale } from "../localization";
import { acceptedConsent, consentCookie, rejectedConsent, type AnalyticsPage } from "./model";
import { clearVisit, readCookie, setConsent, trackVisit } from "./visit-tracker";
import styles from "./cookie-controls.module.css";

const pages: Record<string, AnalyticsPage> = { "/": "home", "/exerseaza": "practice", "/concurs": "competition" };

function readDecision() {
  const value = readCookie(consentCookie);
  return value === acceptedConsent || value === rejectedConsent ? value : null;
}

export function CookieControls({ enabled }: { enabled: boolean }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const [decision, setDecision] = useState<ReturnType<typeof readDecision>>();
  const [editing, setEditing] = useState(false);
  const channel = useRef<BroadcastChannel>(null);
  const preference = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const sync = () => {
      const current = readDecision();
      if (current !== acceptedConsent) clearVisit();
      setDecision(current);
    };
    sync();
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("semn-lab-consent");
      channel.current.onmessage = sync;
    }
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled]);

  useEffect(() => {
    const page = pages[pathname];
    if (enabled && decision === acceptedConsent && page) return trackVisit(page);
  }, [decision, enabled, pathname]);

  useEffect(() => {
    if (editing) heading.current?.focus({ preventScroll: true });
  }, [editing]);

  function choose(value: typeof acceptedConsent | typeof rejectedConsent) {
    setConsent(value);
    setDecision(value);
    channel.current?.postMessage(null);
    setEditing(false);
    if (editing) preference.current?.focus({ preventScroll: true });
  }

  if (pathname === "/analitice") return null;
  const open = enabled && decision !== undefined && (!decision || editing);

  return <>
    <footer className={styles.footer}>
      <Link href="/confidentialitate">{t("privacy.link")}</Link>
      <Link href="/termeni">{t("privacy.terms")}</Link>
      {enabled && <button type="button" ref={preference} aria-expanded={open} onClick={() => setEditing(true)}>
        {t("privacy.preferences")}
      </button>}
    </footer>
    {open && <aside className={`card ${styles.panel}`} aria-labelledby="cookie-panel-title">
      <h2 id="cookie-panel-title" tabIndex={-1} ref={heading}>{t("privacy.cookies")}</h2>
      <p>{t("privacy.prompt")}</p>
      <Link href="/confidentialitate">{t("privacy.link")}</Link>
      <div className={styles.actions}>
        <button type="button" className="secondary-button" onClick={() => choose(rejectedConsent)}>{t("privacy.reject")}</button>
        <button type="button" className="secondary-button" onClick={() => choose(acceptedConsent)}>{t("privacy.accept")}</button>
      </div>
    </aside>}
  </>;
}
