import { SQLiteValue } from "react-native-nitro-sqlite"

export interface UserRecord {
  id: number
  name: string
  email: string
  currency_code: string
  currency_symbol: string
  drive_file_id: string | null
  last_backup_at: number
  is_dirty: number
  created_at: string
  updated_at: string
  [key: string]: SQLiteValue
}

export type IdRow = { id: number; [key: string]: SQLiteValue }
