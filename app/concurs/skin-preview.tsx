"use client";

import { useEffect, useRef, useState } from "react";
import { skinFallbackFilters, skins, type SkinId } from "../shop/skins";
import type { mountRaceHand } from "./hand";
import styles from "./skin-preview.module.css";

const skinMotions = {
  graphite: ["A"],
  silver: ["H"],
  gold: ["V"],
  platinum: ["F"],
  jade: ["C", "O"],
  ember: ["Y", "A"],
  neon: ["D", "Z"],
  nebula: ["I", "J"],
  prism: ["W", "L"],
} as const satisfies Record<SkinId, readonly [string, ...string[]]>;

export function SkinPreview({ skin, sign = "B", animation, className }: {
  skin: SkinId; sign?: "A" | "B" | "V" | "L"; animation?: "skin" | "result"; className?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    setRendered(false);
    const controller = new AbortController();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let scene: Awaited<ReturnType<typeof mountRaceHand>>;
    let poseTimer: number | undefined;
    const settle = () => {
      window.clearTimeout(poseTimer);
      scene?.setPose(sign, true);
    };

    motion.addEventListener("change", settle);
    void import("./hand").then(async ({ mountRaceHand, handPoseBlendMs, handSignStrokeMs }) => {
      if (controller.signal.aborted) return;
      const mounted = await mountRaceHand(container, controller.signal, setRendered, skin);
      if (controller.signal.aborted) {
        mounted?.dispose();
        return;
      }
      scene = mounted;
      if (!mounted) return;
      if (!animation || motion.matches) {
        settle();
        return;
      }

      const [opening, ...middle] = animation === "skin" ? skinMotions[skin] : ["A"];
      const remaining = [...middle, sign];
      mounted.setPose(opening, true);

      function playNext(index: number) {
        const next = remaining[index];
        mounted?.setPose(next, false);
        if (index + 1 < remaining.length) {
          const duration = next === "J" || next === "Z" ? handSignStrokeMs : handPoseBlendMs;
          poseTimer = window.setTimeout(() => playNext(index + 1), duration);
        }
      }

      poseTimer = window.setTimeout(() => playNext(0), 150);
    }).catch(() => {
      if (!controller.signal.aborted) setRendered(false);
    });

    return () => {
      controller.abort();
      window.clearTimeout(poseTimer);
      motion.removeEventListener("change", settle);
      scene?.dispose();
    };
  }, [animation, sign, skin]);

  return <div className={className ? `${styles.preview} ${className}` : styles.preview}
    data-skin={skin} data-rendered={rendered} role="img" aria-label={skins[skin].name}>
    {!rendered && <img className={styles.fallback} src={`/asl/${sign}.svg`} alt=""
      style={{ filter: skinFallbackFilters[skin] ?? "invert(1)" }} />}
    <div className={styles.viewport} ref={viewport} aria-hidden="true" />
  </div>;
}
