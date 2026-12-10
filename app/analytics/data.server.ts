import "server-only";

import { createHash } from "node:crypto";
import { mongoDatabase } from "../mongodb.server";
import {
  analyticsPages, consentVersion, retentionDays,
  type AnalyticsSource, type VisitReport,
} from "./model";

type Visit = {
  _id: string;
  visitor: string;
  startedAt: Date;
  expiresAt: Date;
  consentVersion: string;
  source: AnalyticsSource;
  campaign: string | null;
  views: VisitReport["views"];
  visibleMs: number;
  signedIn: number;
};
type Registration = {
  startedAt: Date;
  expiresAt: Date;
  consentVersion: string;
  source: AnalyticsSource | null;
  campaign: string | null;
};
type CountRow = { _id: string; visits: number; visitors: number };
type Totals = { visits: number; signedIn: number; visibleMs: number; home: number; practice: number; competition: number };
type Summary = {
  totals: Totals[];
  unique: { count: number }[];
  daily: CountRow[];
  sources: CountRow[];
  tiktokCampaigns: CountRow[];
};

const dayMs = 24 * 60 * 60 * 1000;
const mongo = globalThis as typeof globalThis & { semnLabAnalyticsIndexes?: Promise<void> };
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit",
});

async function collections() {
  const db = await mongoDatabase();
  const visits = db.collection<Visit>("analytics_visits");
  const registrations = db.collection<Registration>("analytics_registrations");
  mongo.semnLabAnalyticsIndexes ??= Promise.all([
    visits.createIndex({ startedAt: 1 }),
    visits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    registrations.createIndex({ startedAt: 1 }),
    registrations.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).then(() => undefined).catch((error: unknown) => {
    delete mongo.semnLabAnalyticsIndexes;
    throw error;
  });
  await mongo.semnLabAnalyticsIndexes;
  return { visits, registrations };
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function saveVisit(visitorId: string, report: VisitReport, signedIn: boolean) {
  const { visits } = await collections();
  const now = new Date();
  const filter = { _id: hash(`${visitorId}:${report.id}`) };
  await visits.updateOne(filter, {
    $setOnInsert: {
      visitor: hash(visitorId), consentVersion,
      source: report.source, campaign: report.campaign,
      startedAt: now, expiresAt: new Date(now.getTime() + retentionDays * dayMs),
    },
    $max: {
      visibleMs: report.visibleMs,
      signedIn: Number(signedIn),
      "views.home": report.views.home,
      "views.practice": report.views.practice,
      "views.competition": report.views.competition,
    },
  }, { upsert: true });
}

export async function saveRegistration(visitor: string, visitId: string | undefined) {
  const { visits, registrations } = await collections();
  const startedAt = new Date();
  const visit = visitId ? await visits.findOne({
    _id: hash(`${visitor}:${visitId}`), expiresAt: { $gt: startedAt },
  }, { projection: { source: 1, campaign: 1 } }) : null;
  await registrations.insertOne({
    startedAt, consentVersion, source: visit?.source ?? null, campaign: visit?.campaign ?? null,
    expiresAt: new Date(startedAt.getTime() + retentionDays * dayMs),
  });
}

function dayKey(date: Date) {
  const parts = dayFormat.formatToParts(date);
  return ["year", "month", "day"].map((unit) => parts.find(({ type }) => type === unit)?.value).join("-");
}

function visitCounts(group: unknown) {
  return [
    { $group: { _id: { group, visitor: "$visitor" }, visits: { $sum: 1 } } },
    { $group: { _id: "$_id.group", visits: { $sum: "$visits" }, visitors: { $sum: 1 } } },
  ];
}

export async function analyticsSummary(days: number) {
  const { visits, registrations } = await collections();
  const now = new Date();
  const today = Date.parse(`${dayKey(now)}T00:00:00Z`);
  const dates = Array.from({ length: days }, (_, index) =>
    new Date(today - (days - 1 - index) * dayMs).toISOString().slice(0, 10));
  const dateRange = { $gte: new Date(Date.parse(dates[0]) - 3 * 60 * 60 * 1000) };
  const day = { $dateToString: { date: "$startedAt", format: "%Y-%m-%d", timezone: "Europe/Bucharest" } };
  const inPeriod = [
    { $match: { startedAt: dateRange, expiresAt: { $gt: now } } },
    { $set: { localDay: day } },
    { $match: { localDay: { $gte: dates[0] } } },
  ];
  const [results, signupSources] = await Promise.all([
    visits.aggregate<Summary>([
      ...inPeriod,
      { $facet: {
        totals: [{ $group: {
          _id: null, visits: { $sum: 1 }, signedIn: { $sum: "$signedIn" }, visibleMs: { $sum: "$visibleMs" },
          home: { $sum: "$views.home" }, practice: { $sum: "$views.practice" }, competition: { $sum: "$views.competition" },
        } }],
        unique: [{ $group: { _id: "$visitor" } }, { $count: "count" }],
        daily: visitCounts("$localDay"),
        sources: [...visitCounts("$source"), { $sort: { visits: -1, _id: 1 } }],
        tiktokCampaigns: [
          { $match: { source: "tiktok", campaign: { $ne: null } } },
          ...visitCounts("$campaign"),
          { $sort: { visits: -1, _id: 1 } }, { $limit: 20 },
        ],
      } },
    ]).next(),
    registrations.aggregate<{ _id: AnalyticsSource | null; count: number }>([
      ...inPeriod, { $group: { _id: "$source", count: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const totals = results?.totals[0];
  return {
    visitors: results?.unique[0]?.count ?? 0,
    visits: totals?.visits ?? 0,
    signedIn: totals?.signedIn ?? 0,
    averageVisibleSeconds: totals ? Math.round(totals.visibleMs / totals.visits / 1000) : 0,
    registrations: signupSources.reduce((total, { count }) => total + count, 0),
    tiktokRegistrations: signupSources.find(({ _id }) => _id === "tiktok")?.count ?? 0,
    daily: dates.map((date) => ({ date, visits: results?.daily.find(({ _id }) => _id === date)?.visits ?? 0 })),
    pages: analyticsPages.map((page) => ({ page, views: totals?.[page] ?? 0 })),
    sources: results?.sources ?? [],
    tiktokCampaigns: results?.tiktokCampaigns ?? [],
  };
}
