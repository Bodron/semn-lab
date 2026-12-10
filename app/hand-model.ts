import { DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PMREMGenerator, Scene, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { skins, type SkinId } from "./shop/skins";
import { applySkinFinish } from "./hand-skin-finish";

export const alphabetHandUrl = "/asl/hand-alphabet.glb";

export async function loadHandModel(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) return;
  const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
  const hand = gltf.scene.children[0];
  if (!(hand instanceof Mesh)) return;
  return { hand, animations: gltf.animations };
}

export function disposeHandMaterials(hand: Mesh) {
  const materials = Array.isArray(hand.material) ? hand.material : [hand.material];
  materials.forEach((material) => material.dispose());
}

export function lightHand(scene: Scene, hand: Mesh, container: HTMLElement, renderer: WebGLRenderer, skin: SkinId) {
  const style = getComputedStyle(container);
  const white = style.getPropertyValue("--white").trim();
  const graphite = style.getPropertyValue("--dark").trim();
  const key = new DirectionalLight(white, 1.8);
  key.position.set(-3, 5, 6);
  const rim = new DirectionalLight(white, 2.65);
  rim.position.set(4, 3, -5);
  const fill = new DirectionalLight(white, 0.65);
  fill.position.set(3, -2, 6);
  scene.add(new HemisphereLight(white, graphite, 0.78), key, rim, fill);
  disposeHandMaterials(hand);
  const { color, metalness, roughness } = skins[skin];
  const material = new MeshStandardMaterial({
    color: skin === "graphite" ? graphite : color, roughness, metalness,
  });
  applySkinFinish(material, skin);
  hand.material = material;
  if (skin === "graphite") return;

  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  try {
    const reflections = pmrem.fromScene(room, .05);
    scene.environment = reflections.texture;
    return () => reflections.dispose();
  } finally {
    pmrem.dispose();
    room.dispose();
  }
}
