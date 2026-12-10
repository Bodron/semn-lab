import "server-only";

import { randomUUID } from "node:crypto";
import type { ClientSession } from "mongodb";
import { mongoDatabase } from "../mongodb.server";
import type { Locale } from "../messages";
import { validSkin } from "../shop/skins";
import { competitionProfile } from "./auth.server";
import { coinsPerWin, type CourseTicket, type MatchTicket } from "./competition";
import { competitionMatches, issueMatch } from "./matches.server";
import { duelCountdownMs, matchmakingWaitMs, maxDuelProgressBatch, type DuelUpdate, type MatchAssignment, type Rival } from "./online";
import { competitionSentences, drawCompetitionSentence, previousSentenceId } from "./sentences.server";

type Entrant = Rival & { userId: string };
type QueueEntry = {
  _id: string;
  searchId: string;
  locale: Locale;
  player: Entrant;
  queuedAt: Date;
  searchUntil: Date;
  seenAt: Date;
  expiresAt: Date;
  ready: boolean;
  previousCourseId?: string;
  assigned?: { kind: "bot"; ticket: MatchTicket } | { kind: "player"; duelId: string };
};
type Duelist = Entrant & { position: number; ready: boolean; seenAt: Date };
type Duel = CourseTicket & {
  _id: string;
  locale: Locale;
  total: number;
  players: [Duelist, Duelist];
  prepareUntil: Date;
  expiresAt?: Date;
  startsAt?: Date;
  winner?: string;
  finishedAt?: Date;
  cancelled?: boolean;
};

const queuePresenceMs = 2600;
const duelPresenceMs = 15_000;
const prepareMs = 40_000;
const roundMs = 180_000;
const duelExpiryMs = 5 * 60_000;
const mongo = globalThis as typeof globalThis & { semnLabOnlineIndexes?: Promise<void> };

async function onlineCollections() {
  const db = await mongoDatabase();
  const queue = db.collection<QueueEntry>("competition_queue");
  const duels = db.collection<Duel>("competition_duels");
  mongo.semnLabOnlineIndexes ??= Promise.all([
    queue.createIndex({ locale: 1, ready: 1, queuedAt: 1 }),
    queue.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    duels.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).then(() => undefined).catch((error: unknown) => {
    delete mongo.semnLabOnlineIndexes;
    throw error;
  });
  await mongo.semnLabOnlineIndexes;
  return { db, queue, duels };
}

function rivalProfile(player: Entrant): Rival {
  return { name: player.name, avatarId: player.avatarId ?? undefined, skin: player.skin };
}

function onlineTicket(duel: Duel, userId: string): MatchAssignment {
  const rival = duel.players[userId === duel.players[0].userId ? 1 : 0];
  return {
    kind: "player",
    ticket: { id: duel._id, locale: duel.locale, course: duel.course, courseIndex: duel.courseIndex, rival: rivalProfile(rival) },
  };
}

export async function findOnlineMatch(userId: string, searchId: string, locale: Locale,
  ready: boolean, previous: unknown, begin: boolean): Promise<MatchAssignment | null> {
  const { db, queue, duels } = await onlineCollections();
  await Promise.all([competitionMatches(), competitionSentences()]);
  return db.client.withSession((session) => session.withTransaction(async (): Promise<MatchAssignment | null> => {
    const now = new Date();
    let entry = await queue.findOne({ _id: userId }, { session });
    if (entry?.assigned?.kind === "player") {
      const current = await duels.findOne({ _id: entry.assigned.duelId }, { session });
      if (current && ((!current.finishedAt && !current.cancelled && current.expiresAt && current.expiresAt > now) ||
          entry.searchId === searchId)) return onlineTicket(current, userId);
    }

    if (entry?.assigned?.kind === "bot" && entry.searchId === searchId) return entry.assigned;
    if (!entry || entry.searchId !== searchId) {
      if (!begin) return null;
      const profile = await competitionProfile(userId);
      if (!profile?.displayName) return null;
      entry = {
        _id: userId, searchId, locale, ready,
        previousCourseId: previousSentenceId(locale, previous),
        player: { userId, name: profile.displayName, avatarId: profile.avatarId,
          skin: validSkin(profile.equippedSkin) ? profile.equippedSkin : "graphite" },
        queuedAt: now, seenAt: now, searchUntil: new Date(now.getTime() + matchmakingWaitMs),
        expiresAt: new Date(now.getTime() + duelExpiryMs),
      };
      await queue.replaceOne({ _id: userId }, entry, { session, upsert: true });
    } else {
      await queue.updateOne({ _id: userId }, { $set: { ready, seenAt: now } }, { session });
    }

    const candidate = ready ? await queue.findOne({
      _id: { $ne: userId }, locale: entry.locale, ready: true, assigned: { $exists: false },
      seenAt: { $gt: new Date(now.getTime() - queuePresenceMs) }, searchUntil: { $gt: now },
    }, { session, sort: { queuedAt: 1, _id: 1 } }) : null;

    if (candidate) {
      const { course, total } = await drawCompetitionSentence(entry.locale, [entry.previousCourseId, candidate.previousCourseId], session);
      const duel: Duel = {
        _id: randomUUID(), locale: entry.locale, course, total,
        players: [{ ...candidate.player, position: 0, ready: false, seenAt: now },
          { ...entry.player, position: 0, ready: false, seenAt: now }],
        prepareUntil: new Date(now.getTime() + prepareMs),
        expiresAt: new Date(now.getTime() + duelExpiryMs),
      };
      await duels.insertOne(duel, { session });
      await queue.updateMany({ _id: { $in: [candidate._id, userId] } }, {
        $set: { assigned: { kind: "player", duelId: duel._id }, expiresAt: duel.expiresAt },
      }, { session });
      return onlineTicket(duel, userId);
    }

    if (entry.searchUntil <= now) {
      const ticket = await issueMatch(userId, entry.locale, entry.previousCourseId, session);
      const assigned = { kind: "bot", ticket } as const;
      await queue.updateOne({ _id: userId }, { $set: { assigned } }, { session });
      return assigned;
    }
    return { kind: "waiting" };
  }));
}

export async function cancelMatchSearch(userId: string, searchId: string) {
  const { queue, duels } = await onlineCollections();
  const entry = await queue.findOneAndDelete({ _id: userId, searchId });
  if (entry?.assigned?.kind === "player") {
    await duels.updateOne({
      _id: entry.assigned.duelId, startsAt: { $exists: false }, finishedAt: { $exists: false },
    }, { $set: { cancelled: true } });
  }
}

function duelUpdate(duel: Duel, userId: string): DuelUpdate {
  const you = duel.players[0].userId === userId ? 0 : 1;
  const startsAt = duel.startsAt?.getTime();
  const won = duel.winner === userId;
  return {
    startsInMs: startsAt == null ? null : startsAt - Date.now(),
    position: duel.players[you].position,
    rivalPosition: duel.players[1 - you].position,
    cancelled: duel.cancelled,
    result: duel.finishedAt && startsAt != null ? {
      outcome: won ? "win" : "loss",
      coinsAwarded: won ? coinsPerWin : 0,
      elapsedMs: Math.max(0, duel.finishedAt.getTime() - startsAt),
    } : undefined,
  };
}

async function finishDuel(id: string, userId: string): Promise<Duel | null> {
  const { db, duels } = await onlineCollections();
  const matches = await competitionMatches();
  return db.client.withSession((session: ClientSession) => session.withTransaction(async () => {
    const duel = await duels.findOne({ _id: id, "players.userId": userId }, { session });
    if (!duel || duel.finishedAt || duel.cancelled || !duel.startsAt) return duel;

    const now = new Date();
    const elapsed = now.getTime() - duel.startsAt.getTime();
    const winner = duel.players[0].userId === userId ? 0 : 1;
    if (elapsed < duel.total * 100 || elapsed >= roundMs ||
        duel.players[winner].position + maxDuelProgressBatch < duel.total) return duel;
    await duels.updateOne({ _id: id }, {
      $set: { winner: userId, finishedAt: now, [`players.${winner}.position`]: duel.total },
      $unset: { expiresAt: "" },
    }, { session });
    await matches.insertMany(duel.players.map((player, index) => ({
      _id: `${id}:${index}`, duelId: id, userId: player.userId, outcome: index === winner ? "win" : "loss",
      coinsAwarded: index === winner ? coinsPerWin : 0,
      locale: duel.locale, total: duel.total, opponentDuration: elapsed,
      ...(duel.course ? { course: duel.course } : { courseIndex: duel.courseIndex }),
      startedAt: duel.startsAt, finishedAt: now,
    })), { session });
    duel.players[winner].position = duel.total;
    return { ...duel, winner: userId, finishedAt: now };
  }));
}

export async function syncDuel(userId: string, id: string, ready: boolean, position: number): Promise<DuelUpdate | null> {
  const { duels } = await onlineCollections();
  const filter = { _id: id, "players.userId": userId };
  const current = await duels.findOne(filter);
  if (!current) return null;
  if (current.finishedAt || current.cancelled) return duelUpdate(current, userId);

  const now = new Date();
  const active = { ...filter, finishedAt: { $exists: false }, cancelled: { $ne: true } };
  const index = current.players[0].userId === userId ? 0 : 1;
  const slot = `players.${index}`;
  const elapsed = current.startsAt ? now.getTime() - current.startsAt.getTime() : -1;
  const plausible = elapsed >= position * 100 && elapsed < roundMs && position <= current.total &&
    position <= current.players[index].position + maxDuelProgressBatch;

  if (plausible && position === current.total) {
    const saved = await finishDuel(id, userId);
    return saved ? duelUpdate(saved, userId) : null;
  }

  let latest = await duels.findOneAndUpdate(active, {
    $set: { [`${slot}.ready`]: ready },
    $max: { [`${slot}.seenAt`]: now, ...(plausible ? { [`${slot}.position`]: position } : {}) },
  }, { returnDocument: "after" }) ?? await duels.findOne(filter);
  if (!latest || latest.finishedAt || latest.cancelled) return latest ? duelUpdate(latest, userId) : null;

  const stale = new Date(now.getTime() - duelPresenceMs);
  if (!latest.startsAt && latest.prepareUntil > now && latest.players.every((player) => player.ready && player.seenAt > stale)) {
    latest = await duels.findOneAndUpdate({
      ...active, startsAt: { $exists: false },
      "players.0.ready": true, "players.1.ready": true,
      "players.0.seenAt": { $gt: stale }, "players.1.seenAt": { $gt: stale },
    }, { $set: { startsAt: new Date(now.getTime() + duelCountdownMs) } }, {
      returnDocument: "after",
    }) ?? await duels.findOne(filter) ?? latest;
  } else if ((!latest.startsAt && latest.prepareUntil <= now) ||
      (latest.startsAt && (now.getTime() - latest.startsAt.getTime() >= roundMs ||
        latest.players.some((player) => player.seenAt <= stale)))) {
    latest = await duels.findOneAndUpdate({
      ...active,
      $or: [
        { startsAt: { $exists: false }, prepareUntil: { $lte: now } },
        { startsAt: { $lte: new Date(now.getTime() - roundMs) } },
        { startsAt: { $exists: true }, "players.0.seenAt": { $lte: stale } },
        { startsAt: { $exists: true }, "players.1.seenAt": { $lte: stale } },
      ],
    }, { $set: { cancelled: true } }, {
      returnDocument: "after",
    }) ?? await duels.findOne(filter) ?? latest;
  }
  return duelUpdate(latest, userId);
}
