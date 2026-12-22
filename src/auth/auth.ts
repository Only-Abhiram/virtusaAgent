import type { Collection } from "mongodb";
import { getDb } from "../db/db";
import { withLoggedOperation } from "../logging";

interface AuthCustomerSession {
  customerId: string;
  cif: string;
  createdAt: Date;
  expiresAt: Date;
}

/** Persist a new authenticated customer session with its expiration timestamp. */
export async function storeAuthCustomerSession(
  customerId: string,
  cif: string,
  expiresAt: Date,
): Promise<void> {
  await withLoggedOperation("persistence.auth_session", "store", async () => {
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
  });
}

/** Return the CIF for an active server-side customer session, if present. */
export async function getActiveCifForCustomer(
  customerId: string,
): Promise<string | null> {
  return withLoggedOperation(
    "persistence.auth_session",
    "lookup_active",
    async () => {
      const database = await getDb();
      const collection: Collection<AuthCustomerSession> =
        database.collection("auth_customer_sessions");
      const session = await collection.findOne({
        customerId,
        expiresAt: { $gt: new Date() },
      });

      return session?.cif ?? null;
    },
  );
}

/** Revoke a customer's server-side authentication session. */
export async function revokeAuthCustomerSession(
  customerId: string,
): Promise<void> {
  await withLoggedOperation("persistence.auth_session", "revoke", async () => {
    const database = await getDb();
    const collection: Collection<AuthCustomerSession> =
      database.collection("auth_customer_sessions");
    await collection.deleteOne({ customerId });
  });
}
