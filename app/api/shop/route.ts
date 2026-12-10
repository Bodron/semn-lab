import { NextRequest, NextResponse } from "next/server";
import { competitionCookie, competitionSessionUser } from "../../concurs/auth.server";
import { equipSkin, purchaseSkin } from "../../shop/shop.server";
import { validSkin } from "../../shop/skins";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new NextResponse(null, { status, headers });

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return reply(415);
  const input = await request.json().catch(() => null);
  if (!input || !validSkin(input.skin)) return reply(400);

  try {
    const user = await competitionSessionUser(request.cookies.get(competitionCookie)?.value);
    if (!user) return reply(401);
    if (input.action === "equip") {
      const state = await equipSkin(user, input.skin);
      return state ? NextResponse.json(state, { headers }) : reply(403);
    }

    if (input.action !== "buy" || input.skin === "graphite") return reply(400);
    const state = await purchaseSkin(user, input.skin);
    if (!state) return reply(401);
    return NextResponse.json(state, { status: state.ownedSkins.includes(input.skin) ? 200 : 409, headers });
  } catch {
    return reply(503);
  }
}
