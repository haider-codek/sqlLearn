import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react"
import { GoogleSignin } from "@react-native-google-signin/google-signin"
import RNFS from "react-native-fs"
import { database as db } from "database/db-services"
import {
  AccountRecord,
  AccountSummary,
  addAccount,
  addEntry,
  EntryRecord,
  getAccountsByUser,
  getEntriesByAccount,
  getMultipleAccountsSummary,
  getSingleAccountSummary,
  markUserBackupComplete,
  updateUserCurrency,
  UserRecord,
} from "database/queries"
import { buildMultipartBackupBody, sleep } from "@/utils/ledgerHelpers"

const DB_FILENAME = "lean.sqlite"
const BACKUP_FILENAME = "leni-backup.sqlite"
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

export interface DriveStorageQuota {
  usageBytes: number
  usageInDriveBytes: number
  limitBytes: number | null
}

async function driveFetchWithBackoff(url: string, init: RequestInit, retries = 4): Promise<Response> {
  let attempt = 0
  while (true) {
    const res = await fetch(url, init)
    if (res.status !== 429 && res.status < 500) return res
    if (attempt >= retries) return res
    await sleep(5000 + Math.random() * 25000 + attempt * 2000)
    attempt += 1
  }
}

async function getAccessToken(): Promise<string> {
  const { accessToken } = await GoogleSignin.getTokens()
  if (!accessToken) throw new Error("Missing Google access token")
  return accessToken
}

async function getLocalDbPath(): Promise<string> {
  const candidates = [
    `${RNFS.DocumentDirectoryPath}/${DB_FILENAME}`,
    `${RNFS.LibraryDirectoryPath}/LocalDatabase/${DB_FILENAME}`,
    `${RNFS.DocumentDirectoryPath}/../databases/${DB_FILENAME}`,
  ]
  for (const p of candidates) {
    if (await RNFS.exists(p)) return p
  }
  return candidates[0]
}

async function findBackupFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`)
  const res = await driveFetchWithBackoff(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!res.ok) return null
  const json = await res.json()
  return json.files?.[0]?.id ?? null
}

export const ledgerApi = createApi({
  reducerPath: "ledgerApi",
  baseQuery: fakeBaseQuery(),
  tagTypes: ["Accounts", "Entries", "Summary", "Quota"],
  endpoints: (builder) => ({
    getAccounts: builder.query<AccountRecord[], number>({
      queryFn: async (userId) => ({ data: await getAccountsByUser(userId) }),
      providesTags: (_r, _e, userId) => [{ type: "Accounts", id: userId }],
    }),

    getEntries: builder.query<EntryRecord[], number>({
      queryFn: async (accountId) => ({ data: await getEntriesByAccount(accountId) }),
      providesTags: (_r, _e, accountId) => [{ type: "Entries", id: accountId }],
    }),

    getSummary: builder.query<
      AccountSummary,
      { mode: "single" | "multiple"; userId: number; accountId?: number; accountIds: number[] }
    >({
      queryFn: async ({ mode, userId, accountId, accountIds }) => {
        if (mode === "single") {
          if (!accountId) {
            return {
              data: {
                total_debit_cents: 0,
                total_credit_cents: 0,
                active_balance_cents: 0,
                total_debit: 0,
                total_credit: 0,
                active_balance: 0,
              },
            }
          }
          return { data: await getSingleAccountSummary(accountId) }
        }
        return { data: await getMultipleAccountsSummary(accountIds, userId) }
      },
      providesTags: ["Summary"],
    }),

    getDriveQuota: builder.query<DriveStorageQuota | null, void>({
      queryFn: async () => {
        try {
          const accessToken = await getAccessToken()
          const res = await driveFetchWithBackoff(
            "https://www.googleapis.com/drive/v3/about?fields=storageQuota",
            { headers: { Authorization: `Bearer ${accessToken}` } },
          )
          if (!res.ok) return { data: null }
          const quota = (await res.json()).storageQuota
          if (!quota) return { data: null }
          return {
            data: {
              usageBytes: Number(quota.usage ?? 0),
              usageInDriveBytes: Number(quota.usageInDrive ?? 0),
              limitBytes: quota.limit ? Number(quota.limit) : null,
            },
          }
        } catch {
          return { data: null }
        }
      },
      providesTags: ["Quota"],
    }),

    createAccount: builder.mutation<number | undefined, { userId: number; name: string }>({
      queryFn: async ({ userId, name }) => ({ data: await addAccount(userId, name) }),
      invalidatesTags: (_r, _e, { userId }) => [{ type: "Accounts", id: userId }, "Summary"],
    }),

    createDualEntry: builder.mutation<
      number | undefined,
      { userId: number; accountId: number; debit: number; credit: number; description: string }
    >({
      queryFn: async ({ userId, accountId, debit, credit, description }) => ({
        data: await addEntry(userId, accountId, debit, credit, description),
      }),
      invalidatesTags: (_r, _e, { accountId }) => [{ type: "Entries", id: accountId }, "Summary"],
    }),

    setCurrency: builder.mutation<
  { code: string; symbol: string },
  { userId: number; code: string; symbol: string }
>({
  queryFn: async ({ userId, code, symbol }) => {
    try {
      await updateUserCurrency(userId, code, symbol)
      return { data: { code, symbol } }
    } catch (err: any) {
      return { error: { status: "SQLITE_ERROR", data: err?.message ?? String(err) } }
    }
  },
}),

    backupToDrive: builder.mutation<
      { status: "uploaded" | "skipped_not_dirty" | "skipped_cooldown" | "no_user"; fileId?: string },
      { user: UserRecord; force?: boolean }
    >({
      queryFn: async ({ user, force }) => {
        if (!GoogleSignin.getCurrentUser() || !user) return { data: { status: "no_user" } }

        const elapsed = Date.now() - (user.last_backup_at || 0)
        if (!force) {
          if (!user.is_dirty) return { data: { status: "skipped_not_dirty" } }
          if (user.last_backup_at > 0 && elapsed < TWENTY_FOUR_HOURS_MS) {
            return { data: { status: "skipped_cooldown" } }
          }
        }

        const accessToken = await getAccessToken()
        await db.executeAsync("PRAGMA wal_checkpoint(TRUNCATE);")
        const base64Data = await RNFS.readFile(await getLocalDbPath(), "base64")

        const fileId = user.drive_file_id || (await findBackupFileId(accessToken))
        const boundary = "-------314159265358979323846"
        const metadata = fileId
          ? { name: BACKUP_FILENAME }
          : { name: BACKUP_FILENAME, parents: ["appDataFolder"] }

        const res = await driveFetchWithBackoff(
          fileId
            ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
            : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
          {
            method: fileId ? "PATCH" : "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": `multipart/related; boundary=${boundary}`,
            },
            body: buildMultipartBackupBody(boundary, metadata, base64Data),
          },
        )

        if (!res.ok) {
          return { error: { status: res.status, data: await res.text() } }
        }

        const uploaded = await res.json()
        const resolvedId = uploaded.id ?? fileId
        if (resolvedId) {
          await markUserBackupComplete(user.id, resolvedId, Date.now())
        }
        return { data: { status: "uploaded", fileId: resolvedId ?? undefined } }
      },
      invalidatesTags: ["Quota"],
    }),

    restoreFromDrive: builder.mutation<boolean, void>({
      queryFn: async () => {
        const tablesRes: any = await db.executeAsync(
          "SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata' ORDER BY rowid",
        )
        const tables: string[] = (tablesRes.rows?._array ?? []).map((t: { name: string }) => t.name)

        for (const table of tables) {
          const rowsRes: any = await db.executeAsync(`SELECT 1 FROM "${table}" LIMIT 1`)
          if ((rowsRes.rows?._array ?? []).length > 0) return { data: false }
        }

        const accessToken = await getAccessToken()
        const fileId = await findBackupFileId(accessToken)
        if (!fileId) return { data: false }

        const tempPath = `${RNFS.CachesDirectoryPath}/restore.sqlite`
        const { statusCode } = await RNFS.downloadFile({
          fromUrl: `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
          toFile: tempPath,
          headers: { Authorization: `Bearer ${accessToken}` },
        }).promise
        if (statusCode !== 200) return { error: { status: statusCode, data: "Download failed" } }

        await db.executeAsync(`ATTACH DATABASE '${tempPath}' AS backup`)
        try {
          await db.executeAsync("BEGIN")
          try {
            for (const table of tables) {
              await db.executeAsync(
                `INSERT OR IGNORE INTO main."${table}" SELECT * FROM backup."${table}"`,
              )
            }
            await db.executeAsync("COMMIT")
            return { data: true }
          } catch (err) {
            await db.executeAsync("ROLLBACK")
            throw err
          }
        } finally {
          await db.executeAsync("DETACH DATABASE backup")
          await RNFS.unlink(tempPath).catch(() => {})
        }
      },
      invalidatesTags: ["Accounts", "Entries", "Summary", "Quota"],
    }),
  }),
})

export const {
  useGetAccountsQuery,
  useGetEntriesQuery,
  useGetSummaryQuery,
  useGetDriveQuotaQuery,
  useCreateAccountMutation,
  useCreateDualEntryMutation,
  useSetCurrencyMutation,
  useBackupToDriveMutation,
  useRestoreFromDriveMutation,
} = ledgerApi