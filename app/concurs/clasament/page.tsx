import { cookies } from "next/headers";
import { competitionCookie, competitionSessionUser } from "../auth.server";
import { nameMaxLength, searchableName } from "../competition";
import { readLeaderboard } from "../matches.server";
import { Leaderboard } from "./view";

export default async function LeaderboardPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; pagina?: string | string[] }>;
}) {
  const { q, pagina } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, nameMaxLength).trim() : "";
  const requested = typeof pagina === "string" ? Number(pagina) : 1;
  let page = Number.isSafeInteger(requested) && requested > 0 && requested <= 100_000 ? requested : 1;
  const token = (await cookies()).get(competitionCookie)?.value;
  const user = await competitionSessionUser(token).catch(() => null);
  const filter = searchableName(query);
  let board = await readLeaderboard(user, filter, page).catch(() => null);
  if (board && page > board.pages) {
    page = board.pages;
    board = await readLeaderboard(user, filter, page).catch(() => null);
  }
  return <Leaderboard board={board} query={query} page={page} signedIn={Boolean(user)} />;
}
