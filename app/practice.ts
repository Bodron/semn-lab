import type { Category, Landmark, NormalizedLandmark } from "@mediapipe/tasks-vision";

type Layer = { weights: number[][]; biases: number[] };
export type Classifier = { letters: string; layers: Layer[] };
type OrientationIssue = "palm" | "side" | "down" | "up";
export type SignProgress = {
  status: "searching" | "holding" | "motion" | "orientation" | "correct";
  fraction: number;
  orientation?: OrientationIssue;
};

type Point = { x: number; y: number };
type PalmPosition = Point & { size: number };
type MotionSample = Point & { at: number; palm: number; ready: boolean; canStart: boolean };

const practiceHoldMs = 480;
const raceHoldMs = 220;
const clearRaceHoldMs = 145;
const maxFrameGap = 200;
const maxPoseSampleCredit = 75;
const minPoseSamples = 4;
const searching: SignProgress = { status: "searching", fraction: 0 };
const motion: SignProgress = { status: "motion", fraction: 0 };
const correct: SignProgress = { status: "correct", fraction: 1 };

const jTrajectories = [
  [{ x: 1, y: 0 }, { x: 1, y: .56 }, { x: .87, y: .83 }, { x: .65, y: 1 }, { x: .35, y: .95 }, { x: .13, y: .79 }, { x: 0, y: .58 }],
  [{ x: 1, y: 0 }, { x: .95, y: .51 }, { x: .78, y: .8 }, { x: .52, y: .98 }, { x: .24, y: 1 }, { x: 0, y: .89 }],
];

export async function loadClassifier() {
  const response = await fetch("/vision/asl-classifier.json");
  if (!response.ok) throw new Error("ASL classifier could not be loaded");
  return await response.json() as Classifier;
}

export function classify(hand: NormalizedLandmark[], aspect: number, model: Classifier) {
  const wrist = hand[0];
  const middle = hand[9];
  const scale = Math.hypot(middle.x - wrist.x, (middle.y - wrist.y) / aspect, middle.z - wrist.z);
  if (scale < .015 || hand.some(({ x, y }) => x < -.02 || x > 1.02 || y < -.02 || y > 1.02)) return null;

  let values = hand.flatMap(({ x, y, z }) => [
    (x - wrist.x) / scale,
    (y - wrist.y) / (aspect * scale),
    (z - wrist.z) / scale,
  ]);

  for (const [index, { weights, biases }] of model.layers.entries()) {
    const hidden = index < model.layers.length - 1;
    values = weights.map((row, neuron) => {
      const sum = row.reduce((total, weight, feature) => total + weight * values[feature], biases[neuron]);
      return hidden ? Math.max(sum, 0) : sum;
    });
  }

  const best = Math.max(...values);
  const probabilities = values.map((score) => Math.exp(score - best));
  const total = probabilities.reduce((sum, score) => sum + score, 0);
  const winner = values.indexOf(best);
  const runnerUp = Math.max(...probabilities.filter((_, index) => index !== winner));
  return { letter: model.letters[winner], confidence: 1 / total, margin: (1 - runnerUp) / total };
}

function fingerExtension(points: Landmark[], base: number) {
  const a = points[base];
  const b = points[base + 1];
  const c = points[base + 3];
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const dot = u.x * v.x + u.y * v.y + u.z * v.z;
  return -dot / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z) || 1);
}

function extended(points: Landmark[], base: number) {
  return fingerExtension(points, base) > .78;
}

function hasSidewaysShape(letter: string, hand: Landmark[]) {
  const extendedFingers = letter === "G" ? [5] : [5, 9];
  const foldedFingers = letter === "G" ? [9, 13, 17] : [13, 17];
  const extensionNeeded = letter === "G" ? .38 : .65;
  return extendedFingers.every((base) => fingerExtension(hand, base) > extensionNeeded)
    && foldedFingers.every((base) => fingerExtension(hand, base) < .68);
}

function hasMatchingShape(letter: string, hand: Landmark[]) {
  if (letter === "G" || letter === "H") {
    if (!hasSidewaysShape(letter, hand)) return false;
  }
  if (!"HUV".includes(letter)) return true;

  const distance = (a: number, b: number) => Math.hypot(
    hand[a].x - hand[b].x, hand[a].y - hand[b].y, hand[a].z - hand[b].z,
  );
  const palm = distance(0, 9);
  if (palm === 0) return false;
  // V needs separated fingertips. H and U keep them close together.
  const spread = distance(8, 12) / palm;
  return letter === "V" ? spread >= .30 : spread <= .50;
}

function isOpenCurve(hand: Landmark[]) {
  function distance(a: number, b: number) {
    return Math.hypot(hand[a].x - hand[b].x, hand[a].y - hand[b].y, hand[a].z - hand[b].z);
  }
  const palm = distance(0, 9);
  return distance(4, 8) > .62 * palm && distance(4, 12) > .62 * palm &&
    distance(8, 20) < .68 * palm &&
    [5, 9, 13, 17].every((base) => {
      const bend = fingerExtension(hand, base);
      return bend > .15 && bend < .92;
    });
}

function hasCrossedFingers(hand: NormalizedLandmark[], world: Landmark[], aspect: number) {
  if (!extended(world, 5) || !extended(world, 9)) return false;
  const baseX = hand[5].x - hand[9].x;
  const baseY = (hand[5].y - hand[9].y) / aspect;
  const tipX = hand[8].x - hand[12].x;
  const tipY = (hand[8].y - hand[12].y) / aspect;
  return baseX * tipX + baseY * tipY < 0;
}

function palmFacing(hand: NormalizedLandmark[], aspect: number, handedness?: Category) {
  if (!handedness || handedness.score < .75) return null;
  const side = handedness.categoryName;
  if (side !== "Left" && side !== "Right") return null;
  const wrist = hand[0];
  const index = hand[5];
  const pinky = hand[17];
  const ax = index.x - wrist.x;
  const ay = (index.y - wrist.y) / aspect;
  const bx = pinky.x - wrist.x;
  const by = (pinky.y - wrist.y) / aspect;
  const sizeSquared = Math.max(ax * ax + ay * ay, bx * bx + by * by, (ax - bx) ** 2 + (ay - by) ** 2);
  if (sizeSquared < .0002) return null;

  // The winding of wrist → index knuckle → pinky knuckle reverses with
  // handedness. Normalize its projected area so an oblique palm can still pass.
  return (side === "Left" ? 1 : -1) * (ax * by - ay * bx) / sizeSquared;
}

function verticalDirection(hand: Landmark[], from: number, to: number) {
  const a = hand[from];
  const b = hand[to];
  return (b.y - a.y) / (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1);
}

function checkOrientation(letter: string, hand: Landmark[], facing: number | null): OrientationIssue | undefined {
  if (letter === "G" || letter === "H") {
    if (Math.abs(verticalDirection(hand, 5, 8)) > .72) return "side";
    return;
  }
  if (letter === "P" || letter === "Q") {
    const finger = letter === "P" ? 9 : 5;
    if (verticalDirection(hand, finger, finger + 3) < (letter === "Q" ? .15 : .22)) return "down";
    return;
  }

  const allowProfile = "CDJKOX".includes(letter);
  if (facing !== null && facing < (allowProfile ? -.14 : .045)) return "palm";
  if ("BDFIKLRUVW".includes(letter) && verticalDirection(hand, 0, 9) > -.22) return "up";
}

function resample(points: Point[]): Point[] {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }

  let edge = 1;
  return Array.from({ length: 16 }, (_, index) => {
    const distance = lengths[lengths.length - 1] * index / 15;
    while (edge < lengths.length - 1 && lengths[edge] < distance) edge++;
    const f = (distance - lengths[edge - 1]) / (lengths[edge] - lengths[edge - 1] || 1);
    const start = points[edge - 1];
    const end = points[edge];
    return { x: start.x + f * (end.x - start.x), y: start.y + f * (end.y - start.y) };
  });
}

const jTemplates = jTrajectories.map(resample);

function matchesJ(samples: MotionSample[]) {
  const start = samples[0];
  const end = samples[samples.length - 1];
  if (!start.canStart || end.at - start.at < 260 || samples.length < 6 ||
      samples.filter(({ ready }) => ready).length < samples.length * .5) return false;

  const xs = samples.map(({ x }) => x);
  const ys = samples.map(({ y }) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  if (width < start.palm * .28 || height < start.palm * .48 ||
      height / width > 3.5 || width / height > 4) return false;

  const path = resample(samples.map(({ x, y }) => ({
    x: (x - left) / width,
    y: (y - top) / height,
  })));
  return jTemplates.some((reference) => [false, true].some((mirrored) => {
    const error = path.reduce((sum, point, index) => sum + Math.hypot(
      (mirrored ? 1 - point.x : point.x) - reference[index].x,
      point.y - reference[index].y,
    ), 0);
    return error / path.length < .18;
  }));
}

function followsStroke(samples: MotionSample[], from: number, to: number) {
  const start = samples[from];
  const dx = samples[to].x - start.x;
  const dy = samples[to].y - start.y;
  const squaredLength = dx * dx + dy * dy;
  let furthest = 0;
  for (let i = from + 1; i < to; i++) {
    const x = samples[i].x - start.x;
    const y = samples[i].y - start.y;
    const along = (x * dx + y * dy) / squaredLength;
    const across = (x * dy - y * dx) / squaredLength;
    if (along < furthest - .28 || along > 1.28 || Math.abs(across) > .28) return false;
    furthest = Math.max(furthest, along);
  }
  return true;
}

function matchesZ(samples: MotionSample[]) {
  const start = samples[0];
  const last = samples.length - 1;
  const end = samples[last];
  if (!start.canStart || samples.length < 4 || end.at - start.at < 140 ||
      samples.filter(({ ready }) => ready).length < samples.length * .55) return false;

  // Find the two turns. The horizontal strokes can be slanted and either
  // direction is accepted so the same check works for a mirrored gesture.
  for (let upper = 1; upper < last - 1; upper++) {
    const first = samples[upper];
    const top = Math.abs(first.x - start.x);
    if (top < start.palm * .32 || Math.abs(first.y - start.y) > top * .55) continue;
    const direction = Math.sign(first.x - start.x);
    for (let lower = upper + 1; lower < last; lower++) {
      const second = samples[lower];
      const diagonal = (first.x - second.x) * direction;
      const drop = second.y - first.y;
      const bottom = (end.x - second.x) * direction;
      if (diagonal < start.palm * .32 || bottom < start.palm * .32 ||
          drop < Math.max(start.palm * .22, diagonal * .18) || drop > diagonal * 2.4 ||
          Math.abs(end.y - second.y) > bottom * .55 ||
          Math.min(top, diagonal, bottom) < Math.max(top, diagonal, bottom) * .42) continue;

      if (followsStroke(samples, 0, upper) && followsStroke(samples, upper, lower) &&
          followsStroke(samples, lower, last)) return true;
    }
  }
  return false;
}

export function locatePalm(hand: NormalizedLandmark[], aspect: number): PalmPosition {
  const wrist = hand[0];
  const knuckle = hand[9];
  return {
    x: (wrist.x + knuckle.x) / 2,
    y: (wrist.y + knuckle.y) / (2 * aspect),
    size: Math.hypot(knuckle.x - wrist.x, (knuckle.y - wrist.y) / aspect),
  };
}

export function createSignCheck(letter: string, model: Classifier, { race = false, repeatFrom }: {
  race?: boolean;
  repeatFrom?: PalmPosition;
} = {}) {
  const stableDuration = race ? (repeatFrom ? 240 : raceHoldMs) : practiceHoldMs * (repeatFrom ? .75 : 1);
  // These pairs can still score highly when the thumb is hard to see.
  const canConfirmEarly = race && !repeatFrom && !"KMNV".includes(letter);
  let lastAccepted: number | null = null;
  let heldMs = 0;
  let clearMs = 0;
  let samples = 0;
  let clearSamples = 0;
  let skippedSample = false;
  let movedSince: number | null = null;
  let lastFrame = -Infinity;
  let trail: MotionSample[] = [];

  function reset() {
    lastAccepted = null;
    heldMs = 0;
    clearMs = 0;
    samples = 0;
    clearSamples = 0;
    skippedSample = false;
    movedSince = null;
    trail = [];
  }

  function pausePose(now: number): SignProgress {
    if (lastAccepted === null || skippedSample || now - lastAccepted > 95) {
      reset();
      return searching;
    }
    // A single uncertain frame neither earns progress nor erases a steady pose.
    skippedSample = true;
    clearMs = 0;
    clearSamples = 0;
    movedSince = null;
    return { status: "holding", fraction: Math.min(.95, heldMs / stableDuration) };
  }

  return (now: number, hand?: NormalizedLandmark[], world?: Landmark[], aspect = 1, handedness?: Category): SignProgress => {
    if (now - lastFrame > maxFrameGap) reset();
    lastFrame = now;

    if (letter === "Z" && trail.length && now - trail[trail.length - 1].at > maxFrameGap) trail = [];
    if (!hand || !world) {
      // Keep the Z through brief landmark dropouts during a turn.
      if (letter === "Z") return searching;
      if (letter === "J") {
        reset();
        return searching;
      }
      return pausePose(now);
    }

    const orientation = letter === "Z" ? undefined : checkOrientation(letter, world, palmFacing(hand, aspect, handedness));

    if (letter === "J" || letter === "Z") {
      const tip = hand[letter === "J" ? 20 : 8];
      const armed = letter === "Z"
        ? fingerExtension(world, 5) > .62 && [9, 13, 17].every((base) => !extended(world, base))
        : extended(world, 17) && [5, 9, 13].every((base) => !extended(world, base));
      const palm = Math.hypot(hand[9].x - hand[0].x, (hand[9].y - hand[0].y) / aspect);
      if (palm < .018) {
        if (letter === "J") reset();
        return searching;
      }

      trail = trail.filter(({ at }) => now - at < (letter === "Z" ? 2600 : 1800));
      trail.push({ x: tip.x, y: tip.y / aspect, at: now, palm, ready: armed, canStart: armed && !orientation });
      if (letter === "Z") {
        for (let i = 0; i <= trail.length - 4; i++) {
          if (trail[i].canStart && matchesZ(trail.slice(i))) return correct;
        }
        return motion;
      }
      for (let i = 0; i < trail.length - 5; i += 2) {
        if (matchesJ(trail.slice(i))) return correct;
      }
      return orientation && armed && !trail.some(({ canStart }) => canStart)
        ? { status: "orientation", fraction: 0, orientation }
        : motion;
    }

    if (orientation) {
      reset();
      return { status: "orientation", fraction: 0, orientation };
    }

    const result = classify(hand, aspect, model);
    const openCurve = letter === "C" && isOpenCurve(world);
    const crossedFingers = letter === "R" && hasCrossedFingers(hand, world, aspect);
    const confidenceNeeded = openCurve ? .55 : crossedFingers ? .7 : .8;
    const marginNeeded = openCurve ? .1 : .32;
    if (result?.letter !== letter || !hasMatchingShape(letter, world)) {
      reset();
      return searching;
    }

    if (result.confidence < confidenceNeeded || result.margin < marginNeeded) return pausePose(now);

    const credit = lastAccepted === null || skippedSample ? 0 : Math.min(now - lastAccepted, maxPoseSampleCredit);
    lastAccepted = now;
    skippedSample = false;
    heldMs += credit;
    samples++;
    if (canConfirmEarly && result.confidence >= .95 && result.margin >= .86) {
      if (clearSamples > 0) clearMs += credit;
      clearSamples++;
    } else {
      clearMs = 0;
      clearSamples = 0;
    }
    const held = heldMs / stableDuration;
    const clear = Math.min(clearMs / clearRaceHoldMs, clearSamples / minPoseSamples);
    let moved = 0;
    if (repeatFrom) {
      // A short shift can mark off a repeated sign while the hand keeps its shape.
      const palm = locatePalm(hand, aspect);
      const distance = Math.hypot(palm.x - repeatFrom.x, palm.y - repeatFrom.y);
      if (distance >= .30 * Math.max(palm.size, repeatFrom.size)) {
        movedSince ??= now;
        moved = (now - movedSince) / (race ? 100 : 120);
      } else {
        movedSince = null;
      }
    }
    const fraction = Math.min(1, samples / minPoseSamples, Math.max(held, clear, moved));
    return fraction === 1 ? correct : { status: "holding", fraction };
  };
}
