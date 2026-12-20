import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const customerDatabasePath = join(
  process.cwd(),
  "bank_data",
  "data",
  "loan_bank.db",
);

export function verifyCifAndEmail(cif: string, email: string): boolean {
  const database = new DatabaseSync(customerDatabasePath, { readOnly: true });

  try {
    const match = database
      .prepare(
        `SELECT 1
         FROM customers
         WHERE cif = ? AND lower(trim(email)) = lower(trim(?))
         LIMIT 1`,
      )
      .get(cif, email);
    return match !== undefined;
  } finally {
    database.close();
  }
}
