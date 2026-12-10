import { NextRequest, NextResponse } from "next/server";
import { competitionCookie, competitionSessionUser } from "../../../concurs/auth.server";
import { cancelMatchSearch, findOnlineMatch, syncDuel } from "../../../concurs/online.server";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new NextResponse(null, { status, headers });
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return reply(415);
  const input = await request.json().catch(() => null);
  if (!input || typeof input.id !== "string" || !uuid.test(input.id)) return reply(400);

  try {
    const user = await competitionSessionUser(request.cookies.get(competitionCookie)?.value);
    if (!user) return reply(401);
    if (input.action === "cancel") {
      await cancelMatchSearch(user, input.id);
      return reply(204);
    }
    if (input.action === "find" || input.action === "search") {
      if (input.locale !== "ro" && input.locale !== "en") return reply(400);
      const match = await findOnlineMatch(user, input.id, input.locale, input.ready === true, input.previous, input.action === "find");
      return match ? NextResponse.json(match, { headers }) : reply(409);
    }
    if (input.action !== "duel" || !Number.isSafeInteger(input.position) || input.position < 0) return reply(400);
    const update = await syncDuel(user, input.id, input.ready === true, input.position);
    return update ? NextResponse.json(update, { headers }) : reply(404);
  } catch {
    return reply(503);
  }
}
