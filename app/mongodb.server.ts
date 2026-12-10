import "server-only";

import { MongoClient, type Db } from "mongodb";

const mongo = globalThis as typeof globalThis & { semnLabDatabase?: Promise<Db> };

export function mongoDatabase() {
  if (!mongo.semnLabDatabase) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("Missing MONGODB_URI");

    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    mongo.semnLabDatabase = client.connect()
      .then(() => client.db(process.env.MONGODB_DB || "semn_lab"))
      .catch(async (error: unknown) => {
        delete mongo.semnLabDatabase;
        await client.close();
        throw error;
      });
  }
  return mongo.semnLabDatabase;
}
