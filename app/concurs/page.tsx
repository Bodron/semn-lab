import { cookies } from "next/headers";
import { competitionCookie, competitionProfile, competitionSessionUser } from "./auth.server";
import { RaceNameSetup, RaceSignIn } from "./race-account";
import Race from "./race";

export default async function RacePage() {
  const token = (await cookies()).get(competitionCookie)?.value;
  const user = await competitionSessionUser(token).catch(() => null);
  if (!user) return <RaceSignIn />;
  const profile = await competitionProfile(user);
  return profile?.displayName
    ? <Race name={profile.displayName} avatarId={profile.avatarId} skin={profile.equippedSkin ?? "graphite"} />
    : <RaceNameSetup />;
}
