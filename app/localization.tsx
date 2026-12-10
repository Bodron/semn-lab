"use client";

import { createInstance } from "i18next";
import { useEffect, useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { en, ro, type Locale } from "./messages";

const languageKey = "semn-lab-language";

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [i18n] = useState(() => {
    const instance = createInstance();
    void instance.init({
      resources: { ro: { translation: ro }, en: { translation: en } },
      lng: "ro",
      fallbackLng: "ro",
      keySeparator: false,
      initAsync: false,
      interpolation: { escapeValue: false },
    });
    return instance;
  });

  useEffect(() => {
    function syncLanguage(language: string) {
      document.documentElement.lang = language;
    }

    i18n.on("languageChanged", syncLanguage);
    try {
      const savedLanguage = localStorage.getItem(languageKey);
      if (savedLanguage === "en" || savedLanguage === "ro") void i18n.changeLanguage(savedLanguage);
    } catch {
      // Keep the default language if storage is disabled.
    }
    return () => { i18n.off("languageChanged", syncLanguage); };
  }, [i18n]);

  return <I18nextProvider i18n={i18n}><LocalizedMetadata />{children}</I18nextProvider>;
}

function LocalizedMetadata() {
  const { t } = useTranslation();
  return <>
    <title>{t("meta.title")}</title>
    <meta name="description" content={t("meta.description")} />
  </>;
}

export function useLocale() {
  const { t, i18n } = useTranslation();
  const locale: Locale = i18n.language === "en" ? "en" : "ro";
  return { t, locale, i18n };
}

export function LanguageToggle({ className }: { className?: string }) {
  const { t, locale, i18n } = useLocale();

  function toggle() {
    const next = locale === "ro" ? "en" : "ro";
    void i18n.changeLanguage(next);
    try {
      localStorage.setItem(languageKey, next);
    } catch {
      // The language still changes for the current session.
    }
  }

  return <button type="button" className={className ? `language-toggle ${className}` : "language-toggle"} aria-label={`${locale.toUpperCase()} · ${t("nav.switch")}`} onClick={toggle}>
    {locale.toUpperCase()}
  </button>;
}
