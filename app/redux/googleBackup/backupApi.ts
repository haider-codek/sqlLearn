// Need to use the React-specific entry point to import createApi
import { BACKUP_FILENAME } from "@/utils/constants"
import { GoogleSignin } from "@react-native-google-signin/google-signin"
import { createApi, fakeBaseQuery, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import { database } from "database/db-services"

// Define a service using a base URL and expected endpoints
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
        const {accessToken} = await GoogleSignin.getTokens()
        if (!accessToken) throw new Error("Missing Google access token")

       //creates a URL-encoded search query, probably for searching a file in Google Drive.
       const q = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`)

       // Retry failed Google Drive requests with a random delay (backoff)

      },
    }),
  }),
})

// Export hooks for usage in functional components, which are
// auto-generated based on the defined endpoints
export const { useRestoreGoogleBackupMutation } = googleApi
