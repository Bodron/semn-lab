import { cookies } from "next/headers";
import { competitionCookie, competitionSessionUser } from "../concurs/auth.server";
import { readShopState } from "./shop.server";
import { Shop } from "./view";

export default async function ShopPage() {
  const token = (await cookies()).get(competitionCookie)?.value;
  const user = await competitionSessionUser(token).catch(() => null);
  const state = user ? await readShopState(user).catch(() => null) : null;
  return <Shop initialState={state} signedIn={Boolean(user)} />;
}
