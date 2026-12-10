import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
import { seedCompetitionSentences, sentenceCollection } from "../app/concurs/sentence-catalog.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.MONGODB_URI) throw new Error("Missing MONGODB_URI");

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
try {
  const db = client.db(process.env.MONGODB_DB || "semn_lab");
  const { upsertedCount, perLanguage } = await seedCompetitionSentences(db);
  console.log(`${db.databaseName}.${sentenceCollection}: ${perLanguage} seed sentences per language, ${upsertedCount} newly inserted.`);
} catch (error) {
  console.error("Could not import competition sentences:", error.name, error.code ?? "");
  process.exitCode = 1;
} finally {
  await client.close();
}
