"use client";

import { ArrowRight, Video } from "lucide-react";
import Link from "next/link";
import { HandViewport } from "./hand-viewport";
import { LanguageToggle, useLocale } from "./localization";

export function HomeHero() {
  const { t } = useLocale();

  return (
    <main className="home-hero" aria-labelledby="home-title">
      <div className="header-inner home-language"><LanguageToggle /></div>
      <h1 className="hero-title" id="home-title">{t("home.title")}</h1>

      <HandViewport className="hero-hand" />

      <div className="hero-actions">
        <Link className="hero-action hero-action-primary" href="/exerseaza">
          {t("home.start")} <ArrowRight size={20} aria-hidden="true" />
        </Link>
        <Link className="hero-action hero-action-secondary" href="/exerseaza?camera=1">
          <Video size={20} aria-hidden="true" /> {t("home.practice")}
        </Link>
      </div>
    </main>
  );
}
