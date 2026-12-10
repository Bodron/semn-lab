import type { MeshStandardMaterial } from "three";
import type { SkinId } from "./shop/skins";

const hash = /* glsl */ `
  float skinHash(vec3 cell) {
    return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  }
`;

const noise = /* glsl */ `
  float skinNoise(vec3 point) {
    vec3 cell = floor(point);
    vec3 f = fract(point);
    vec3 w = f * f * (3.0 - 2.0 * f);
    float bottom = mix(
      mix(skinHash(cell), skinHash(cell + vec3(1, 0, 0)), w.x),
      mix(skinHash(cell + vec3(0, 1, 0)), skinHash(cell + vec3(1, 1, 0)), w.x), w.y);
    float top = mix(
      mix(skinHash(cell + vec3(0, 0, 1)), skinHash(cell + vec3(1, 0, 1)), w.x),
      mix(skinHash(cell + vec3(0, 1, 1)), skinHash(cell + vec3(1, 1, 1)), w.x), w.y);
    return mix(bottom, top, w.z);
  }
`;

const crackMap = /* glsl */ `
  float skinCrack(vec2 point) {
    vec2 cell = floor(point);
    vec2 f = fract(point);
    float nearest = 10.0;
    float second = 10.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 offset = vec2(float(x), float(y));
        vec2 site = cell + offset;
        vec2 center = vec2(skinHash(vec3(site, 1.0)), skinHash(vec3(site, 3.0)));
        vec2 delta = offset + 0.1 + center * 0.8 - f;
        float squaredDistance = dot(delta, delta);
        second = min(second, max(nearest, squaredDistance));
        nearest = min(nearest, squaredDistance);
      }
    }
    return sqrt(second) - sqrt(nearest);
  }
`;

const finishes: Partial<Record<SkinId, { helpers?: string; surface: string }>> = {
  jade: {
    helpers: hash + noise,
    surface: /* glsl */ `
      vec3 point = vSkinPoint;
      float stone = skinNoise(point * 4.0);
      float ribbon = sin(point.y * 8.0 + point.x * 4.0 + stone * 4.0 + skinNoise(point * 9.0) * 0.7);
      float veins = 1.0 - smoothstep(0.025, 0.2, abs(ribbon));
      vec3 jade = mix(vec3(0.009, 0.15, 0.10), vec3(0.18, 0.66, 0.34), stone);
      diffuseColor.rgb = mix(jade, vec3(0.68, 0.96, 0.75), veins * 0.8);
      roughnessFactor = mix(0.36, 0.22, stone);
    `,
  },
  ember: {
    helpers: hash + crackMap,
    surface: /* glsl */ `
      vec3 point = vSkinPoint;
      vec2 mapping = vec2(point.x + point.z * 0.52, point.y - point.z * 0.31);
      mapping += 0.04 * sin(mapping.yx * 19.0);
      float crack = skinCrack(mapping * 5.8);
      float hot = 1.0 - smoothstep(0.01, 0.055, crack);
      float glow = 1.0 - smoothstep(0.04, 0.22, crack);
      vec3 stone = vec3(0.019, 0.011, 0.016);
      diffuseColor.rgb = mix(stone, vec3(0.44, 0.044, 0.005), glow * 0.65);
      totalEmissiveRadiance += vec3(1.0, 0.05, 0.005) * glow * 0.26
        + vec3(1.0, 0.49, 0.047) * hot * 0.95;
    `,
  },
  neon: {
    helpers: hash,
    surface: /* glsl */ `
      vec3 point = vSkinPoint;
      vec2 grid = vec2(point.x + point.z * 0.32, point.y + point.z * 0.12) * 6.0;
      vec2 cell = floor(grid);
      vec2 track = fract(grid) - 0.5;
      float variation = skinHash(vec3(cell, 2.0));
      float offset = variation > 0.46 ? 0.18 : -0.18;
      float run = 1.0 - smoothstep(0.018, 0.046, abs(track.x - offset));
      float joint = (1.0 - smoothstep(0.02, 0.052, abs(track.y))) * step(abs(track.x), 0.37);
      float terminal = 1.0 - smoothstep(0.063, 0.105, length(track - vec2(offset, 0.0)));
      float circuit = max(max(run, joint * step(0.32, variation)), terminal);
      vec3 light = mix(vec3(0.01, 0.95, 1.0), vec3(0.95, 0.07, 0.48), step(0.68, variation));
      diffuseColor.rgb = mix(vec3(0.016, 0.024, 0.067), light, circuit * 0.48);
      totalEmissiveRadiance += light * circuit * 0.75;
    `,
  },
  nebula: {
    helpers: hash + noise,
    surface: /* glsl */ `
      vec3 point = vSkinPoint;
      float cloud = skinNoise(point * 2.6) * 0.72 + skinNoise(point * 6.2) * 0.28;
      float trail = smoothstep(0.28, 0.77, cloud);
      float hue = skinNoise(point * 2.7 + vec3(3, 5, 1));
      vec3 gas = mix(vec3(0.09, 0.23, 0.87), vec3(0.65, 0.13, 0.58), hue);
      vec2 grid = vec2(point.x + point.z * 0.53, point.y - point.z * 0.34) * 21.0;
      vec2 cell = floor(grid);
      float chance = skinHash(vec3(cell, 4.0));
      vec2 offset = vec2(chance, skinHash(vec3(cell, 7.0))) * 0.5 + 0.25;
      float star = (1.0 - smoothstep(0.02, 0.12, length(fract(grid) - offset))) * step(0.69, chance);
      diffuseColor.rgb = mix(vec3(0.009, 0.013, 0.091), gas, trail);
      totalEmissiveRadiance += gas * trail * 0.22 + vec3(0.67, 0.8, 1.0) * star * 0.8;
    `,
  },
  prism: {
    surface: /* glsl */ `
      float angle = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      float band = vSkinPoint.y * 0.24 + vSkinPoint.x * 0.19 + angle * 0.52;
      vec3 rainbow = 0.54 + 0.38 * cos(6.283185 * (band + vec3(0.0, 0.33, 0.67)));
      diffuseColor.rgb = mix(vec3(0.78, 0.82, 0.9), rainbow, 0.81);
      float brushed = 0.5 + 0.5 * sin(vSkinPoint.y * 103.0 + vSkinPoint.x * 12.0);
      roughnessFactor = mix(0.15, 0.22, brushed);
      totalEmissiveRadiance += rainbow * angle * 0.09;
    `,
  },
};

export function applySkinFinish(material: MeshStandardMaterial, skin: SkinId) {
  const finish = finishes[skin];
  if (!finish) return;

  material.onBeforeCompile = (shader) => {
    const position = "varying vec3 vSkinPoint;";
    // Sample the base mesh coordinates so the pattern follows the morphing fingers.
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${position}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkinPoint = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${position}\n${finish.helpers ?? ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${finish.surface}`);
  };
  material.customProgramCacheKey = () => skin;
}
