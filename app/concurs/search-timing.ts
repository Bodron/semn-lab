export const searchCameraDuration = 900;
export const searchSettleDuration = 900;
const minimumSearchDuration = 1800;

type SignCue = { letter: string; start: number; duration: number };

type SearchOrder = {
  cues: SignCue[];
  cycleDuration: number;
};

export type SearchRun = SearchOrder & { startedAt: number; settleAt: number };

export function createSearchRun(startedAt: number): SearchRun {
  const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ").filter((letter) => letter !== "V");
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  let cycleDuration = 0;
  const cues = letters.map((letter) => {
    const start = cycleDuration;
    const duration = "JZ".includes(letter) ? 540 : "GHIPQR".includes(letter) ? 380 : 270;
    cycleDuration += duration;
    return { letter, start, duration };
  });
  const order = { cues, cycleDuration };
  const current = searchCueAt(order, minimumSearchDuration);
  let settleAt = current.start + current.duration;
  for (let i = 0; i < 3; i++) {
    const next = searchCueAt(order, settleAt);
    settleAt = next.start + next.duration;
  }
  return { ...order, startedAt, settleAt };
}

export function searchCueAt(run: SearchOrder, elapsed: number) {
  const offset = Math.max(0, elapsed - searchCameraDuration);
  const cycle = Math.floor(offset / run.cycleDuration);
  const localTime = offset - cycle * run.cycleDuration;
  const index = run.cues.findIndex(({ start, duration }) => localTime < start + duration);
  const cue = run.cues[index];
  return {
    letter: cue.letter,
    previous: index === 0 && cycle === 0 ? cue.letter : run.cues.at(index - 1)!.letter,
    start: searchCameraDuration + cycle * run.cycleDuration + cue.start,
    duration: cue.duration,
  };
}

export function searchFallbackLetter(run: SearchRun, elapsed: number) {
  if (elapsed < searchCameraDuration) return undefined;
  if (elapsed >= run.settleAt) return "V";
  return searchCueAt(run, elapsed).letter;
}
