import { AnimationMixer, Euler, Group, MathUtils, Matrix4, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ConvexHull } from "three/addons/math/ConvexHull.js";
import { createHandSearch } from "./concurs/hand-search";
import type { SearchRun } from "./concurs/search-timing";
import { alphabetHandUrl, disposeHandMaterials, lightHand, loadHandModel } from "./hand-model";
import type { SkinId } from "./shop/skins";

export type HandPose = "alphabet" | "point";

const pointingStart = new Quaternion().setFromEuler(new Euler(-0.15, -2.34, -0.32, "YZX"));
const pointingRest = new Quaternion().setFromEuler(new Euler(0.83, -0.83, -1.60, "YZX"));
const pointingDuration = 1.2;

function getPoseOutline(hand: Mesh) {
  const positions = Array.from({ length: hand.geometry.getAttribute("position").count },
    (_, index) => hand.getVertexPosition(index, new Vector3()));
  const hull = new ConvexHull().setFromPoints(positions);
  return new Set(hull.faces.flatMap((face) => [0, 1, 2].map((edge) => face.getEdge(edge).head().point)));
}

export async function mountHandScene(
  container: HTMLDivElement,
  onVisibilityChange: (visible: boolean) => void,
  signal: AbortSignal,
  pose: HandPose,
  onIntroComplete?: () => void,
  skin: SkinId = "graphite",
) {
  const pointing = pose === "point";
  const model = await loadHandModel(pointing ? alphabetHandUrl : "/asl/hand-abl.glb", signal);
  if (!model) return;
  const { hand, animations } = model;

  function releaseAsset() {
    hand.geometry.dispose();
    disposeHandMaterials(hand);
  }
  if (signal.aborted) {
    releaseAsset();
    return;
  }
  if (pointing) {
    const target = hand.morphTargetDictionary?.Point;
    if (target === undefined || !hand.morphTargetInfluences) {
      releaseAsset();
      return;
    }
    hand.morphTargetInfluences[target] = 1;
  }
  const outline = pointing ? getPoseOutline(hand) : undefined;

  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) {
    releaseAsset();
    return;
  }
  const context = gl;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context });
  } catch (error) {
    releaseAsset();
    throw error;
  }
  renderer.setClearColor(0, 0);
  canvas.setAttribute("aria-hidden", "true");

  const scene = new Scene();
  const releaseLighting = lightHand(scene, hand, container, renderer, skin);
  const turntable = new Group();
  turntable.add(hand);
  if (pointing) {
    hand.rotation.y = 2.30;
    turntable.quaternion.copy(pointingStart);
  } else {
    turntable.rotation.set(-0.05, -0.24, -0.08);
  }
  const initialYaw = turntable.rotation.y;
  scene.add(turntable);

  const mixer = new AnimationMixer(turntable);
  const clip = animations[0];
  if (clip && !pointing) mixer.clipAction(clip).play();

  // Leave room to orbit around the extended fingers from any side.
  const camera = new PerspectiveCamera(39, 1, 0.1, 40);
  if (pointing) {
    camera.position.set(-0.20, 0.48, 5.4);
  } else {
    camera.position.set(0.20, 0.35, 6.65);
  }
  const controls = new OrbitControls(camera, container);
  container.style.touchAction = "pan-y pinch-zoom";
  if (pointing) controls.target.set(0, -0.03, 0);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.rotateSpeed = 0.78;
  controls.cursorStyle = "grab";
  controls.update();
  const search = pointing ? createHandSearch(hand, turntable, camera, controls) : undefined;
  const viewFromHand = new Matrix4();
  const viewPoint = new Vector3();
  const halfFovTangent = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const rotateByKey: Record<string, () => void> = {
    ArrowLeft: () => controls.rotateLeft(0.16),
    ArrowRight: () => controls.rotateLeft(-0.16),
    ArrowUp: () => controls.rotateUp(0.16),
    ArrowDown: () => controls.rotateUp(-0.16),
  };
  function onKeyDown(event: KeyboardEvent) {
    const rotate = rotateByKey[event.key];
    if (controls.enabled && rotate && Object.hasOwn(rotateByKey, event.key)) {
      event.preventDefault();
      rotate();
    }
  }
  container.addEventListener("keydown", onKeyDown);

  let playing = false;
  let interacting = false;
  let contextLost = false;
  let hasFrame = false;
  let frameChecks = 0;
  let viewWidth = 0;
  let viewHeight = 0;
  let elapsed = 0;
  let previousFrame = 0;

  function animate(now: number) {
    if (search?.active) {
      if (search.advance(now)) render();
      if (search.complete) updateAnimation();
      return;
    }
    const delta = (now - (previousFrame || now)) / 1000;
    previousFrame = now;
    if (pointing) {
      elapsed += delta;
      const remaining = Math.max(0, 1 - elapsed / pointingDuration);
      const progress = 1 - remaining ** 3;
      turntable.quaternion.slerpQuaternions(pointingStart, pointingRest, progress);
      render();
      if (elapsed >= pointingDuration) {
        updateAnimation();
        onIntroComplete?.();
      }
      return;
    }
    const step = Math.min(delta, 0.05);
    elapsed += step;
    mixer.update(step);
    turntable.rotation.y = initialYaw + Math.sin(elapsed * 0.72) * 0.31;
    turntable.position.y = Math.sin(elapsed * 1.3) * 0.055;
    render();
  }

  function updateAnimation() {
    previousFrame = 0;
    const moving = search?.active
      ? !search.complete
      : playing && !interacting && (!pointing || elapsed < pointingDuration);
    renderer.setAnimationLoop(moving && !contextLost ? animate : null);
  }

  function startInteraction() {
    interacting = true;
    updateAnimation();
  }

  function endInteraction() {
    interacting = false;
    updateAnimation();
  }

  function render() {
    if (contextLost || !viewWidth || !viewHeight) return;
    if (outline) {
      // Keep the extended index in frame when viewed from the side.
      let extent = 0;
      const weight = search?.pointingWeight ?? 0;
      if (weight > 0) {
        turntable.updateMatrixWorld();
        camera.updateMatrixWorld();
        viewFromHand.multiplyMatrices(camera.matrixWorldInverse, hand.matrixWorld);
        for (const vertex of outline) {
          viewPoint.copy(vertex).applyMatrix4(viewFromHand);
          const radialExtent = Math.max(Math.abs(viewPoint.x) / camera.aspect, Math.abs(viewPoint.y));
          extent = Math.max(extent, radialExtent / (-viewPoint.z * halfFovTangent));
        }
      }
      const baseZoom = Math.min(1, camera.aspect);
      const zoom = MathUtils.lerp(baseZoom, Math.min(baseZoom, 0.95 / extent), weight);
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
    }
    renderer.render(scene, camera);
    if (!hasFrame && frameChecks < 3) {
      // Keep the illustration visible until WebGL draws the hand into the canvas.
      frameChecks++;
      const width = Math.max(1, Math.floor(canvas.width / 3));
      const height = Math.max(1, Math.floor(canvas.height / 3));
      const pixels = new Uint8Array(width * height * 4);
      context.readPixels(Math.floor((canvas.width - width) / 2), Math.floor((canvas.height - height) / 2),
        width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
      for (let index = 3; index < pixels.length; index += 4) {
        if (pixels[index]) {
          hasFrame = true;
          onVisibilityChange(true);
          break;
        }
      }
    }
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    if (width !== viewWidth || height !== viewHeight) {
      frameChecks = 0;
      viewWidth = width;
      viewHeight = height;
      camera.aspect = width / height;
      camera.zoom = Math.min(1, camera.aspect);
      camera.updateProjectionMatrix();
      const pixelRatio = pointing
        ? Math.min(window.devicePixelRatio, 1.6, Math.sqrt(1_500_000 / (width * height)))
        : Math.min(window.devicePixelRatio, 2);
      renderer.setDrawingBufferSize(width, height, pixelRatio);
    }
    render();
  }
  function onContextLost(event: Event) {
    event.preventDefault();
    contextLost = true;
    hasFrame = false;
    frameChecks = 0;
    updateAnimation();
    onVisibilityChange(false);
  }
  function onContextRestored() {
    contextLost = false;
    resize();
    updateAnimation();
  }

  container.appendChild(canvas);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  controls.addEventListener("change", render);
  controls.addEventListener("start", startInteraction);
  controls.addEventListener("end", endInteraction);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    startSearch(run: SearchRun, reduced: boolean) {
      if (!search) return;
      search.start(run, reduced);
      search.advance(performance.now());
      updateAnimation();
      if (!contextLost) render();
    },
    setPlaying(next: boolean) {
      playing = next;
      updateAnimation();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      mixer.stopAllAction();
      mixer.uncacheRoot(turntable);
      observer.disconnect();
      controls.dispose();
      container.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      releaseAsset();
      releaseLighting?.();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
