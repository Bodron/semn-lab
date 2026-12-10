import "server-only";

import { randomInt, randomUUID } from "node:crypto";
import type { ClientSession } from "mongodb";
import { mongoDatabase } from "../mongodb.server";
import type { Locale } from "../messages";
import { coinsPerWin, type LeaderboardEntry, type MatchOutcome, type MatchTicket } from "./competition";
import { drawCompetitionSentence, previousSentenceId } from "./sentences.server";

type StoredMatch = Omit<MatchTicket, "id"> & {
  _id: string;
  userId: string;
  locale?: Locale;
  total: number;
  expiresAt?: Date;
  startedAt?: Date;
  finishedAt?: Date;
  outcome?: MatchOutcome;
  coinsAwarded?: number;
  duelId?: string;
};

const mongo = globalThis as typeof globalThis & { semnLabMatchIndexes?: Promise<void> };
const issueLifetime = 15 * 60 * 1000;
const startedLifetime = 24 * 60 * 60 * 1000;

export async function competitionMatches() {
  const db = await mongoDatabase();
  const collection = db.collection<StoredMatch>("competition_matches");
  mongo.semnLabMatchIndexes ??= Promise.all([
    collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    collection.createIndex({ outcome: 1, userId: 1 }),
  ]).then(() => undefined).catch((error: unknown) => {
    delete mongo.semnLabMatchIndexes;
    throw error;
  });
  await mongo.semnLabMatchIndexes;
  return collection;
}

export async function issueMatch(userId: string, locale: Locale, previous: unknown, session?: ClientSession): Promise<MatchTicket> {
  const { course, total } = await drawCompetitionSentence(locale, [previousSentenceId(locale, previous)], session);
  const opponentDuration = randomInt(60_000, 72_000);
  const id = randomUUID();
  const collection = await competitionMatches();
  await collection.insertOne({
    _id: id, userId, locale, course, opponentDuration, total,
    expiresAt: new Date(Date.now() + issueLifetime),
  }, { session });
  return { id, course, opponentDuration };
}

export async function startMatch(userId: string, id: string) {
  const collection = await competitionMatches();
  const now = new Date();
  const open = { _id: id, userId, expiresAt: { $gt: now } };
  const updated = await collection.updateOne(
    { ...open, startedAt: { $exists: false } },
    { $set: { startedAt: now, expiresAt: new Date(now.getTime() + startedLifetime) } },
  );
  return updated.matchedCount > 0 || Boolean(await collection.findOne(
    { ...open, startedAt: { $exists: true } }, { projection: { _id: 1 } },
  ));
}

function completed(outcome: MatchOutcome, coinsAwarded = 0) {
  return { status: 200, outcome, coinsAwarded } as const;
}

export async function completeMatch(userId: string, id: string, position: number, elapsedMs: number) {
  const collection = await competitionMatches();
  const current = await collection.findOne({ _id: id, userId });
  if (!current) return { status: 404 } as const;
  if (current.outcome) return completed(current.outcome, current.coinsAwarded);

  const now = new Date();
  if (!current.startedAt || !current.expiresAt || current.expiresAt <= now) return { status: 409 } as const;
  if (position > current.total || elapsedMs > now.getTime() - current.startedAt.getTime() + 500 ||
      elapsedMs < position * 100 ||
      (elapsedMs < current.opponentDuration && position !== current.total)) return { status: 422 } as const;

  const outcome = elapsedMs < current.opponentDuration ? "win" : "loss";
  const coinsAwarded = outcome === "win" ? coinsPerWin : 0;
  const projection = { outcome: 1, coinsAwarded: 1 };
  const finished = await collection.findOneAndUpdate(
    { _id: id, userId, outcome: { $exists: false }, expiresAt: { $gt: now } },
    { $set: { outcome, coinsAwarded, finishedAt: now }, $unset: { expiresAt: "" } },
    { returnDocument: "after", projection },
  );
  const saved = finished ?? await collection.findOne({ _id: id, userId }, { projection });
  return saved?.outcome ? completed(saved.outcome, saved.coinsAwarded) : { status: 409 } as const;
}

export async function readEarnedCoins(userId: string) {
  const collection = await competitionMatches();
  const total = await collection.aggregate<{ balance: number }>([
    { $match: { userId, outcome: "win" } },
    { $group: { _id: null, balance: { $sum: "$coinsAwarded" } } },
  ]).next();
  return total?.balance ?? 0;
}

const pageSize = 25;

export async function readLeaderboard(userId: string | null, query: string, page: number) {
  const collection = await competitionMatches();
  const filter = query ? [
    { $match: { $expr: { $gte: [{ $indexOfCP: ["$profile.nameSearch", { $literal: query }] }, 0] } } },
  ] : [];
  const publicFields = {
    _id: 0, rank: 1, name: "$profile.displayName", avatarId: "$profile.avatarId", wins: 1, losses: 1,
    isYou: { $eq: ["$_id", { $literal: userId }] },
  };
  const result = await collection.aggregate<{
    rows: LeaderboardEntry[]; personal: LeaderboardEntry[]; total: { count: number }[];
  }>([
    { $match: { outcome: { $in: ["win", "loss"] } } },
    { $group: {
      _id: "$userId",
      wins: { $sum: { $cond: [{ $eq: ["$outcome", "win"] }, 1, 0] } },
      losses: { $sum: { $cond: [{ $eq: ["$outcome", "loss"] }, 1, 0] } },
    } },
    { $lookup: {
      from: "competition_users", localField: "_id", foreignField: "_id",
      pipeline: [{ $project: { _id: 0, displayName: 1, nameSearch: 1, avatarId: 1 } }], as: "profile",
    } },
    { $unwind: "$profile" },
    { $match: { "profile.displayName": { $type: "string" } } },
    { $setWindowFields: {
      sortBy: { wins: -1, losses: 1, "profile.nameSearch": 1, _id: 1 },
      output: { rank: { $sum: 1, window: { documents: ["unbounded", "current"] } } },
    } },
    { $facet: {
      rows: [...filter, { $sort: { rank: 1 } }, { $skip: (page - 1) * pageSize }, { $limit: pageSize }, { $project: publicFields }],
      personal: [{ $match: { _id: userId } }, { $project: publicFields }],
      total: [...filter, { $count: "count" }],
    } },
  ]).next();
  return {
    rows: result?.rows ?? [],
    personal: result?.personal[0] ?? null,
    pages: Math.max(1, Math.ceil((result?.total[0]?.count ?? 0) / pageSize)),
  };
}
