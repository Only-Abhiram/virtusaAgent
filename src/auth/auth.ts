import type { Collection } from "mongodb";
import { getDb } from "../db/db";

interface AuthCustomerSession {
  customerId: string;
  cif: string;
  createdAt: Date;
  expiresAt: Date;
}

export async function storeAuthCustomerSession(
  customerId: string,
  cif: string,
  expiresAt: Date,
): Promise<void> {
  const database = await getDb();
  const collection: Collection<AuthCustomerSession> =
    database.collection("auth_customer_sessions");

  await collection.createIndex({ customerId: 1 }, { unique: true });
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await collection.insertOne({
    customerId,
    cif,
    createdAt: new Date(),
    expiresAt,
  });
}

export async function getActiveCifForCustomer(
  customerId: string,
): Promise<string | null> {
  const database = await getDb();
  const collection: Collection<AuthCustomerSession> =
    database.collection("auth_customer_sessions");
  const session = await collection.findOne({
    customerId,
    expiresAt: { $gt: new Date() },
  });

  return session?.cif ?? null;
}

export async function revokeAuthCustomerSession(
  customerId: string,
): Promise<void> {
  const database = await getDb();
  const collection: Collection<AuthCustomerSession> =
    database.collection("auth_customer_sessions");
  await collection.deleteOne({ customerId });
}
