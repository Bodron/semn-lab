import "server-only";

import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { MongoServerError } from "mongodb";
import { termsVersion } from "../analytics/model";
import { mongoDatabase } from "../mongodb.server";
import { searchableName } from "./competition";
import type { SkinCollection } from "../shop/skins";

export const competitionCookie = "semn_lab_session";
export const sessionSeconds = 7 * 24 * 60 * 60;

const deriveKey = promisify(scrypt);
const keyLength = 64;
const attemptWindowMs = 15 * 60 * 1000;
const attemptLimit = 10;

type User = SkinCollection & {
  _id: string;
  salt: string;
  passwordHash: string;
  termsVersion?: string;
  termsAcceptedAt?: Date;
  displayName?: string;
  nameSearch?: string;
  avatarId?: string;
};
type Session = { _id: string; userId: string; expiresAt: Date };
type Attempts = { _id: string; count: number; expiresAt: Date };
const mongo = globalThis as typeof globalThis & { semnLabAuthIndexes?: Promise<void> };

export async function competitionUsers() {
  return (await mongoDatabase()).collection<User>("competition_users");
}

async function authCollections() {
  const db = await mongoDatabase();
  const users = db.collection<User>("competition_users");
  const sessions = db.collection<Session>("competition_sessions");
  const attempts = db.collection<Attempts>("competition_auth_attempts");

  mongo.semnLabAuthIndexes ??= Promise.all([
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    users.createIndex({ avatarId: 1 }, { sparse: true }),
  ]).then(() => undefined).catch((error: unknown) => {
    delete mongo.semnLabAuthIndexes;
    throw error;
  });
  await mongo.semnLabAuthIndexes;
  return { users, sessions, attempts };
}

export function normalizeEmail(email: unknown) {
  if (typeof email !== "string") return null;
  const value = email.trim().toLowerCase();
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

export function validPassword(password: unknown, registering: boolean): password is string {
  return typeof password === "string" && password.length >= (registering ? 8 : 1) && password.length <= 64;
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function authenticate(email: string, password: string, displayName: string | null) {
  const { users, sessions, attempts } = await authCollections();
  const window = Math.floor(Date.now() / attemptWindowMs);
  const attempt = await attempts.findOneAndUpdate(
    { _id: `${digest(email)}-${window}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * attemptWindowMs) } },
    { upsert: true, returnDocument: "after" },
  );
  if (attempt && attempt.count > attemptLimit) return { status: 429 } as const;

  if (displayName) {
    const salt = randomBytes(16).toString("hex");
    const key = await deriveKey(password, salt, keyLength) as Buffer;
    try {
      await users.insertOne({
        _id: email, salt, passwordHash: key.toString("hex"),
        displayName, nameSearch: searchableName(displayName),
        termsVersion, termsAcceptedAt: new Date(),
      });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) return { status: 409 } as const;
      throw error;
    }
  } else {
    const user = await users.findOne({ _id: email });
    const key = await deriveKey(password, user?.salt ?? "semn-lab-missing-account", keyLength) as Buffer;
    const expected = user ? Buffer.from(user.passwordHash, "hex") : Buffer.alloc(keyLength);
    if (!timingSafeEqual(key, expected) || !user) return { status: 401 } as const;
  }

  const token = randomBytes(32).toString("base64url");
  await sessions.insertOne({
    _id: digest(token),
    userId: email,
    expiresAt: new Date(Date.now() + sessionSeconds * 1000),
  });
  return { status: 200, token } as const;
}

export async function competitionSessionUser(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const db = await mongoDatabase();
  const session = await db.collection<Session>("competition_sessions").findOne({
    _id: digest(token),
    expiresAt: { $gt: new Date() },
  }, { projection: { userId: 1 } });
  return session?.userId ?? null;
}

export async function hasCompetitionSession(token: string | undefined) {
  return Boolean(await competitionSessionUser(token));
}

export async function competitionDisplayName(userId: string) {
  return (await competitionProfile(userId))?.displayName ?? null;
}

export async function competitionProfile(userId: string) {
  const users = await competitionUsers();
  return users.findOne<Pick<User, "_id" | "displayName" | "avatarId" | "equippedSkin">>(
    { _id: userId }, { projection: { displayName: 1, avatarId: 1, equippedSkin: 1 } },
  );
}

export async function changeCompetitionAvatar(userId: string, previous: string | undefined, next: string | undefined) {
  const { users } = await authCollections();
  const result = await users.updateOne(
    { _id: userId, avatarId: previous ?? { $exists: false } },
    next ? { $set: { avatarId: next } } : { $unset: { avatarId: "" } },
  );
  return result.matchedCount === 1;
}

export async function hasCompetitionAvatar(avatarId: string) {
  const db = await mongoDatabase();
  return Boolean(await db.collection<User>("competition_users").findOne({ avatarId }, { projection: { _id: 1 } }));
}

export async function setCompetitionDisplayName(userId: string, displayName: string) {
  const db = await mongoDatabase();
  const result = await db.collection<User>("competition_users").updateOne(
    { _id: userId, displayName: { $exists: false } },
    { $set: { displayName, nameSearch: searchableName(displayName) } },
  );
  return result.matchedCount === 1;
}

export async function endCompetitionSession(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const db = await mongoDatabase();
  await db.collection<Session>("competition_sessions").deleteOne({ _id: digest(token) });
}
