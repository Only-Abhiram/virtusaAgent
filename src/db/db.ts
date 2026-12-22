import { MongoClient, Db } from "mongodb";
import "dotenv/config";
import { withLoggedOperation } from "../logging";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "myDatabase";

if (!uri) {
  throw new Error("Please define the MONGODB_URI environment variable");
}

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

let client: MongoClient;
let clientPromise: Promise<MongoClient>;

/** Connect to MongoDB and log only the operation outcome and elapsed time. */
function connectMongoClient(mongoClient: MongoClient): Promise<MongoClient> {
  return withLoggedOperation("persistence.mongo", "connect", () =>
    mongoClient.connect(),
  );
}

if (process.env.NODE_ENV === "development") {
  if (!global._mongoClientPromise) {
    client = new MongoClient(uri);
    global._mongoClientPromise = connectMongoClient(client);
  }
  clientPromise = global._mongoClientPromise;
} else {
  client = new MongoClient(uri);
  clientPromise = connectMongoClient(client);
}

/** Resolve the configured MongoDB database after the client is connected. */
export async function getDb(): Promise<Db> {
  const connectedClient = await clientPromise;
  return connectedClient.db(dbName);
}

export default clientPromise;
