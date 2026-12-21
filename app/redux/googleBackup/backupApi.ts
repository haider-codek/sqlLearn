// Need to use the React-specific entry point to import createApi
import { BACKUP_FILENAME } from "@/utils/constants"
import { fetchDriveWithRetry } from "@/utils/globalFunction"
import { GoogleSignin } from "@react-native-google-signin/google-signin"
import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react"
import { database } from "database/db-services"
import RNFS from "react-native-fs"

// Define a service using a base URL and expected endpoints

async function findBackupFileId(accessToken: string): Promise<string | null> {
  //creates a URL-encoded search query, probably for searching a file in Google Drive.
  const q = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`)

  // Retry failed Google Drive requests with a random delay (backoff)
  const res = await await fetchDriveWithRetry(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!res.ok) return null
  const json = await res.json()
  return json.files?.[0]?.id ?? null
}

export const googleApi = createApi({
  reducerPath: "googleApi",
  baseQuery: fakeBaseQuery(),
  endpoints: (builder) => ({
    restoreGoogleBackup: builder.mutation<boolean, void>({
      queryFn: async () => {
        // Get all user-created table names [user, account, transaction] from SQLite, excluding internal system tables.
        const result: any = await database.executeAsync(
          `SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata' ORDER BY rowid`,
        )

        // List of tables found in the database => ["users", "accounts", "entries"];
        const tables: string[] = (result?.rows?._array ?? []).map(
          (table: { name: string }) => table.name,
        )

        // checks whether a table is empty or not.
        for (const table of tables) {
          // Check whether the table contains at least one record
          const res: any = await database.executeAsync(`SELECT 1 FROM "${table}" LIMIT 1`)
          // Return false if the table contains any records
          if ((res.rows?._array ?? []).length > 0) return { data: false }
        }

        // get access token
        const { accessToken } = await GoogleSignin.getTokens()
        if (!accessToken) throw new Error("Missing Google access token")

        // find backup file ID
        const fileId = await findBackupFileId(accessToken)
        if (!fileId) return { data: false }

        // Temporary path for the SQLite database during the restore process.
        const restoreDatabasePath = `${RNFS.CachesDirectoryPath}/restore.sqlite`

        // Download the SQLite backup from Google Drive to a temporary local file.
        const { statusCode } = await RNFS.downloadFile({
          fromUrl: `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
          toFile: restoreDatabasePath,
          headers: { Authorization: `Bearer ${accessToken}` },
        }).promise
        if (statusCode !== 200) return { error: { status: statusCode, data: "Download failed" } }

        //  Now SQLite can access two databases: main = current local database & backup = downloaded Google Drive database
        await database.executeAsync(`ATTACH DATABASE '${restoreDatabasePath}' AS backup`)
        try {
          await database.executeAsync("BEGIN")
          try {
            for (const table of tables) {
              await database.executeAsync(
                `INSERT OR IGNORE INTO main."${table}" SELECT * FROM backup."${table}"`,
              )
            }
            await database.executeAsync("COMMIT")
            return { data: true }
          } catch (err) {
            await database.executeAsync("ROLLBACK")
            throw err
          }
        } finally {
          await database.executeAsync("DETACH DATABASE backup")

          // Delete temporary restore.sqlite file.
          await RNFS.unlink(restoreDatabasePath).catch(() => {})
        }
      },
    }),
  }),
})

// Export hooks for usage in functional components, which are
// auto-generated based on the defined endpoints
export const { useRestoreGoogleBackupMutation } = googleApi
