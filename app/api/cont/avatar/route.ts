import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import {
  changeCompetitionAvatar, competitionCookie, competitionProfile, competitionSessionUser,
} from "../../../concurs/auth.server";
import { avatarFormats, maxAvatarBytes } from "../../../cont/avatar";
import { avatarStorageConfigured, removeAvatar, uploadAvatar } from "../../../cont/avatar-storage.server";

const headers = { "Cache-Control": "no-store" };
const reply = (status: number) => new NextResponse(null, { status, headers });

async function getAccount(request: NextRequest) {
  const user = await competitionSessionUser(request.cookies.get(competitionCookie)?.value);
  return user ? competitionProfile(user) : null;
}

async function boundedImage(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const parts: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts, bytes);
      bytes += value.byteLength;
      if (bytes > maxAvatarBytes) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function avatarImage(input: Buffer) {
  const image = sharp(input, { limitInputPixels: 25_000_000, failOn: "warning" });
  const { format, pages } = await image.metadata();
  if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) !== 1) return null;
  return image.autoOrient().resize(256, 256, { fit: "cover" }).webp({ quality: 84 }).toBuffer();
}

export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  try {
    const account = await getAccount(request);
    if (!account) return reply(401);
    if (!avatarStorageConfigured()) return reply(503);
    if (!avatarFormats.includes(request.headers.get("content-type") ?? "")) return reply(415);
    if (Number(request.headers.get("content-length")) > maxAvatarBytes) return reply(413);

    const input = await boundedImage(request);
    if (!input) return reply(413);
    const image = await avatarImage(input).catch(() => null);
    if (!image) return reply(422);

    const id = randomUUID();
    await uploadAvatar(id, image);
    if (!await changeCompetitionAvatar(account._id, account.avatarId, id)) {
      await removeAvatar(id).catch(() => undefined);
      return reply(409);
    }
    if (account.avatarId) await removeAvatar(account.avatarId).catch(() => undefined);
    return NextResponse.json({ avatarId: id }, { status: 201, headers });
  } catch {
    return reply(503);
  }
}

export async function DELETE(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return reply(403);
  try {
    const account = await getAccount(request);
    if (!account) return reply(401);
    if (!account.avatarId) return reply(204);
    if (!await changeCompetitionAvatar(account._id, account.avatarId, undefined)) return reply(409);
    await removeAvatar(account.avatarId).catch(() => undefined);
    return reply(204);
  } catch {
    return reply(503);
  }
}
