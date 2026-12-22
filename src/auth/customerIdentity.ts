import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { logEvent, safeErrorType } from "../logging";

const customerDatabasePath = join(
  process.cwd(),
  "bank_data",
  "data",
  "loan_bank.db",
);

/** Verify the supplied login details against the local customer database. */
export function verifyCifAndEmail(cif: string, email: string): boolean {
  const startedAt = Date.now();
  let database: DatabaseSync | undefined;

  try {
    database = new DatabaseSync(customerDatabasePath, { readOnly: true });
    const match = database
      .prepare(
        `SELECT 1
         FROM customers
         WHERE cif = ? AND lower(trim(email)) = lower(trim(?))
         LIMIT 1`,
      )
      .get(cif, email);
    logEvent("info", "auth.identity_lookup", {
      operation: "verify_demo_credentials",
      outcome: match !== undefined ? "match" : "no_match",
      durationMs: Date.now() - startedAt,
    });
    return match !== undefined;
  } catch (error) {
    logEvent("error", "auth.identity_lookup", {
      operation: "verify_demo_credentials",
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    throw error;
  } finally {
    try {
      database?.close();
    } catch (error) {
      logEvent("error", "auth.identity_lookup", {
        operation: "close_database",
        outcome: "failure",
        durationMs: Date.now() - startedAt,
        errorType: safeErrorType(error),
      });
      throw error;
    }
  }
}
