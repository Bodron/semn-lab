import {
  BufferAttribute, BufferGeometry, Group, LatheGeometry, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, OctahedronGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Three cross sections of the ring finger on hand-alphabet.glb, sampled in the W pose.
// Each sample binds to a skin triangle with two barycentric weights. The third is 1 - u - v.
const ringAnchors = [
  [
    [1964, 4675, 4676, 0.53819, 0.42106],
    [2265, 1968, 1965, 0.22526, 0.49919],
    [2287, 2449, 2450, 0.64065, 0.27808],
    [2256, 4393, 2440, 0.6214, 0.26471],
    [2258, 2257, 2439, 0.49216, 0.20602],
    [2279, 2290, 2374, 0.0422, 0.84071],
    [2275, 2279, 2280, 0.21826, 0.32167],
    [4376, 2276, 2281, 0.75326, 0.00785],
    [2005, 1961, 2002, 0.55739, 0.03501],
    [1963, 1962, 2259, 0.2467, 0.46291],
    [2559, 4649, 4659, 0.13903, 0.21866],
    [2579, 2580, 2581, 0.52522, 0.34168],
    [2293, 2582, 2294, 0.5628, 0.32967],
    [2291, 2294, 2295, 0.36151, 0.21168],
    [2623, 2292, 2296, 0.02261, 0.21547],
    [2624, 2612, 2611, 0.14034, 0.35412],
  ],
  [
    [2266, 4676, 4677, 0.25673, 0.59713],
    [2264, 2267, 2265, 0.30176, 0.18223],
    [2450, 2449, 2016, 0.4125, 0.18039],
    [2440, 4353, 1944, 0.61154, 0.35132],
    [2376, 2439, 1941, 0.49468, 0.21464],
    [2375, 2374, 2150, 0.0826, 0.81994],
    [2280, 2375, 2398, 0.16682, 0.18702],
    [2003, 4377, 4390, 0.17932, 0.36128],
    [2270, 2007, 2004, 0.18311, 0.68813],
    [2262, 2261, 2437, 0.73709, 0.1312],
    [2581, 4660, 4670, 0.38578, 0.30587],
    [2582, 2602, 2601, 0.48788, 0.37108],
    [2294, 2601, 2455, 0.30987, 0.33008],
    [2295, 2455, 2453, 0.17057, 0.30579],
    [2296, 2453, 2454, 0.06269, 0.15807],
    [2614, 2613, 2615, 0.38243, 0.60594],
  ],
  [
    [4677, 2660, 4700, 0.57776, 0.02614],
    [2436, 2435, 2264, 0.05832, 0.52734],
    [2015, 2016, 2017, 0.18101, 0.11483],
    [1944, 4354, 1945, 0.37489, 0.38344],
    [1940, 1941, 1942, 0.52674, 0.01741],
    [2013, 2150, 2151, 0.14758, 0.6848],
    [2398, 2013, 2010, 0.13895, 0.05166],
    [2271, 4351, 2268, 0.49866, 0.47835],
    [2437, 2272, 1950, 0.09666, 0.63305],
    [4670, 2438, 1946, 0.12486, 0.61521],
    [2602, 4644, 2551, 0.5675, 0.34972],
    [2601, 2551, 2549, 0.38326, 0.23993],
    [2455, 2549, 2156, 0.20759, 0.31509],
    [2453, 2156, 2153, 0.05206, 0.39605],
    [2152, 2153, 2154, 0.65822, 0.19764],
    [2616, 2615, 2659, 0.0935, 0.60974],
  ],
] as const;

// Cross sections of the little finger on the same mesh, sampled in the F pose.
const pinkyAnchors = [
  [
    [3190, 3192, 2893, 0.26632, 0.52294],
    [3375, 3374, 2941, 0.31614, 0.60093],
    [3365, 4471, 4431, 0.08071, 0.59681],
    [3364, 2869, 2866, 0.55257, 0.01454],
    [3299, 2865, 3075, 0.60194, 0.28872],
    [3323, 3300, 2938, 0.27628, 0.53624],
    [3206, 3323, 3324, 0.13031, 0.31539],
    [2928, 4455, 4468, 0.04031, 0.47496],
    [3196, 2929, 2928, 0.06615, 0.66297],
    [3184, 2932, 3186, 0.23475, 0.43352],
    [4736, 3187, 4737, 0.16731, 0.7613],
    [3507, 3506, 3527, 0.08973, 0.79457],
    [3220, 3219, 3380, 0.01224, 0.75717],
    [3221, 3378, 3379, 0.7214, 0.0122],
    [4752, 3536, 3539, 0.02478, 0.63782],
    [2889, 4753, 3191, 0.482, 0.09798],
  ],
  [
    [3360, 2944, 3189, 0.07109, 0.56794],
    [2940, 2941, 2942, 0.08077, 0.42252],
    [4431, 2943, 4432, 0.14487, 0.14876],
    [2867, 2870, 2799, 0.94774, 0.02266],
    [3075, 2868, 3076, 0.10445, 0.24656],
    [2935, 2938, 2939, 0.31339, 0.10664],
    [2934, 2935, 2936, 0.74316, 0.05424],
    [3196, 4468, 4429, 0.15954, 0.07515],
    [3193, 3194, 3195, 0.16614, 0.14688],
    [3362, 3197, 2875, 0.63276, 0.28781],
    [4747, 3363, 2871, 0.23171, 0.61222],
    [3526, 3527, 3476, 0.00443, 0.58267],
    [3380, 3474, 3081, 0.44224, 0.06678],
    [3379, 3078, 3077, 0.39556, 0.08633],
    [3539, 3540, 3541, 0.33968, 0.15161],
    [3191, 4754, 3188, 0.23002, 0.21949],
  ],
  [
    [2912, 2790, 2914, 0.01227, 0.41149],
    [2786, 2789, 2790, 0.62094, 0.34727],
    [4413, 4412, 2785, 0.13802, 0.6257],
    [2796, 2795, 2800, 0.3177, 0.56085],
    [3058, 3057, 2794, 0.07253, 0.66532],
    [2777, 2781, 2782, 0.3165, 0.39932],
    [2776, 2779, 2780, 0.05977, 0.67184],
    [3377, 4430, 4411, 0.23457, 0.29443],
    [3376, 2875, 3194, 0.7999, 0.01051],
    [2872, 2876, 2873, 0.48243, 0.24315],
    [4721, 2871, 2874, 0.31166, 0.04569],
    [3476, 4722, 3477, 0.09458, 0.01418],
    [3082, 3479, 3083, 0.8845, 0.08793],
    [3080, 3084, 3085, 0.76219, 0.14153],
    [3585, 3563, 3562, 0.67, 0.3057],
    [3361, 4766, 2915, 0.47583, 0.39715],
  ],
] as const;

const profile = [
  [0, -0.018],
  [0, 0.010],
  [1, 0.025],
  [2, 0.010],
  [2, -0.018],
  [1, -0.023],
] as const;

type SkinAnchor = readonly [number, number, number, number, number];

type RingSetting = {
  face: Mesh | Group;
  surfaceOffset: number;
  dispose(): void;
};

// Both anchor sets run from the outer edge toward the back of the finger.
const dorsalAnchor = 3;

export function makeSapphireRing(hand: Mesh) {
  const gold = new MeshStandardMaterial({
    color: "#edbb70", metalness: .58, roughness: .23,
  });
  return makeFingerRing(hand, ringAnchors, gold, "Sapphire ring", makeSapphireSetting(gold));
}

export function makeBurgundySignet(hand: Mesh) {
  const metal = new MeshStandardMaterial({ color: "#545054", metalness: .65, roughness: .25 });
  return makeFingerRing(hand, pinkyAnchors, metal, "Burgundy signet", makeSignetFace());
}

function makeFingerRing(hand: Mesh, anchors: readonly (readonly SkinAnchor[])[], material: MeshStandardMaterial,
  name: string, setting: RingSetting) {
  const sides = anchors[0].length;
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(sides * profile.length * 3), 3);
  const indices: number[] = [];
  for (let row = 0; row < profile.length; row++) {
    const nextRow = (row + 1) % profile.length;
    for (let side = 0; side < sides; side++) {
      const nextSide = (side + 1) % sides;
      const a = row * sides + side;
      const b = row * sides + nextSide;
      const c = nextRow * sides + side;
      const d = nextRow * sides + nextSide;
      indices.push(a, c, b, b, c, d);
    }
  }
  geometry.setAttribute("position", positions);
  geometry.setIndex(indices);

  const band = new Mesh(geometry, material);
  band.name = name;
  band.frustumCulled = false;
  hand.add(band, setting.face);

  const sections = anchors.map((section) => section.map(() => new Vector3()));
  const centers = anchors.map(() => new Vector3());
  const vertex = new Vector3();
  const offset = new Vector3();
  const fingerAxis = new Vector3();
  const normal = new Vector3();
  const across = new Vector3();
  const along = new Vector3();
  const basis = new Matrix4();

  return {
    update() {
      anchors.forEach((samples, section) => {
        const center = centers[section].set(0, 0, 0);
        samples.forEach(([a, b, c, u, v], side) => {
          const point = hand.getVertexPosition(a, sections[section][side]).multiplyScalar(u);
          point.addScaledVector(hand.getVertexPosition(b, vertex), v);
          point.addScaledVector(hand.getVertexPosition(c, vertex), 1 - u - v);
          center.add(point);
        });
        center.divideScalar(sides);
      });

      profile.forEach(([section, thickness], row) => {
        sections[section].forEach((point, side) => {
          offset.copy(point).sub(centers[section]).normalize().multiplyScalar(thickness).add(point);
          positions.setXYZ(row * sides + side, offset.x, offset.y, offset.z);
        });
      });
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      const point = sections[1][dorsalAnchor];
      fingerAxis.subVectors(centers[2], centers[0]).normalize();
      normal.subVectors(point, centers[1]).projectOnPlane(fingerAxis).normalize();
      across.crossVectors(normal, fingerAxis).normalize();
      along.crossVectors(across, normal);
      setting.face.position.copy(point).addScaledVector(normal, setting.surfaceOffset);
      setting.face.quaternion.setFromRotationMatrix(basis.makeBasis(across, normal, along));
    },
    dispose() {
      setting.dispose();
      band.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

function makeSapphireSetting(gold: MeshStandardMaterial): RingSetting {
  const face = new Group();
  face.name = "Sapphire and crystal halo";

  // The setting is built along local Y, with the long edge following the finger.
  const bezel = new LatheGeometry([
    [0, 0], [.091, 0], [.128, .027], [.149, .052], [.157, .071],
    [.152, .084], [.137, .093], [.108, .094], [.101, .075], [0, .075],
  ].map(([radius, height]) => new Vector2(radius, height)), 8, Math.PI / 8);
  const sapphire = new LatheGeometry([
    [0, .079], [.085, .080], [.112, .104], [.114, .118], [.097, .141],
    [.075, .157], [0, .157],
  ].map(([radius, height]) => new Vector2(radius, height)), 8, Math.PI / 8);
  const sapphireMaterial = new MeshPhysicalMaterial({
    color: "#2367ce", emissive: "#11336f", emissiveIntensity: .25,
    metalness: .16, roughness: .15, clearcoat: 1, clearcoatRoughness: .1, flatShading: true,
  });
  const crystalMaterial = new MeshStandardMaterial({
    color: "#e9f6ff", emissive: "#37526e", emissiveIntensity: .15,
    metalness: .16, roughness: .18, flatShading: true,
  });
  const mount = new Mesh(bezel, gold);
  const stone = new Mesh(sapphire, sapphireMaterial);
  mount.scale.z = stone.scale.z = 1.32;

  const crystalCount = 16;
  const crystals = Array.from({ length: crystalCount }, (_, index) => {
    const angle = (index + .5) / crystalCount * 2 * Math.PI;
    return new OctahedronGeometry(.019).rotateY(angle)
      .translate(.133 * Math.sin(angle), .093, .175 * Math.cos(angle));
  });
  const haloGeometry = mergeGeometries(crystals);
  crystals.forEach((crystal) => crystal.dispose());
  const halo = new Mesh(haloGeometry, crystalMaterial);
  face.add(mount, stone, halo);

  return {
    face,
    surfaceOffset: .012,
    dispose() {
      face.removeFromParent();
      haloGeometry.dispose();
      bezel.dispose();
      sapphire.dispose();
      sapphireMaterial.dispose();
      crystalMaterial.dispose();
    },
  };
}

function makeSignetFace(): RingSetting {
  const bezelGeometry = new LatheGeometry([
    new Vector2(0, 0), new Vector2(.083, 0), new Vector2(.102, .027),
    new Vector2(.102, .040), new Vector2(.088, .052), new Vector2(0, .052),
  ], 8);
  const stoneGeometry = new LatheGeometry([
    new Vector2(.079, .044), new Vector2(.086, .052),
    new Vector2(.068, .082), new Vector2(0, .082),
  ], 8);
  const bezelMaterial = new MeshStandardMaterial({ color: "#676168", metalness: .73, roughness: .29 });
  const stoneMaterial = new MeshStandardMaterial({ color: "#942c50", metalness: .22, roughness: .19, flatShading: true });
  const face = new Mesh(bezelGeometry, bezelMaterial);
  face.name = "Burgundy signet setting";
  face.add(new Mesh(stoneGeometry, stoneMaterial));

  return {
    face,
    surfaceOffset: .016,
    dispose() {
      face.removeFromParent();
      bezelGeometry.dispose();
      stoneGeometry.dispose();
      bezelMaterial.dispose();
      stoneMaterial.dispose();
    },
  };
}
