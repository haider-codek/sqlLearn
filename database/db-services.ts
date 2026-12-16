import { open } from "react-native-nitro-sqlite"

export const database = open({ name: "finance.sqlite" })

// Configure pragmas once on connection startup
database.execute("PRAGMA journal_mode = WAL;")
database.execute("PRAGMA foreign_keys = ON;")
database.execute("PRAGMA busy_timeout = 5000;")