import { createHash } from "node:crypto";
import legacy from "./legacy-sentences.json" with { type: "json" };
import extra from "./extra-sentences.json" with { type: "json" };

export const sentenceCollection = "competition_sentences";

/** @param {string} locale @param {string} text */
export function sentenceId(locale, text) {
  const hash = createHash("sha256").update(text.normalize("NFC")).digest("hex").slice(0, 24);
  return `${locale}:${hash}`;
}

/** @param {import("mongodb").Db} db */
export async function seedCompetitionSentences(db) {
  const catalog = db.collection(sentenceCollection);
  const pairs = [...legacy, ...extra];
  const sentences = pairs.flatMap(([ro, en]) => [
    { _id: sentenceId("ro", ro), locale: "ro", text: ro, active: true },
    { _id: sentenceId("en", en), locale: "en", text: en, active: true },
  ]);
  const { upsertedCount } = await catalog.bulkWrite(sentences.map((sentence) => ({
    updateOne: { filter: { _id: sentence._id }, update: { $setOnInsert: sentence }, upsert: true },
  })), { ordered: false });
  return { upsertedCount, perLanguage: pairs.length };
}
