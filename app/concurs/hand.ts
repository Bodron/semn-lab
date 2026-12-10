import { Group, MathUtils, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { alphabetHandUrl, disposeHandMaterials, lightHand, loadHandModel } from "../hand-model";
import { makeBurgundySignet, makeSapphireRing } from "./hand-ring";
import { getHandSignPoses, traceHandSign } from "./hand-search";
import type { SkinId } from "../shop/skins";

export const handPoseBlendMs = 360;
export const handSignStrokeMs = 680;
const fullHdPixels = 1920 * 1080;

export async function mountRaceHand(container: HTMLDivElement, signal: AbortSignal,
  onVisible: (visible: boolean) => void, skin: SkinId = "graphite") {
  const model = await loadHandModel(alphabetHandUrl, signal);
  if (!model) return;
  const { hand } = model;
  const influences = hand.morphTargetInfluences;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");

  function disposeHand() {
    hand.geometry.dispose();
    disposeHandMaterials(hand);
  }
  if (signal.aborted || !influences || !hand.morphTargetDictionary || !hand.userData.raceBounds) {
    disposeHand();
    return;
  }
  const weights = influences;

  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) {
    disposeHand();
    return;
  }
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context });
  } catch (error) {
    disposeHand();
    throw error;
  }
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const releaseLighting = lightHand(scene, hand, container, renderer, skin);
  const turntable = new Group();
  turntable.add(hand);
  scene.add(turntable);
  const sapphireRing = makeSapphireRing(hand);
  const signet = makeBurgundySignet(hand);
  const camera = new PerspectiveCamera(36, 1, 0.1, 40);
  camera.position.set(0.14, 0.36, 6.9);
  camera.lookAt(0, 0, 0);

  const poses = getHandSignPoses(hand);
  const fromWeights = new Float32Array(weights.length);
  const fromRotation = turntable.quaternion.clone();
  const fromPosition = new Vector3();
  const strokePosition = new Vector3();
  let fromScale = 1;
  let fromHeight = 0;
  let letter: string | undefined;
  let target = poses.A;
  let startedAt = 0;
  let tracing = false;
  let frame = 0;
  let lost = false;
  let visible = false;
  let width = 0;
  let height = 0;

  function applyPose(blend: number, stroke: number) {
    for (let index = 0; index < weights.length; index++) {
      weights[index] = MathUtils.lerp(fromWeights[index], index === target.index ? 1 : 0, blend);
    }
    hand.scale.setScalar(MathUtils.lerp(fromScale, target.scale, blend));
    hand.position.y = MathUtils.lerp(fromHeight, target.height, blend);
    turntable.quaternion.slerpQuaternions(fromRotation, target.rotation, blend);
    strokePosition.set(0, 0, 0);
    const twist = tracing && letter ? traceHandSign(letter, stroke, strokePosition) : 0;
    turntable.position.copy(fromPosition).lerp(strokePosition, blend);
    turntable.rotateZ(twist);
    sapphireRing.update();
    signet.update();
  }

  function render() {
    if (lost || !width || !height || !letter) return;
    renderer.render(scene, camera);
    if (!visible) {
      visible = true;
      onVisible(true);
    }
  }

  function animate(now: number) {
    const elapsed = now - startedAt;
    const blend = MathUtils.smootherstep(elapsed, 0, handPoseBlendMs);
    const stroke = tracing ? MathUtils.smoothstep(elapsed, 240, handSignStrokeMs) : 0;
    applyPose(blend, stroke);
    render();
    frame = elapsed < (tracing ? handSignStrokeMs : handPoseBlendMs) ? requestAnimationFrame(animate) : 0;
  }

  function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.zoom = Math.min(1, camera.aspect / 0.85);
    camera.updateProjectionMatrix();
    const pixelRatio = Math.min(window.devicePixelRatio, 2, Math.sqrt(fullHdPixels / (width * height)));
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    render();
  }

  function loseContext(event: Event) {
    event.preventDefault();
    lost = true;
    visible = false;
    cancelAnimationFrame(frame);
    onVisible(false);
  }

  function restoreContext() {
    lost = false;
    applyPose(1, tracing ? 1 : 0);
    resize();
  }

  container.appendChild(canvas);
  canvas.addEventListener("webglcontextlost", loseContext);
  canvas.addEventListener("webglcontextrestored", restoreContext);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    setPose(next: string, reduced: boolean) {
      if (letter === next && next !== "J" && next !== "Z" && !reduced) return;
      cancelAnimationFrame(frame);
      const first = letter === undefined;
      letter = next;
      target = poses[next] ?? poses.A;
      tracing = !reduced && (next === "J" || next === "Z");
      if (first || reduced || lost) {
        applyPose(1, 0);
        render();
        if (!tracing || lost) return;
      }
      fromWeights.set(weights);
      fromRotation.copy(turntable.quaternion);
      fromPosition.copy(turntable.position);
      fromScale = hand.scale.x;
      fromHeight = hand.position.y;
      startedAt = performance.now();
      frame = requestAnimationFrame(animate);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", loseContext);
      canvas.removeEventListener("webglcontextrestored", restoreContext);
      sapphireRing.dispose();
      signet.dispose();
      disposeHand();
      releaseLighting?.();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
