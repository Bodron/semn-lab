"use client";

import { useEffect, useRef, useState } from "react";
import type { mountRaceHand } from "./hand";
import { RivalAvatar } from "./player-avatar";
import type { Rival } from "./online";
import { skinFallbackFilters } from "../shop/skins";
import { useLocale } from "../localization";

export function OpponentView({ letter, step, rival }: { letter: string; step: number; rival: Rival }) {
  const { t } = useLocale();
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<Awaited<ReturnType<typeof mountRaceHand>>>(undefined);
  const currentLetter = useRef(letter);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    currentLetter.current = letter;
    scene.current?.setPose(letter, matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [letter, step]);

  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const controller = new AbortController();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const syncPose = () => scene.current?.setPose(currentLetter.current, motion.matches);
    motion.addEventListener("change", syncPose);
    void import("./hand").then(async ({ mountRaceHand }) => {
      if (controller.signal.aborted) return;
      const mounted = await mountRaceHand(container, controller.signal, setRendered, rival.skin);
      if (controller.signal.aborted) {
        mounted?.dispose();
        return;
      }
      scene.current = mounted;
      syncPose();
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        console.error("Could not render the Speed Signing opponent.", error);
        setRendered(false);
      }
    });

    return () => {
      controller.abort();
      motion.removeEventListener("change", syncPose);
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [rival.skin]);

  return <div className="race-opponent-view" data-skin={rival.skin}>
    <img className="race-opponent-sign" hidden={rendered} src={`/asl/${letter}.svg`} alt=""
      style={{ filter: skinFallbackFilters[rival.skin] }} />
    <div className="race-opponent-model" ref={viewport} aria-hidden="true" />
    <p className="race-opponent-name">
      <RivalAvatar rival={rival} size={28} />
      {rival.name}{rival.portrait ? ` · ${t("race.bot")}` : ""}
    </p>
  </div>;
}
