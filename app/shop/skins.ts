export const skins = {
  graphite: { name: "Graphite", price: 0, color: "#41414a", roughness: .53, metalness: .03 },
  silver: { name: "Silver", price: 40, color: "#abb9c8", roughness: .34, metalness: .84 },
  gold: { name: "Gold", price: 80, color: "#e5aa45", roughness: .25, metalness: .86 },
  platinum: { name: "Platinum", price: 120, color: "#e4dff4", roughness: .14, metalness: .94 },
  jade: { name: "Jade", price: 60, color: "#49b484", roughness: .28, metalness: .23 },
  ember: { name: "Ember", price: 90, color: "#fa562c", roughness: .61, metalness: .22 },
  neon: { name: "Neon", price: 110, color: "#36d8e6", roughness: .29, metalness: .64 },
  nebula: { name: "Nebula", price: 140, color: "#9274fb", roughness: .38, metalness: .43 },
  prism: { name: "Prism", price: 160, color: "#ef99d4", roughness: .19, metalness: .9 },
} as const;

export type SkinId = keyof typeof skins;
export type PaidSkinId = Exclude<SkinId, "graphite">;
export type SkinCollection = { ownedSkins?: PaidSkinId[]; equippedSkin?: SkinId; skinCoinsSpent?: number };
export type ShopState = { balance: number; ownedSkins: PaidSkinId[]; equippedSkin: SkinId };

export const skinIds = Object.keys(skins) as SkinId[];

export function validSkin(value: unknown): value is SkinId {
  return typeof value === "string" && Object.hasOwn(skins, value);
}

export const skinFallbackFilters: Record<SkinId, string | undefined> = {
  graphite: undefined,
  silver: "brightness(0) invert(76%) sepia(10%) saturate(530%) hue-rotate(174deg)",
  gold: "brightness(0) invert(76%) sepia(74%) saturate(673%) hue-rotate(345deg)",
  platinum: "brightness(0) invert(92%) sepia(13%) saturate(600%) hue-rotate(187deg)",
  jade: "brightness(0) invert(68%) sepia(36%) saturate(671%) hue-rotate(104deg)",
  ember: "brightness(0) invert(48%) sepia(88%) saturate(2444%) hue-rotate(340deg)",
  neon: "brightness(0) invert(78%) sepia(64%) saturate(1216%) hue-rotate(140deg)",
  nebula: "brightness(0) invert(50%) sepia(73%) saturate(1651%) hue-rotate(218deg)",
  prism: "brightness(0) invert(74%) sepia(40%) saturate(1099%) hue-rotate(278deg)",
};
