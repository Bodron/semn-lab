"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageToggle, useLocale } from "./localization";

export function HandLink({ href, label }: { href: string; label: string }) {
  return (
    <Link className="brand" href={href} aria-label={label}>
      <picture>
        <source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcSet="/asl/hand-back-rounded.webp" />
        <img src="/asl/hand-g-rounded.png" alt="" width={176} height={100} />
      </picture>
    </Link>
  );
}

export function SiteHeader({ children }: { children: ReactNode }) {
  const { t } = useLocale();

  return (
    <header className="site-header">
      <div className="header-inner">
        <HandLink href="/" label={t("nav.home")} />
        <nav className="top-nav" aria-label={t("nav.main")}>{children}</nav>
        <LanguageToggle />
      </div>
    </header>
  );
}
