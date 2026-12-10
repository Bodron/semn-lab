import type { Metadata } from "next";
import { cookies } from "next/headers";
import { competitionCookie, competitionProfile, competitionSessionUser } from "../concurs/auth.server";
import { readLeaderboard } from "../concurs/matches.server";
import { readShopState } from "../shop/shop.server";
import { avatarStorageConfigured } from "./avatar-storage.server";
import { AccountPage } from "./view";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page() {
  const token = (await cookies()).get(competitionCookie)?.value;
  const user = await competitionSessionUser(token).catch(() => null);
  const profile = user ? await competitionProfile(user) : null;
  if (!profile) return <AccountPage storageAvailable={false} />;

  const [ranking, wallet] = await Promise.all([
    readLeaderboard(profile._id, "", 1).catch(() => null),
    readShopState(profile._id).catch(() => null),
  ]);
  return <AccountPage
    profile={{ email: profile._id, displayName: profile.displayName, avatarId: profile.avatarId }}
    results={ranking?.personal}
    coinBalance={wallet?.balance}
    storageAvailable={avatarStorageConfigured()}
  />;
}
