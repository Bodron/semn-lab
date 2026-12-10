import "server-only";

import { competitionUsers } from "../concurs/auth.server";
import { readEarnedCoins } from "../concurs/matches.server";
import { skins, type PaidSkinId, type ShopState, type SkinId } from "./skins";

export async function readShopState(userId: string): Promise<ShopState | null> {
  const users = await competitionUsers();
  const profile = await users.findOne(
    { _id: userId }, { projection: { ownedSkins: 1, equippedSkin: 1, skinCoinsSpent: 1 } },
  );
  if (!profile) return null;

  const earned = await readEarnedCoins(userId);
  return {
    balance: Math.max(0, earned - (profile.skinCoinsSpent ?? 0)),
    ownedSkins: profile.ownedSkins ?? [],
    equippedSkin: profile.equippedSkin ?? "graphite",
  };
}

export async function purchaseSkin(userId: string, skin: PaidSkinId) {
  const price = skins[skin].price;
  const users = await competitionUsers();
  const earned = await readEarnedCoins(userId);

  // The balance check, ownership and debit share one atomic user update.
  await users.updateOne(
    {
      _id: userId,
      ownedSkins: { $ne: skin },
      $expr: { $lte: [{ $add: [{ $ifNull: ["$skinCoinsSpent", 0] }, price] }, earned] },
    },
    { $inc: { skinCoinsSpent: price }, $addToSet: { ownedSkins: skin }, $set: { equippedSkin: skin } },
  );
  return readShopState(userId);
}

export async function equipSkin(userId: string, skin: SkinId) {
  const users = await competitionUsers();
  const result = await users.updateOne(
    skin === "graphite" ? { _id: userId } : { _id: userId, ownedSkins: skin },
    { $set: { equippedSkin: skin } },
  );
  return result.matchedCount ? readShopState(userId) : null;
}
