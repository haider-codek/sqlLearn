import { FC } from "react"
import { Pressable, View } from "react-native"
import { Text } from "@/components/Text"
import { formatBytes } from "@/utils/ledgerHelpers"
import type { DriveStorageQuota } from "../redux/api/ledgerApi"

interface Props {
  quota: DriveStorageQuota | null | undefined
  lastBackupAt: number
  isDirty: boolean
  isBusy: boolean
  onManualBackup: () => void
  onCleanup: () => void
}

export const BackupQuotaCard: FC<Props> = ({
  quota,
  lastBackupAt,
  isDirty,
  isBusy,
  onManualBackup,
  onCleanup,
}) => {
  const ratio =
    quota?.limitBytes && quota.limitBytes > 0 ? Math.min(1, quota.usageBytes / quota.limitBytes) : 0

  return (
    <View style={{ gap: 8 }}>
      <Text text="Google Drive Backup & Storage" preset="bold" size="sm" />
      <Text
        text={
          quota
            ? `Used: ${formatBytes(quota.usageBytes)}${quota.limitBytes ? ` / ${formatBytes(quota.limitBytes)}` : ""}`
            : "Storage quota unavailable"
        }
        size="xs"
      />
      <View style={{ height: 6, borderRadius: 4, backgroundColor: "#E5E7EB", overflow: "hidden" }}>
        <View style={{ height: 6, width: `${Math.round(ratio * 100)}%`, backgroundColor: "#2563EB" }} />
      </View>
      <Text
        text={`Last backup: ${lastBackupAt ? new Date(lastBackupAt).toLocaleString() : "Never"} • ${
          isDirty ? "Unsynced changes" : "Up to date"
        }`}
        size="xxs"
      />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable onPress={onManualBackup} disabled={isBusy}>
          <Text text={isBusy ? "Syncing..." : "Backup Now"} size="xs" />
        </Pressable>
        <Pressable onPress={onCleanup} disabled={isBusy}>
          <Text text="Cleanup DB" size="xs" />
        </Pressable>
      </View>
    </View>
  )
}