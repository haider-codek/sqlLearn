import { FC } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Text } from "@/components/Text"
import { formatBytes } from "@/utils/ledgerHelpers"
import type { DriveStorageQuota } from "../redux/api/ledgerApi"

interface Props {
  email: string
  driveFileId: string | null
  lastBackupAt: number
  isDirty: boolean
  isBusy: boolean
  quota: DriveStorageQuota | null | undefined
  status: string
  onBack: () => void
  onBackupNow: () => void
  onCleanupDb: () => void
}

export const BackupDetailsView: FC<Props> = ({
  email,
  driveFileId,
  lastBackupAt,
  isDirty,
  isBusy,
  quota,
  status,
  onBack,
  onBackupNow,
  onCleanupDb,
}) => {
  const ratio =
    quota?.limitBytes && quota.limitBytes > 0 ? Math.min(1, quota.usageBytes / quota.limitBytes) : 0

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Pressable onPress={onBack}>
          <Text text="← Back to Ledger" preset="bold" size="sm" />
        </Pressable>
        <Text text="Google Backup" preset="heading" />
      </View>

      {status ? <Text text={status} size="xs" /> : null}

      <View style={styles.card}>
        <Text text="Account & File" preset="bold" size="sm" />
        <Text text={`Google Account: ${email}`} size="xs" />
        <Text text={`Drive File ID: ${driveFileId ?? "Not uploaded yet"}`} size="xs" />
        <Text
          text={`Last Backup: ${lastBackupAt ? new Date(lastBackupAt).toLocaleString() : "Never"}`}
          size="xs"
        />
        <Text text={`Sync State: ${isDirty ? "Unsynced changes" : "Up to date"}`} size="xs" />
        <Text text="Auto-Backup Rule: Every 24h only when data changed" size="xxs" />
      </View>

      <View style={styles.card}>
        <Text text="Google Drive Storage" preset="bold" size="sm" />
        <Text
          text={
            quota
              ? `${formatBytes(quota.usageBytes)} used${quota.limitBytes ? ` of ${formatBytes(quota.limitBytes)}` : ""}`
              : "Storage info unavailable"
          }
          size="sm"
        />
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round(ratio * 100)}%` }]} />
        </View>
        {quota ? (
          <Text text={`App/Drive usage: ${formatBytes(quota.usageInDriveBytes)}`} size="xxs" />
        ) : null}
      </View>

      <View style={styles.actions}>
        <Pressable onPress={onBackupNow} disabled={isBusy} style={styles.primaryBtn}>
          <Text text={isBusy ? "Working..." : "Backup Now"} preset="bold" />
        </Pressable>
        <Pressable onPress={onCleanupDb} disabled={isBusy} style={styles.secondaryBtn}>
          <Text text="Cleanup SQLite" preset="bold" />
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  header: { gap: 6 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", gap: 6 },
  barTrack: { height: 8, borderRadius: 999, backgroundColor: "#E2E8F0", overflow: "hidden" },
  barFill: { height: 8, backgroundColor: "#2563EB" },
  actions: { gap: 10 },
  primaryBtn: { padding: 14, borderRadius: 10, backgroundColor: "#DBEAFE", alignItems: "center" },
  secondaryBtn: { padding: 14, borderRadius: 10, borderWidth: 1, borderColor: "#94A3B8", alignItems: "center" },
})