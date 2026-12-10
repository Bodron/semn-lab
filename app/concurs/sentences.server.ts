import "server-only";

import { ObjectId, type ClientSession, type Document } from "mongodb";
import type { Locale } from "../messages";
import { mongoDatabase } from "../mongodb.server";
import { parseSentence } from "../sentences";
import legacy from "./legacy-sentences.json";
import { seedCompetitionSentences, sentenceCollection, sentenceId } from "./sentence-catalog.mjs";

type CatalogSentence = { _id: string | ObjectId; locale: Locale; text: string; active?: boolean };
let seeded: Promise<unknown> | undefined;

export async function competitionSentences() {
  const db = await mongoDatabase();
  seeded ??= seedCompetitionSentences(db).catch((error: unknown) => {
    seeded = undefined;
    throw error;
  });
  await seeded;
  return db.collection<CatalogSentence>(sentenceCollection);
}

export function previousSentenceId(locale: Locale, value: unknown) {
  if (typeof value === "string" && value.length <= 100) return value;
  if (typeof value === "number" && Number.isInteger(value)) {
    const text = legacy[value]?.[locale === "ro" ? 0 : 1];
    if (text) return sentenceId(locale, text);
  }
}

export async function drawCompetitionSentence(locale: Locale, previous: (string | undefined)[], session?: ClientSession) {
  const catalog = await competitionSentences();
  const excluded = previous.flatMap((id) => id === undefined ? [] :
    ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id]);
  const match = { locale, active: { $ne: false } };

  async function sample(filter: Document) {
    const candidates = await catalog.aggregate<Pick<CatalogSentence, "_id" | "text">>([
      { $match: { ...filter, text: { $type: "string" } } },
      { $sample: { size: 8 } },
      { $project: { text: 1 } },
    ], { session }).toArray();
    for (const { _id, text } of candidates) {
      if (text.length > 140 || (typeof _id !== "string" && !(_id instanceof ObjectId))) continue;
      const sentence = parseSentence(text);
      if (sentence) return { course: { id: String(_id), text: sentence.text }, total: sentence.letters.length };
    }
  }

  const selected = await sample({ ...match, _id: { $nin: excluded } });
  if (selected) return selected;
  const fallback = excluded.length ? await sample(match) : undefined;
  if (fallback) return fallback;
  throw new Error(`No playable competition sentences for ${locale}`);
}
