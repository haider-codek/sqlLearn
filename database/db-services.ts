import { open } from "react-native-nitro-sqlite"

export const database = open({ name: "lean.sqlite" }) // create or open database file

// Configure pragmas once on connection startup
database.execute("PRAGMA journal_mode = WAL;") // make writing & reading operation smooth
database.execute("PRAGMA foreign_keys = ON;") // help to maintain relations b/w tables
database.execute("PRAGMA busy_timeout = 5000;") // wait upto 5 second  if the database is locked.