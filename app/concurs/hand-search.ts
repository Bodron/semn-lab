import { Euler, Group, MathUtils, Mesh, PerspectiveCamera, Quaternion, Spherical, Vector3 } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { searchCameraDuration, searchCueAt, searchSettleDuration, type SearchRun } from "./search-timing";

const orbitRadius = 7;
const orbitPolar = 1.48;
const orbitSpeed = 2 * Math.PI / 4800;
const matchupAzimuth = -0.14;
const matchupRadius = 7.65;
const wristAngles: Record<string, [number, number]> = {
  C: [0.76, 0], D: [0.30, 0], G: [0.75, 1.42], H: [0.63, 1.42],
  K: [0.24, 0], O: [0.80, 0], P: [0.36, -2.46], Q: [0.73, 2.70],
  X: [0.32, 0], Z: [0.20, 0],
};

export function traceHandSign(letter: string, progress: number, position: Vector3) {
  position.set(0, 0, 0);
  if (letter === "J") {
    position.set(-0.15 * progress, -0.36 * Math.sin(progress * 2.3), 0);
    return 0.68 * progress;
  }
  if (letter === "Z") {
    const line = progress * 3;
    const first = MathUtils.smoothstep(line, 0, 1);
    const diagonal = MathUtils.smoothstep(line, 1, 2);
    const last = MathUtils.smoothstep(line, 2, 3);
    position.set((first - diagonal + last) * 0.62 - 0.31, 0.17 - diagonal * 0.34, 0);
  }
  return 0;
}

export function getHandSignPoses(hand: Mesh) {
  const indices = hand.morphTargetDictionary!;
  const bounds: Record<string, [number, number]> = hand.userData.raceBounds;
  return Object.fromEntries(Object.entries(bounds).map(([letter, [bottom, top]]) => {
    const scale = Math.min(1, 3.45 / (top - bottom));
    const [yaw, tilt] = wristAngles[letter] ?? [0.16, 0];
    return [letter, {
      scale,
      height: -(bottom + top) * scale / 2,
      rotation: new Quaternion().setFromEuler(new Euler(-0.05, yaw, tilt, "YXZ")),
      index: indices[letter],
    }];
  }));
}

export function createHandSearch(hand: Mesh, turntable: Group, camera: PerspectiveCamera, controls: OrbitControls) {
  const weights = hand.morphTargetInfluences!;
  const indices = hand.morphTargetDictionary!;
  const signs = getHandSignPoses(hand);
  const wristTwistAxis = new Vector3(0, 0, 1);
  const orbitAxis = new Vector3(0, 1, 0);
  const fromTarget = new Vector3();
  const fromOrbit = new Spherical();
  const orbit = new Spherical();
  const fromRotation = new Quaternion();
  const previousRotation = new Quaternion();
  const traceRotation = new Quaternion();
  const signRotation = new Quaternion();
  const previousPosition = new Vector3();
  const tracePosition = new Vector3();
  let run: SearchRun | undefined;
  let reduced = false;
  let complete = false;
  let fromLift = 0;
  let fromHeight = 0;
  let lastStaticSign: string | undefined;

  function orbitTravel(elapsed: number) {
    const start = Math.min(elapsed / searchCameraDuration, 1);
    const acceleration = searchCameraDuration * start ** 3 * (1 - start / 2);
    return (acceleration + Math.max(0, elapsed - searchCameraDuration)) * orbitSpeed;
  }

  function placeCamera(elapsed: number, entry: number, settleAt: number) {
    const end = Math.max(0, (elapsed - settleAt) / searchSettleDuration);
    const travel = orbitTravel(Math.min(elapsed, settleAt));
    // Preserve the orbit direction while easing to a stop.
    const brake = searchSettleDuration * (end - end ** 3 * (1 - end / 2)) * orbitSpeed;
    const settle = MathUtils.smootherstep(end, 0, 1);
    const rise = Math.sin(travel) * (1 - settle);
    orbit.set(
      MathUtils.lerp(fromOrbit.radius, MathUtils.lerp(orbitRadius, matchupRadius, settle) - 0.13 * rise, entry),
      MathUtils.lerp(fromOrbit.phi, orbitPolar + 0.065 * rise, entry),
      fromOrbit.theta + travel + brake,
    );
    controls.target.copy(fromTarget).multiplyScalar(1 - entry);
    camera.position.setFromSpherical(orbit).add(controls.target);
    camera.lookAt(controls.target);
  }

  function placeSign(letter: string, previousLetter: string, time: number, settling: boolean, first: boolean, facing: number) {
    const sign = signs[letter];
    const previous = signs[previousLetter];
    const blend = reduced ? 1 : MathUtils.smootherstep(time, 0, settling ? 0.82 : 0.91);
    weights.fill(0);
    if (previous.index !== undefined) weights[previous.index] = 1 - blend;
    if (sign.index !== undefined) weights[sign.index] += blend;
    hand.position.y = MathUtils.lerp(previous.height, sign.height, blend);
    hand.scale.setScalar(MathUtils.lerp(previous.scale, sign.scale, blend));

    const prevTwist = first ? 0 : traceHandSign(previousLetter, reduced ? 0 : 1, previousPosition);
    const stroke = reduced ? 0 : MathUtils.smootherstep(time, 0.43, 1);
    const twist = traceHandSign(letter, stroke, tracePosition);
    previousRotation.copy(previous.rotation).multiply(traceRotation.setFromAxisAngle(wristTwistAxis, prevTwist));
    signRotation.setFromAxisAngle(orbitAxis, facing).multiply(sign.rotation);
    turntable.quaternion.slerpQuaternions(previousRotation, signRotation, blend);
    turntable.rotateZ(twist);
    if (first) previousPosition.set(0, 0, 0);
    turntable.position.copy(previousPosition).lerp(tracePosition, blend);
  }

  function advance(now: number) {
    if (!run || complete) return false;
    const settleAt = run.settleAt;
    const elapsed = MathUtils.clamp(now - run.startedAt, 0, settleAt + searchSettleDuration);
    complete = elapsed >= settleAt + searchSettleDuration;
    const settling = elapsed >= settleAt;
    const cue = searchCueAt(run, settling ? settleAt - 1 : elapsed);
    const letter = settling ? "V" : cue.letter;
    if (reduced && letter === lastStaticSign) return false;

    const entry = MathUtils.smootherstep(elapsed, 0, searchCameraDuration);
    if (reduced) {
      camera.position.setFromSpherical(orbit.set(matchupRadius, orbitPolar, matchupAzimuth));
      controls.target.set(0, 0, 0);
      camera.lookAt(controls.target);
    } else {
      placeCamera(elapsed, entry, settleAt);
    }

    if (elapsed >= searchCameraDuration || reduced) {
      const time = settling ? (elapsed - settleAt) / searchSettleDuration : (elapsed - cue.start) / cue.duration;
      const facing = settling && !reduced
        ? fromOrbit.theta + orbitTravel(settleAt) + searchSettleDuration * orbitSpeed / 2 - matchupAzimuth : 0;
      placeSign(letter, settling ? cue.letter : cue.previous, time, settling, !settling && cue.start === searchCameraDuration, facing);
      lastStaticSign = letter;
      return true;
    }

    const firstSign = signs[cue.letter];
    const blend = MathUtils.smootherstep(elapsed, searchCameraDuration * 0.23, searchCameraDuration * 0.94);
    weights.fill(0);
    weights[indices.Point] = 1 - blend;
    if (firstSign.index !== undefined) weights[firstSign.index] = blend;
    turntable.quaternion.slerpQuaternions(fromRotation, firstSign.rotation, entry);
    turntable.position.y = fromLift * (1 - entry);
    hand.position.y = MathUtils.lerp(fromHeight, firstSign.height, blend);
    hand.scale.setScalar(MathUtils.lerp(1, firstSign.scale, blend));
    return true;
  }

  return {
    get active() { return run !== undefined; },
    get complete() { return complete; },
    get pointingWeight() { return weights[indices.Point]; },
    start(next: SearchRun, reduceMotion: boolean) {
      if (run) return;
      run = next;
      reduced = reduceMotion;
      controls.enabled = false;
      controls.cursorStyle = "auto";
      fromTarget.copy(controls.target);
      fromOrbit.setFromVector3(camera.position.clone().sub(fromTarget));
      fromRotation.copy(turntable.quaternion).multiply(hand.quaternion);
      turntable.quaternion.copy(fromRotation);
      hand.quaternion.identity();
      fromLift = turntable.position.y;
      fromHeight = hand.position.y;
    },
    advance,
  };
}
