import { NextRequest, NextResponse } from "next/server";
import { analyticsEnabled, isAnalyticsAdmin } from "../../../analytics/config.server";
import { saveRegistration } from "../../../analytics/data.server";
import { acceptedConsent, consentCookie, termsVersion, validIdentifier, visitorCookie } from "../../../analytics/model";
import {
  authenticate, competitionCookie, competitionSessionUser, endCompetitionSession, hasCompetitionSession,
  normalizeEmail, sessionSeconds, setCompetitionDisplayName, validPassword,
} from "../../../concurs/auth.server";
import { normalizeDisplayName } from "../../../concurs/competition";

function response(status: number) {
  return new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });
}

function setSession(reply: NextResponse, token: string, maxAge: number) {
  reply.cookies.set(competitionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function GET(request: NextRequest) {
  try {
    const active = await hasCompetitionSession(request.cookies.get(competitionCookie)?.value);
    return response(active ? 204 : 401);
  } catch {
    return response(503);
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") {
    return response(415);
  }

  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return response(400);

  const token = request.cookies.get(competitionCookie)?.value;
  try {
    if (input.action === "logout") {
      await endCompetitionSession(token);
      const reply = response(204);
      setSession(reply, "", 0);
      return reply;
    }

    if (input.action === "name") {
      const user = await competitionSessionUser(token);
      if (!user) return response(401);
      const name = normalizeDisplayName(input.displayName);
      if (!name) return response(422);
      return response(await setCompetitionDisplayName(user, name) ? 204 : 409);
    }

    if (input.action !== "login" && input.action !== "register") return response(400);
    const registering = input.action === "register";
    const email = normalizeEmail(input.email);
    if (!email || !validPassword(input.password, registering)) return response(400);
    if (registering && isAnalyticsAdmin(email)) return response(409);
    if (registering && input.terms !== termsVersion) return response(422);
    const displayName = registering ? normalizeDisplayName(input.displayName) : null;
    if (registering && !displayName) return response(400);

    const result = await authenticate(email, input.password, displayName);
    if (result.status !== 200) return response(result.status);

    const reply = response(204);
    setSession(reply, result.token, sessionSeconds);
    const visitor = request.cookies.get(visitorCookie)?.value;
    if (registering && analyticsEnabled() && request.cookies.get(consentCookie)?.value === acceptedConsent &&
        validIdentifier(visitor)) {
      await saveRegistration(visitor, validIdentifier(input.visitId) ? input.visitId : undefined).catch(() => undefined);
    }
    return reply;
  } catch {
    return response(503);
  }
}
