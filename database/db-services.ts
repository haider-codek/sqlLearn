import { open } from "react-native-nitro-sqlite";

//  open(): creates the database file if needed
export const database = open({ name: "sqlLearn.sqlite" });

// Turn on foreign keys so SQLite enforces relationships
// execute(): for a small query that needs an immediate result
database.execute("PRAGMA foreign_keys = ON;");

console.log("Step 2 done: database opened");