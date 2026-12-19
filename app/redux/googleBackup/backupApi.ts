// Need to use the React-specific entry point to import createApi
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
        const result = await database.executeAsync(
          `SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'android_metadata' ORDER BY rowid`,
        )

        const tables: string [] = result?.rows?._array.map((item) => item. )

        // console.log(tables)
      },
    }),
  }),
})

// Export hooks for usage in functional components, which are
// auto-generated based on the defined endpoints
export const { useRestoreGoogleBackupMutation } = googleApi
