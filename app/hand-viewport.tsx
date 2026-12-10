"use client";

import { useEffect, useRef, useState } from "react";
import { searchFallbackLetter, type SearchRun } from "./concurs/search-timing";
import { useLocale } from "./localization";
import type { HandPose, mountHandScene } from "./hand-scene";
import { skinFallbackFilters, type SkinId } from "./shop/skins";

export function HandViewport({ className, pose = "alphabet", searchRun, onIntroComplete, skin = "graphite" }: {
  className: string;
  pose?: HandPose;
  searchRun?: SearchRun;
  onIntroComplete?: () => void;
  skin?: SkinId;
}) {
  const { t } = useLocale();
  const pointing = pose === "point";
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<Awaited<ReturnType<typeof mountHandScene>>>(undefined);
  const playing = useRef(false);
  const [rendered, setRendered] = useState(false);
  const [searchPose, setSearchPose] = useState<string>();
  const currentSearch = useRef(searchRun);

  useEffect(() => {
    currentSearch.current = searchRun;
    if (searchRun !== undefined) {
      scene.current?.startSearch(searchRun, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
  }, [searchRun]);

  useEffect(() => {
    if (rendered || searchRun === undefined) return;
    const run = searchRun;
    let frame = 0;
    let previous: string | undefined;
    function updateFallback(now: number) {
      const letter = searchFallbackLetter(run, now - run.startedAt);
      if (letter !== previous) {
        setSearchPose(letter);
        previous = letter;
      }
      frame = requestAnimationFrame(updateFallback);
    }
    frame = requestAnimationFrame(updateFallback);
    return () => cancelAnimationFrame(frame);
  }, [rendered, searchRun]);

  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();

    function finishIntro() {
      if (currentSearch.current === undefined) onIntroComplete?.();
    }

    function syncMotion() {
      playing.current = !motion.matches;
      scene.current?.setPlaying(playing.current);
      if (motion.matches) finishIntro();
    }

    function updateVisibility(visible: boolean) {
      setRendered(visible);
      if (!visible) finishIntro();
    }

    syncMotion();
    motion.addEventListener("change", syncMotion);

    void import("./hand-scene").then(async ({ mountHandScene }) => {
      if (controller.signal.aborted) return;
      const mounted = await mountHandScene(container, updateVisibility, controller.signal, pose, finishIntro, skin);
      if (controller.signal.aborted) {
        mounted?.dispose();
        return;
      }
      scene.current = mounted;
      syncMotion();
      const run = currentSearch.current;
      if (run) mounted?.startSearch(run, motion.matches);
      if (!mounted) finishIntro();
    }).catch(() => {
      if (!controller.signal.aborted) {
        updateVisibility(false);
      }
    });

    return () => {
      controller.abort();
      motion.removeEventListener("change", syncMotion);
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [pose, onIntroComplete, skin]);

  return (
    <figure className={className} data-rendered={rendered} data-skin={skin}>
      <div className="hero-hand-stage">
        <img className={searchPose ? "hero-hand-fallback hero-sign-fallback" : "hero-hand-fallback"}
          src={searchPose ? `/asl/${searchPose}.svg` : pointing ? "/concurs/pointing-hand.png" : "/asl/A.svg"}
          style={{ filter: skinFallbackFilters[skin] }}
          fetchPriority={pointing && !searchPose ? "high" : undefined}
          alt={pointing && !searchPose ? t("hand.pointingImage") : t("practice.handShape", { letter: searchPose ?? "A" })} />
        <div ref={viewport} className="hero-hand-viewport" role="group" tabIndex={rendered ? 0 : undefined}
          aria-hidden={!rendered} aria-label={searchRun !== undefined ? t("hand.searchModel")
            : pointing ? t("hand.pointingModel") : t("hand.alphabetModel")}
          aria-description={searchRun === undefined
            ? t("hand.controls") : undefined}
          aria-keyshortcuts={searchRun === undefined ? "Space" : undefined}
          onKeyDown={(event) => {
            if (event.key !== " " || searchRun !== undefined) return;
            event.preventDefault();
            if (event.repeat) return;
            playing.current = !playing.current;
            scene.current?.setPlaying(playing.current);
          }} />
      </div>
    </figure>
  );
}
