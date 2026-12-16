import { GoogleSignin } from "@react-native-google-signin/google-signin"
import RNFS from "react-native-fs"
import { database as db } from "./db-services"

const DB_FILENAME = "finance.sqlite"
const BACKUP_FILENAME = "finance-backup.sqlite"

// Call once when app starts
export function configureGoogleSignIn(webClientId: string) {
    console.log("webClientId:", webClientId)
  GoogleSignin.configure({
    webClientId,
    scopes: ["https://www.googleapis.com/auth/drive.appdata"],
    offlineAccess: true,
  })
  console.log("Google Sign-In configured")
}

// 1. Sign in with Google and return { name, email }
export async function signInWithGoogle(): Promise<{ name: string; email: string }> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
  const response = await GoogleSignin.signIn()

  const user = response.data?.user
  if (!user?.email) {
    throw new Error("Google Sign-In did not return an email")
  }

  const name = user.name || user.givenName || user.email.split("@")[0]
  const email = user.email

  console.log("Google signed in:", { name, email })
  return { name, email }
}

export async function signOutGoogle(): Promise<void> {
  await GoogleSignin.signOut()
  console.log("Google signed out")
}

// Helper: locate local SQLite file path on Android / iOS
async function getLocalDbPath(): Promise<string> {
  const candidates = [
    `${RNFS.DocumentDirectoryPath}/${DB_FILENAME}`,
    `${RNFS.LibraryDirectoryPath}/LocalDatabase/${DB_FILENAME}`,
    `${RNFS.DocumentDirectoryPath}/../databases/${DB_FILENAME}`,
  ]

  for (const path of candidates) {
    if (await RNFS.exists(path)) {
      return path
    }
  }
  return candidates[0]
}

// Helper: find existing backup file ID in Drive's hidden appDataFolder
async function findBackupFileId(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`)
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  )
  const json = await res.json()
  return json.files?.[0]?.id ?? null
}

// 2. Auto-backup SQLite file to Google Drive appDataFolder
export async function backupDatabaseToDrive(): Promise<void> {
  const currentUser = GoogleSignin.getCurrentUser()
  if (!currentUser) {
    console.log("Skip backup: no Google user signed in")
    return
  }

  const { accessToken } = await GoogleSignin.getTokens()
  if (!accessToken) {
    throw new Error("Could not get Google access token")
  }

  // Merge WAL changes into the main .sqlite file before uploading
  await db.executeAsync("PRAGMA wal_checkpoint(TRUNCATE);")

  const dbPath = await getLocalDbPath()
  const exists = await RNFS.exists(dbPath)
  if (!exists) {
    console.log("Skip backup: DB file not found at", dbPath)
    return
  }

  const base64Data = await RNFS.readFile(dbPath, "base64")
  const existingFileId = await findBackupFileId(accessToken)

  const boundary = "-------314159265358979323846"
  const metadata = existingFileId
    ? { name: BACKUP_FILENAME }
    : { name: BACKUP_FILENAME, parents: ["appDataFolder"] }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/x-sqlite3\r\n` +
    `Content-Transfer-Encoding: base64\r\n\r\n` +
    `${base64Data}\r\n` +
    `--${boundary}--`

  const uploadUrl = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`

  const res = await fetch(uploadUrl, {
    method: existingFileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Drive backup failed (${res.status}): ${errText}`)
  }

  console.log("Auto backup completed to Google Drive!")
}