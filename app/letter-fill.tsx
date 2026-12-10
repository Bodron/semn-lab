"use client";

import type { CSSProperties } from "react";
import { useLocale } from "./localization";

export function LetterFill({ letter, fraction, confirmed, className, announce = false }: {
  letter: string;
  fraction: number;
  confirmed: boolean;
  className?: string;
  announce?: boolean;
}) {
  const { t } = useLocale();
  const percentage = Math.round(fraction * 100);

  return (
    <span className={className ? `letter-fill ${className}` : "letter-fill"}
      data-confirmed={confirmed ? "" : undefined}
      style={{ "--letter-progress": `${percentage}%` } as CSSProperties}
      aria-hidden={announce ? undefined : true}
      role={announce ? "progressbar" : undefined}
      aria-label={announce ? t("practice.checkingLetter", { letter }) : undefined}
      aria-valuenow={announce ? percentage : undefined}>
      <span className="letter-fill-glyph" aria-hidden="true">
        <span>{letter}</span>
        <span className="letter-fill-color">{letter}</span>
      </span>
    </span>
  );
}
