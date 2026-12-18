import { load, loadString, remove, save, saveString } from "@/utils/storage" // your MMKV module

export interface CurrencyOption {
  code: string
  symbol: string
  label: string
}

export interface PersistedSession {
  email: string
  name: string
  idToken?: string | null
  savedAt: number
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: "PKR", symbol: "₨", label: "Pakistani Rupee" },
  { code: "USD", symbol: "$", label: "US Dollar" },
  { code: "CAD", symbol: "CA$", label: "Canadian Dollar" },
  { code: "INR", symbol: "₹", label: "Indian Rupee" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "GBP", symbol: "£", label: "British Pound" },
  { code: "AED", symbol: "د.إ", label: "UAE Dirham" },
]

const STORAGE_KEYS = {
  SESSION: "finance.auth.session",
  CURRENCY: "finance.prefs.currency",
  PICK_CURRENCY: "finance.prefs.pick_currency",
} as const

export const toCents = (amount: number): number => Math.round(amount * 100)
export const fromCents = (cents: number): number => Number((cents / 100).toFixed(2))
export const formatMoney = (cents: number, symbol: string): string =>
  `${symbol}${fromCents(cents).toFixed(2)}`

export const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

export const getSavedSession = (): PersistedSession | null =>
  load<PersistedSession>(STORAGE_KEYS.SESSION)

export const saveSession = (session: PersistedSession): boolean =>
  save(STORAGE_KEYS.SESSION, session)

export const clearSession = (): void => remove(STORAGE_KEYS.SESSION)

export const getSavedCurrency = (): CurrencyOption =>
  load<CurrencyOption>(STORAGE_KEYS.CURRENCY) ?? CURRENCY_OPTIONS[1]

export const saveCurrency = (currency: CurrencyOption): void => {
  save(STORAGE_KEYS.CURRENCY, currency)
  saveString(STORAGE_KEYS.PICK_CURRENCY, "0")
}

export const shouldPickCurrency = (): boolean =>
  loadString(STORAGE_KEYS.PICK_CURRENCY) === "1"

export const setShouldPickCurrency = (needed: boolean): void => {
  saveString(STORAGE_KEYS.PICK_CURRENCY, needed ? "1" : "0")
}

export const buildMultipartBackupBody = (
  boundary: string,
  metadata: Record<string, unknown>,
  base64Data: string,
): string =>
  `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
  `--${boundary}\r\nContent-Type: application/x-sqlite3\r\nContent-Transfer-Encoding: base64\r\n\r\n${base64Data}\r\n` +
  `--${boundary}--`