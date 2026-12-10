"use client";

import { BookOpen, Lightbulb, ListChecks, MessageSquareText, Timer } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type SetStateAction } from "react";
import { CameraPractice, type CameraLetterProgress, type CameraPracticeHandle } from "../camera";
import { LetterFill } from "../letter-fill";
import { SiteHeader } from "../site-header";
import { lessons } from "../lessons";
import { useLocale } from "../localization";
import type { Locale } from "../messages";
import { practiceSentences, quizSentences } from "../sentence-content";
import { SentenceSequence } from "../sentence-practice";
import { parseSentence } from "../sentences";

const progressKey = "semn-lab-verified-practice";
const letterQuizSets = [
  "MRTACENULS",
  "POVIBEDFGH",
  "JZKOWQYXUV",
  "FGLPRSTCNA",
  "DHEMOVUXBI",
  "CZQKJYWNTS",
  "ALGIDRUMEP",
  "BFSVOTCHNZ",
  "EJXWYKUQRI",
  "NPDZGCAVLH",
].map((letters) => parseSentence([...letters].join(" "))!);
const sentenceAdvanceDelay = 1500;
type Mode = "alphabet" | "sentence" | "quiz-letters" | "quiz-sentence";

const initialActivity = { index: 0, position: 0 };

function useSentenceActivity(locale: Locale) {
  const [activities, setActivities] = useState({ ro: initialActivity, en: initialActivity });
  const update = useCallback((action: SetStateAction<typeof initialActivity>) => {
    setActivities((current) => ({
      ...current,
      [locale]: typeof action === "function" ? action(current[locale]) : action,
    }));
  }, [locale]);
  return [activities[locale], update] as const;
}

export default function PracticePage() {
  const { t, locale } = useLocale();
  const workspace = useRef<HTMLDivElement>(null);
  const camera = useRef<CameraPracticeHandle>(null);
  const [mode, setMode] = useState<Mode>("alphabet");
  const [selected, setSelected] = useState(0);
  const [alphabetRevision, setAlphabetRevision] = useState(0);
  const [cameraProgress, setCameraProgress] = useState<CameraLetterProgress | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const [leftHand, setLeftHand] = useState(false);
  const [finished, setFinished] = useState(false);
  const [practice, setPractice] = useSentenceActivity(locale);
  const [sentenceQuiz, setSentenceQuiz] = useSentenceActivity(locale);
  const [letterQuiz, setLetterQuiz] = useState(initialActivity);
  const [revealedTarget, setRevealedTarget] = useState<string | null>(null);
  const alphabetMode = mode === "alphabet";
  const quizMode = mode === "quiz-letters" || mode === "quiz-sentence";
  const guidedSentenceMode = mode === "sentence";
  const sentenceQuizMode = mode === "quiz-sentence";
  const activity = guidedSentenceMode ? practice : sentenceQuizMode ? sentenceQuiz : letterQuiz;
  const setActivity = guidedSentenceMode ? setPractice : sentenceQuizMode ? setSentenceQuiz : setLetterQuiz;
  const { index, position } = activity;
  const sequences = guidedSentenceMode ? practiceSentences[locale] : sentenceQuizMode ? quizSentences[locale] : letterQuizSets;
  const sequence = sequences[index % sequences.length];
  const targets = sequence.letters;
  const targetIndex = Math.min(position, targets.length - 1);
  const lesson = alphabetMode ? lessons[selected] : lessons[targets[targetIndex].charCodeAt(0) - 65];
  const activityFinished = alphabetMode ? finished : guidedSentenceMode && position === targets.length;
  // Keep the last target ID on completion so the camera can retain the confirmation.
  const targetId = alphabetMode ? `alphabet-${alphabetRevision}-${selected}`
    : `${mode}-${guidedSentenceMode || sentenceQuizMode ? `${locale}-` : ""}${index}-${targetIndex}`;
  const reading = cameraProgress?.targetId === targetId ? cameraProgress : null;
  const letterConfirmed = activityFinished || !!reading?.confirmed;
  const sequencePosition = position + Number(!activityFinished && letterConfirmed);
  const letterFraction = letterConfirmed ? 1 : reading?.fraction ?? 0;
  const solutionOpen = quizMode && revealedTarget === targetId;
  const showReference = !quizMode || solutionOpen;

  useEffect(() => {
    const url = new URL(window.location.href);
    const requested = url.searchParams.get("mod");
    if (requested === "propozitii") setMode("sentence");
    if (requested === "quizuri") setMode("quiz-letters");

    if (url.searchParams.has("camera")) {
      // Start from the homepage action once, without requesting the camera again on reload.
      const request = requestAnimationFrame(() => {
        url.searchParams.delete("camera");
        window.history.replaceState(null, "", url);
        camera.current?.open();
      });
      return () => cancelAnimationFrame(request);
    }
  }, []);

  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(progressKey) ?? "[]");
      if (Array.isArray(data)) {
        const verified = lessons.filter(({ letter }) => data.includes(letter)).map(({ letter }) => letter);
        setCompleted(verified);
        const next = lessons.findIndex(({ letter }) => !verified.includes(letter));
        if (next >= 0) setSelected(next);
      }
    } catch {
      // Practice remains available when browser storage is disabled.
    }
  }, []);

  useEffect(() => {
    if (!completed.length) return;
    try {
      localStorage.setItem(progressKey, JSON.stringify(completed));
    } catch {
      // Keep progress in memory if browser storage is unavailable.
    }
  }, [completed]);

  useEffect(() => {
    if (!guidedSentenceMode || !activityFinished || practice.index === sequences.length - 1) return;

    const timer = window.setTimeout(() => {
      setPractice((current) => current.index === practice.index && current.position === practice.position
        ? { index: current.index + 1, position: 0 }
        : current);
    }, sentenceAdvanceDelay);
    return () => window.clearTimeout(timer);
  }, [guidedSentenceMode, activityFinished, practice.index, practice.position, sequences.length, setPractice]);

  const confirmSign = useCallback((confirmedId: string, letter: string) => {
    if (confirmedId !== targetId || letter !== lesson.letter || activityFinished) return;
    if (!alphabetMode) {
      setActivity((current) => {
        if (current.position !== position || current.index !== index) return current;
        return quizMode && position + 1 === targets.length
          ? { index: index + 1, position: 0 }
          : { ...current, position: position + 1 };
      });
      return;
    }
    setCompleted((current) => current.includes(letter) ? current : [...current, letter]);
    if (selected === lessons.length - 1) setFinished(true);
    else setSelected(selected + 1);
  }, [targetId, lesson.letter, activityFinished, alphabetMode, quizMode, targets.length, setActivity, position, index, selected]);

  function changeMode(next: Mode) {
    if (next === mode) return;
    setRevealedTarget(null);
    setMode(next);
  }

  function openPractice(next: Mode) {
    changeMode(next);
    workspace.current?.focus({ preventScroll: true });
  }

  function selectLesson(index: number) {
    if (index === selected) return;
    setAlphabetRevision((current) => current + 1);
    setFinished(false);
    setSelected(index);
  }

  return (
    <div className={alphabetMode ? "practice-viewport" : undefined}>
      <SiteHeader>
        <button type="button" aria-pressed={alphabetMode} onClick={() => openPractice("alphabet")}><BookOpen size={16} /> {t("nav.alphabet")}</button>
        <button type="button" aria-pressed={mode === "sentence"} onClick={() => openPractice("sentence")}><MessageSquareText size={16} /> {t("nav.sentences")}</button>
        <button type="button" aria-pressed={quizMode} onClick={() => openPractice(quizMode ? mode : "quiz-letters")}><ListChecks size={16} /> {t("nav.quizzes")}</button>
        <Link href="/concurs"><Timer size={16} /> {t("nav.race")}</Link>
      </SiteHeader>
      <main>
        <div ref={workspace} tabIndex={-1} id="invata" className={alphabetMode ? "workspace viewport-workspace alphabet-workspace" : guidedSentenceMode ? "workspace sentence-workspace" : "workspace quiz-workspace"}>
          {quizMode && <div className="quiz-controls">
            <div className="quiz-mode-options" aria-label={t("practice.quizType")} role="group">
              <button type="button" className="example-button" aria-pressed={!sentenceQuizMode} onClick={() => changeMode("quiz-letters")}>{t("practice.letters")}</button>
              <button type="button" className="example-button" aria-pressed={sentenceQuizMode} onClick={() => changeMode("quiz-sentence")}>{t("nav.sentences")}</button>
            </div>
            <SentenceSequence sentence={sequence} prompt={sentenceQuizMode ? undefined : t("practice.quizPrompt")}
              position={sequencePosition} showStatus={false} />
          </div>}
          {guidedSentenceMode && <SentenceSequence sentence={sequence} position={sequencePosition}
            complete={activityFinished && practice.index === sequences.length - 1} />}

          <div className="lesson-grid" id="lectie">
            <CameraPractice ref={camera} targetId={targetId} letter={lesson.letter}
              finished={activityFinished}
              onCorrect={confirmSign} onProgress={setCameraProgress} />
            <section className="lesson-card" id="model-semn"
              aria-label={quizMode ? t("practice.signLetter", { letter: lesson.letter }) : t("practice.reference", { letter: lesson.letter })}>
              <div className={showReference ? "practice-media reference-art" : "practice-media quiz-question"}>
                {quizMode && <button type="button" className="secondary-button quiz-solution-button"
                  aria-expanded={solutionOpen}
                  onClick={() => setRevealedTarget(solutionOpen ? null : targetId)}>
                  <Lightbulb size={16} /> {solutionOpen ? t("practice.hideSolution") : t("practice.showSolution")}
                </button>}
                {showReference ? <>
                  <LetterFill className="reference-letter" key={targetId} letter={lesson.letter}
                    fraction={letterFraction} confirmed={letterConfirmed} announce />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={leftHand ? "left-hand" : undefined} src={`/asl/${lesson.letter}.svg`} alt={t("practice.handShape", { letter: lesson.letter })} />
                  <button className="hand-toggle" type="button" onClick={() => setLeftHand(!leftHand)}
                    aria-pressed={leftHand} aria-label={t("practice.leftHand")} title={t("practice.switchHand")}>
                    {leftHand ? "L" : "R"}
                  </button>
                </> : <LetterFill className="quiz-letter" key={targetId} letter={lesson.letter}
                  fraction={letterFraction} confirmed={letterConfirmed} announce />}
              </div>
            </section>
          </div>

          {alphabetMode && <section className="card alphabet-card" id="alfabet" aria-labelledby="alphabet-title">
            <div className="alphabet-heading"><h2 id="alphabet-title">{t("practice.alphabetTitle")}</h2><span>{t("practice.alphabetCount")}</span></div>
            <div className="alphabet-grid">
              {lessons.map(({ letter }, index) => {
                const isSelected = index === selected;
                const isCompleted = completed.includes(letter);
                return (
                  <button key={letter} className={`letter-button${isSelected ? " selected" : ""}${isCompleted ? " completed" : ""}`}
                    onClick={() => selectLesson(index)} aria-pressed={isSelected}
                    aria-label={t(isCompleted ? "practice.verifiedLetter" : "practice.letter", { letter })}>
                    <img className={leftHand ? "left-hand" : undefined} src={`/asl/${letter}.svg`} alt="" />
                    {isSelected
                      ? <LetterFill className="tile-letter" key={targetId} letter={letter} fraction={letterFraction} confirmed={letterConfirmed} />
                      : <span>{letter}</span>}
                    {isCompleted && <i aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </section>}
        </div>
      </main>
    </div>
  );
}
