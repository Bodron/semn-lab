import { NextRequest, NextResponse } from "next/server";
import { competitionCookie, competitionDisplayName, competitionSessionUser } from "../../../concurs/auth.server";
import { completeMatch, issueMatch, startMatch } from "../../../concurs/matches.server";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new NextResponse(null, { status, headers });

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return reply(415);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return reply(400);

  try {
    const user = await competitionSessionUser(request.cookies.get(competitionCookie)?.value);
    if (!user) return reply(401);

    if (input.action === "create") {
      if (input.locale !== "ro" && input.locale !== "en") return reply(400);
      if (!await competitionDisplayName(user)) return reply(403);
      return NextResponse.json(await issueMatch(user, input.locale, input.previous), { status: 201, headers });
    }

    if (typeof input.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(input.id)) return reply(400);
    if (input.action === "start") return reply(await startMatch(user, input.id) ? 204 : 404);
    if (input.action !== "finish" || !Number.isSafeInteger(input.position) || input.position < 0 ||
        !Number.isSafeInteger(input.elapsedMs) || input.elapsedMs < 0) return reply(400);

    const saved = await completeMatch(user, input.id, input.position, input.elapsedMs);
    if (saved.status !== 200) return reply(saved.status);
    return NextResponse.json({ outcome: saved.outcome, coinsAwarded: saved.coinsAwarded }, { headers });
  } catch {
    return reply(503);
  }
}
