import { Db, MongoClient } from "mongodb";

let mongoClient: MongoClient;
let db: Db;

/**
 * Lazily connects to MongoDB (using MONGODB_URI env var) and caches the
 * connection so it's reused across SQS message handler invocations.
 */
export const connectDB = async () => {
  if (!mongoClient) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error("MONGODB_URI environment variable is required");
    }
    mongoClient = await MongoClient.connect(uri);
    db = mongoClient.db("quote");
    console.log("✅ Connected to MongoDB");
  }
  return mongoClient;
};

/**
 * Returns the cached `quotes` collection, connecting first if needed.
 */
export const getQuoteCollection = async () => {
  if (!mongoClient) {
    await connectDB();
  }
  if (db) return db.collection("quotes");
  throw new Error("No Quote Collection found");
};
