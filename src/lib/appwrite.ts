import { Client, ID, TablesDB, Query } from "appwrite";

const client = new Client()
  .setEndpoint(import.meta.env.PUBLIC_APPWRITE_ENDPOINT!)
  .setProject(import.meta.env.PUBLIC_APPWRITE_PROJECT_ID!);

const table = new TablesDB(client);

const DATABASE_ID = import.meta.env.PUBLIC_APPWRITE_DB!;
const USERS_TABLE = import.meta.env.PUBLIC_APPWRITE_TABLE!;

// One row per signed-up user. Used for the sign-up count and to know who uses Figstro.
// The `credits` column is left over from the paid version; new rows still set it
// in case the column is required by the table schema.
const LEGACY_CREDITS = 0;

export interface UserRow {
  $id: string;
  user_id: string;
  email?: string | null;
}

function requireID(userID: string) {
  if (!userID) throw new Error("No user ID provided");
  return userID;
}

/** A user's row, or null if they don't have one yet. */
export async function getUserInfo(userID: string): Promise<UserRow | null> {
  const res = await table.listRows(DATABASE_ID, USERS_TABLE, [
    Query.equal("user_id", requireID(userID)),
    Query.limit(1),
  ]);
  return (res.rows[0] as unknown as UserRow) ?? null;
}

/** A user's row, created if missing. Backfills email. */
export async function getOrCreateUserAccount(userID: string, email?: string): Promise<UserRow> {
  const id = requireID(userID);
  const existing = await getUserInfo(id);
  if (existing) {
    if (email && !existing.email) {
      await table
        .updateRow(DATABASE_ID, USERS_TABLE, existing.$id, { email })
        .catch((err) => console.error("Failed to backfill email:", err));
    }
    return existing;
  }

  try {
    const row = await table.createRow(DATABASE_ID, USERS_TABLE, ID.unique(), {
      user_id: id,
      credits: LEGACY_CREDITS,
      email: email ?? null,
    });
    return row as unknown as UserRow;
  } catch (error: any) {
    // Another request created the row between our check and createRow.
    if (error?.code === 409) {
      const row = await getUserInfo(id);
      if (row) return row;
    }
    throw error;
  }
}

/** Total number of accounts. */
export async function getTotalUserCount(): Promise<number> {
  const res = await table.listRows(DATABASE_ID, USERS_TABLE, [Query.limit(1)]);
  return res.total;
}
