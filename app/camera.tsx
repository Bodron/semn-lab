"use client";

import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { CameraOff, CircleAlert, Video } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { LetterFill } from "./letter-fill";
import { useLocale } from "./localization";
import type { ro } from "./messages";
import { createSignCheck, loadClassifier, locatePalm, type SignProgress } from "./practice";

export type CameraState = "off" | "loading" | "live" | "paused" | "error";
type Scan = { targetId: string; status: SignProgress["status"]; fraction: number };

const startupSteps = {
  permission: { timeout: 20_000, error: "camera.permissionTimeout" },
  model: { timeout: 20_000, error: "camera.modelTimeout" },
  video: { timeout: 8_000, error: "camera.videoTimeout" },
} as const;
type CameraMessage = Extract<keyof typeof ro, `camera.${string}`>;
type StartupStep = keyof typeof startupSteps;

function messageForError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") return "camera.denied";
    if (error.name === "NotFoundError") return "camera.missing";
    if (error.name === "NotReadableError") return "camera.busy";
  }
  return "camera.failed";
}

function paintHand(context: CanvasRenderingContext2D, points: NormalizedLandmark[], connections: { start: number; end: number }[]) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  const lineWidth = Math.max(2, width / 230);
  context.lineCap = "round";
  context.beginPath();
  for (const { start, end } of connections) {
    context.moveTo(points[start].x * width, points[start].y * height);
    context.lineTo(points[end].x * width, points[end].y * height);
  }
  context.lineWidth = lineWidth + 2;
  context.strokeStyle = "#1d1d1f";
  context.stroke();
  context.lineWidth = lineWidth;
  context.strokeStyle = "#d9c9cd";
  context.stroke();
  context.fillStyle = "#fff";
  for (const point of points) {
    context.beginPath();
    context.arc(point.x * width, point.y * height, Math.max(2.5, width / 180), 0, Math.PI * 2);
    context.fill();
  }
}

export type CameraPracticeHandle = { open: () => void; close: () => void };
export type CameraLetterProgress = { targetId: string; fraction: number; confirmed: boolean };

export function CameraPractice({ ref, targetId, letter, finished, enabled = true, fastValidation = false,
  onCorrect, onProgress, onStateChange }: {
  ref?: Ref<CameraPracticeHandle>;
  targetId: string;
  letter: string;
  finished: boolean;
  enabled?: boolean;
  fastValidation?: boolean;
  onCorrect: (targetId: string, letter: string) => void;
  onProgress?: (progress: CameraLetterProgress) => void;
  onStateChange?: (state: CameraState) => void;
}) {
  const { t } = useLocale();
  const [state, setState] = useState<CameraState>("off");
  const [startupStep, setStartupStep] = useState<StartupStep>("permission");
  const [errorMessage, setErrorMessage] = useState<CameraMessage>("camera.failed");
  const [scan, setScan] = useState<Scan | null>(null);
  const lesson = useRef({ targetId, letter, finished, enabled, onCorrect });
  const card = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const detector = useRef<HandLandmarker | null>(null);
  const animation = useRef(0);
  const startupTimer = useRef<number | undefined>(undefined);
  const generation = useRef(0);
  const effectLifetime = useRef(0);

  useLayoutEffect(() => {
    lesson.current = { targetId, letter, finished, enabled, onCorrect };
  }, [targetId, letter, finished, enabled, onCorrect]);

  const release = useCallback(() => {
    generation.current += 1;
    window.clearTimeout(startupTimer.current);
    cancelAnimationFrame(animation.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    detector.current?.close();
    detector.current = null;
    if (video.current) video.current.srcObject = null;
    const overlay = canvas.current;
    overlay?.getContext("2d")?.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  useEffect(() => {
    const lifetime = ++effectLifetime.current;
    function onReturn(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setScan(null);
      setState("off");
    }
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", onReturn);
    return () => {
      window.removeEventListener("pagehide", release);
      window.removeEventListener("pageshow", onReturn);
      // React can clean up and reattach this effect while the camera stays mounted.
      queueMicrotask(() => {
        if (effectLifetime.current === lifetime) release();
      });
    };
  }, [release]);

  function stop() {
    release();
    setScan(null);
    setState("off");
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage("camera.unsupported");
      setState("error");
      return;
    }

    release();
    const request = generation.current;
    setState("loading");
    setScan(null);

    function fail(message: CameraMessage) {
      if (request !== generation.current) return;
      release();
      setScan(null);
      setErrorMessage(message);
      setState("error");
    }

    function waitFor(step: StartupStep) {
      setStartupStep(step);
      window.clearTimeout(startupTimer.current);
      const { timeout, error } = startupSteps[step];
      startupTimer.current = window.setTimeout(() => fail(error), timeout);
    }

    waitFor("permission");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
      });
      if (request !== generation.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }

      stream.current = media;
      const track = media.getVideoTracks()[0];
      if (!track) throw new DOMException("Camera track unavailable", "NotFoundError");
      track.addEventListener("ended", () => {
        fail("camera.disconnected");
      }, { once: true });

      const player = video.current;
      const overlay = canvas.current;
      const context = overlay?.getContext("2d");
      if (!player || !overlay || !context) throw new Error("Camera elements unavailable");

      waitFor("model");
      player.srcObject = media;
      void player.play().catch(() => fail(startupSteps.video.error));

      const [{ FilesetResolver, HandLandmarker }, classifier] = await Promise.all([
        import("@mediapipe/tasks-vision"),
        loadClassifier(),
      ]);
      if (request !== generation.current) return;
      const fileset = await FilesetResolver.forVisionTasks("/vision/wasm");
      if (request !== generation.current) return;

      const model = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: "/vision/hand_landmarker.task", delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 1,
      });
      if (request !== generation.current) {
        model.close();
        return;
      }

      detector.current = model;
      waitFor("video");

      let lastFrame = -1;
      let lastFrameAt = performance.now();
      let lastDetection = -Infinity;
      let playback: CameraState = "loading";
      let target = lesson.current;
      const detectionInterval = fastValidation ? 30 : 40;
      const confirmationDuration = 180;
      let checkSign = createSignCheck(target.letter, classifier, { race: fastValidation });
      let advanceAt: number | null = null;
      let scanState: Scan | null = null;
      let confirmedPalm: ReturnType<typeof locatePalm> | undefined;
      function detect(now: number) {
        if (request !== generation.current || !player || !overlay || !context) return;

        const nextTarget = lesson.current;
        if (target.targetId !== nextTarget.targetId) {
          const repeatFrom = advanceAt === Infinity && target.letter === nextTarget.letter
            ? confirmedPalm : undefined;
          target = nextTarget;
          checkSign = createSignCheck(target.letter, classifier, { race: fastValidation, repeatFrom });
          confirmedPalm = undefined;
          advanceAt = null;
          scanState = null;
        }

        const hasFrame = player.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          player.videoWidth > 0 && player.currentTime !== lastFrame;
        if (hasFrame) lastFrameAt = now;
        if (track.muted || !track.enabled || now - lastFrameAt > 3000) {
          if (playback === "live") {
            playback = "paused";
            setState("paused");
            setScan(null);
            scanState = null;
            confirmedPalm = undefined;
            if (advanceAt !== Infinity) advanceAt = null;
            checkSign = createSignCheck(target.letter, classifier, { race: fastValidation });
            context.clearRect(0, 0, overlay.width, overlay.height);
          }
          animation.current = requestAnimationFrame(detect);
          return;
        }

        if (hasFrame && playback !== "live") {
          window.clearTimeout(startupTimer.current);
          playback = "live";
          setState("live");
        }

        if (nextTarget.enabled && advanceAt !== null && now >= advanceAt) {
          advanceAt = Infinity;
          nextTarget.onCorrect(target.targetId, target.letter);
        }

        if (hasFrame && !nextTarget.enabled) lastFrame = player.currentTime;
        if (hasFrame && nextTarget.enabled && now - lastDetection >= detectionInterval) {
          lastFrame = player.currentTime;
          lastDetection = now;
          if (overlay.width !== player.videoWidth || overlay.height !== player.videoHeight) {
            overlay.width = player.videoWidth;
            overlay.height = player.videoHeight;
          }

          try {
            const result = model.detectForVideo(player, now);
            const landmarks = result.landmarks[0];
            if (landmarks) paintHand(context, landmarks, HandLandmarker.HAND_CONNECTIONS);
            else context.clearRect(0, 0, overlay.width, overlay.height);

            if (nextTarget.enabled && !nextTarget.finished && advanceAt === null) {
              const aspect = overlay.width / overlay.height;
              const sign = checkSign(now, landmarks, result.worldLandmarks[0], aspect, result.handedness[0]?.[0]);
              const status = sign.status;
              const fraction = Math.floor(sign.fraction * 20) / 20;
              const next: Scan = { targetId: target.targetId, status, fraction };
              if (scanState?.status !== next.status || scanState.fraction !== next.fraction) {
                scanState = next;
                setScan(next);
              }
              if (status === "correct") {
                if (landmarks && target.letter !== "J" && target.letter !== "Z") {
                  confirmedPalm = locatePalm(landmarks, aspect);
                }
                if (fastValidation) {
                  advanceAt = Infinity;
                  nextTarget.onCorrect(target.targetId, target.letter);
                } else {
                  advanceAt = now + confirmationDuration;
                }
              }
            }
          } catch {
            fail("camera.detectionStopped");
            return;
          }
        }
        animation.current = requestAnimationFrame(detect);
      }
      animation.current = requestAnimationFrame(detect);
    } catch (error) {
      fail(messageForError(error));
    }
  }

  const current = scan?.targetId === targetId ? scan : null;
  const confirmed = current?.status === "correct" || finished;
  const isLive = state === "live";
  const isOff = state === "off";
  const isLoading = state === "loading";
  const hasError = state === "error";
  const isPaused = state === "paused";
  const fraction = isLive ? (confirmed ? 1 : current?.fraction ?? 0) : 0;

  useLayoutEffect(() => {
    onProgress?.({ targetId, fraction, confirmed: isLive && confirmed });
  }, [targetId, fraction, confirmed, isLive, onProgress]);

  useEffect(() => {
    onStateChange?.(state);
  }, [state, onStateChange]);

  useImperativeHandle(ref, () => ({
    open() {
      card.current?.focus({ preventScroll: true });
      if (state !== "live" && state !== "loading") void start();
    },
    close: stop,
  }));

  return (
    <section ref={card} tabIndex={-1} className="camera-card" aria-label={t("camera.label")}>
      <div className="camera-startup-status" role="status">{isLoading ? t(`camera.${startupStep}`) : ""}</div>
      <div className={`practice-media viewfinder${isLive ? " viewfinder-live" : isLoading && startupStep !== "permission" ? " viewfinder-preview" : ""}`}>
        <div className="camera-feed" aria-hidden={!isLive}>
          <video ref={video} autoPlay playsInline muted aria-label={t("camera.videoLabel")} />
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        {isLive ? (
          <LetterFill className="camera-letter" key={targetId} letter={letter} fraction={fraction} confirmed={confirmed} />
        ) : (
          <div className="camera-placeholder" data-state={state}>
            {isOff || isLoading ? (
              <svg className="camera-startup-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path className="camera-icon-body" d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" />
                <g className="camera-icon-rotor">
                  <circle className="camera-icon-lens" cx={12} cy={13} r={3} pathLength={100} />
                </g>
              </svg>
            ) : <>
              <div className="camera-emblem" aria-hidden="true">
                <CircleAlert size={27} />
              </div>
              <h3>{t(hasError ? "camera.unavailable" : "camera.paused")}</h3>
              <p>{t(hasError ? errorMessage : "camera.pausedHint")}</p>
            </>}
            <button className="primary-button camera-button" onClick={isLoading ? stop : start}>
              {(!isOff && !isLoading) && <Video size={17} />}
              {t(isLoading ? "camera.cancel" : hasError ? "camera.retry" : isPaused ? "camera.restart" : "camera.start")}
            </button>
          </div>
        )}
        {(isLive || isPaused) && <button className="icon-button stop-camera" onClick={stop}
          aria-label={t("camera.stop")} title={t("camera.stop")}><CameraOff size={18} /></button>}
      </div>
    </section>
  );
}
