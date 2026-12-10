import { NextRequest, NextResponse } from "next/server";
import { analyticsEnabled } from "../../analytics/config.server";
import { saveVisit } from "../../analytics/data.server";
import {
  acceptedConsent, analyticsPages, analyticsSources, campaignSlug, consentCookie,
  validIdentifier, visitorCookie, type AnalyticsSource,
} from "../../analytics/model";
import { competitionCookie, hasCompetitionSession } from "../../concurs/auth.server";

function reply(status: number) {
  return new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });
}

function count(value: unknown, limit: number) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= limit;
}

export async function POST(request: NextRequest) {
  if (!analyticsEnabled()) return reply(404);
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") {
    return reply(415);
  }
  const visitor = request.cookies.get(visitorCookie)?.value;
  if (request.cookies.get(consentCookie)?.value !== acceptedConsent || !validIdentifier(visitor)) return reply(403);

  const input = await request.json().catch(() => null);
  if (!input || !validIdentifier(input.id) || !analyticsSources.includes(input.source) ||
      !input.views || !analyticsPages.every((page) => count(input.views[page], 5000)) ||
      !analyticsPages.some((page) => input.views[page] > 0) || !count(input.visibleMs, 86_400_000)) return reply(400);
  try {
    const signedIn = input.checkSession === true && await hasCompetitionSession(request.cookies.get(competitionCookie)?.value);
    await saveVisit(visitor, {
      id: input.id,
      source: input.source as AnalyticsSource,
      campaign: campaignSlug(input.campaign),
      views: { home: input.views.home, practice: input.views.practice, competition: input.views.competition },
      visibleMs: input.visibleMs,
    }, signedIn);
    return reply(204);
  } catch {
    return reply(503);
  }
}
