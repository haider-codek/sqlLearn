
import { database as db } from "./db-services"


export function addUser(name: string, email: string) {
  db.execute(
    "INSERT INTO users (name, email) VALUES (?, ?);",
    [name, email]
  );
  const res = db.execute<{ id: number }>("SELECT last_insert_rowid() AS id;");
  const userId = res.rows._array[0]?.id;
  console.log("Added user id:", userId);
  return userId;
}

export function addAccount(userId: number, name: string) {
  db.execute(
    "INSERT INTO accounts (user_id, name) VALUES (?, ?);",
    [userId, name]
  );
  const res = db.execute<{ id: number }>("SELECT last_insert_rowid() AS id;");
  const accountId = res.rows._array[0]?.id;
  console.log("Added account id:", accountId);
  return accountId;
}

export function addEntry(
  accountId: number,
  debit: number,
  credit: number,
  description: string
) {
  db.execute(
    `INSERT INTO entries (account_id, debit, credit, description)
     VALUES (?, ?, ?, ?);`,
    [accountId, debit, credit, description]
  );
  const res = db.execute<{ id: number }>("SELECT last_insert_rowid() AS id;");
  const entryId = res.rows._array[0]?.id;
  console.log("Added entry id:", entryId, { debit, credit });
  return entryId;
}