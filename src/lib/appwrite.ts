import { Client, ID, TablesDB, Query } from "appwrite";
import { defaultCredits } from "./consts";

const client = new Client()
  .setEndpoint(import.meta.env.PUBLIC_APPWRITE_ENDPOINT!)
  .setProject(import.meta.env.PUBLIC_APPWRITE_PROJECT_ID!);

const table = new TablesDB(client);

const DATABASE_ID = import.meta.env.PUBLIC_APPWRITE_DB!;
const CREDITS_TABLE = import.meta.env.PUBLIC_APPWRITE_TABLE!;

export interface CreditRow {
  $id: string;
  user_id: string;
  credits: number;
  email?: string | null;
}

function requireID(userID: string) {
  if (!userID) throw new Error("No user ID provided");
  return userID;
}

/** A user's credit row, or null if they don't have one yet. */
export async function getUserInfo(userID: string): Promise<CreditRow | null> {
  const res = await table.listRows(DATABASE_ID, CREDITS_TABLE, [
    Query.equal("user_id", requireID(userID)),
    Query.limit(1),
  ]);
  return (res.rows[0] as unknown as CreditRow) ?? null;
}

/** A user's credit row, created with the starter credits if missing. Backfills email. */
export async function getOrCreateUserAccount(userID: string, email?: string): Promise<CreditRow> {
  const id = requireID(userID);
  const existing = await getUserInfo(id);
  if (existing) {
    if (email && !existing.email) {
      await table
        .updateRow(DATABASE_ID, CREDITS_TABLE, existing.$id, { email })
        .catch((err) => console.error("Failed to backfill email:", err));
    }
    return existing;
  }

  try {
    const row = await table.createRow(DATABASE_ID, CREDITS_TABLE, ID.unique(), {
      user_id: id,
      credits: defaultCredits,
      email: email ?? null,
    });
    return row as unknown as CreditRow;
  } catch (error: any) {
    // Another request created the row between our check and createRow.
    if (error?.code === 409) {
      const row = await getUserInfo(id);
      if (row) return row;
    }
    throw error;
  }
}

/**
 * Atomically take one credit. Returns the new balance, or null when the
 * user has no credits left (Appwrite refuses to go below 0).
 */
export async function spendCredit(userID: string): Promise<number | null> {
  const row = await getUserInfo(userID);
  if (!row || row.credits <= 0) return null;
  try {
    const updated = await table.decrementRowColumn(DATABASE_ID, CREDITS_TABLE, row.$id, "credits", 1, 0);
    return (updated as unknown as CreditRow).credits;
  } catch (error: any) {
    if (error?.code === 400 || error?.code === 409) return null; // would drop below min
    throw error;
  }
}

/** Atomically add credits, creating the account first if needed. Returns the new balance. */
export async function addCredits(userID: string, amount: number, email?: string): Promise<number> {
  const row = await getOrCreateUserAccount(userID, email);
  const updated = await table.incrementRowColumn(DATABASE_ID, CREDITS_TABLE, row.$id, "credits", amount);
  return (updated as unknown as CreditRow).credits;
}

/** Total number of accounts. */
export async function getTotalUserCount(): Promise<number> {
  const res = await table.listRows(DATABASE_ID, CREDITS_TABLE, [Query.limit(1)]);
  return res.total;
}
