import { FC, useCallback, useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native"
import { GoogleSignin } from "@react-native-google-signin/google-signin"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { CurrencyPickerView } from "@/components/CurrencyPickerView"
import { BackupDetailsView } from "@/components/BackupDetailsView"
import {
  clearSession,
  CurrencyOption,
  formatMoney,
  getSavedCurrency,
  saveCurrency,
  saveSession,
} from "@/utils/ledgerHelpers"
import { configureGoogleSignIn } from "database/googleBackup"
import { cleanupDatabase, createTables } from "database/schema"
import { upsertUser, UserRecord } from "database/queries"
import {
  useBackupToDriveMutation,
  useCreateAccountMutation,
  useCreateDualEntryMutation,
  useGetAccountsQuery,
  useGetDriveQuotaQuery,
  useGetEntriesQuery,
  useGetSummaryQuery,
  useRestoreFromDriveMutation,
  useSetCurrencyMutation,
} from "../redux/api/ledgerApi"

type ScreenStep = "signin" | "currency" | "ledger" | "backup"

const WEB_CLIENT_ID = "348989619972-vpoaq4sotma5t7hqhoi5t5918501ctrn.apps.googleusercontent.com"

export const WelcomeScreen: FC = () => {
  const [step, setStep] = useState<ScreenStep>("signin")
  const [user, setUser] = useState<UserRecord | null>(null)
  const [currency, setCurrency] = useState<CurrencyOption>(() => getSavedCurrency())
  const [status, setStatus] = useState("")

  const [newAccountName, setNewAccountName] = useState("")
  const [selectedAccountId, setSelectedAccountId] = useState<number | undefined>(undefined)
  const [summaryMode, setSummaryMode] = useState<"single" | "multiple">("single")
  const [creditText, setCreditText] = useState("")
  const [debitText, setDebitText] = useState("")
  const [description, setDescription] = useState("")

  const { data: accounts = [] } = useGetAccountsQuery(user?.id ?? 0, { skip: !user?.id })
  const activeAccountId = selectedAccountId ?? accounts[0]?.id
  const { data: entries = [] } = useGetEntriesQuery(activeAccountId ?? 0, { skip: !activeAccountId })
  const { data: summary } = useGetSummaryQuery(
    {
      mode: summaryMode,
      userId: user?.id ?? 0,
      accountId: activeAccountId,
      accountIds: accounts.map((a) => a.id),
    },
    { skip: !user?.id },
  )
  const { data: quota, refetch: refetchQuota } = useGetDriveQuotaQuery(undefined, {
    skip: !user?.id || step !== "backup",
  })

  const [createAccount] = useCreateAccountMutation()
  const [createDualEntry] = useCreateDualEntryMutation()
  const [setCurrencyMutation] = useSetCurrencyMutation()
  const [backupToDrive, { isLoading: isBackingUp }] = useBackupToDriveMutation()
  const [restoreFromDrive, { isLoading: isRestoring }] = useRestoreFromDriveMutation()

  const finishAuth = useCallback(
    async (name: string, email: string, idToken: string | null | undefined, restored: boolean) => {
      const { user: dbUser, isNew } = await upsertUser(name, email, getSavedCurrency())
      saveSession({ email, name, idToken, savedAt: Date.now() })
      setUser(dbUser)

      if (!restored && isNew) {
        setStep("currency")
      } else {
        const chosen: CurrencyOption = {
          code: dbUser.currency_code,
          symbol: dbUser.currency_symbol,
          label: dbUser.currency_code,
        }
        setCurrency(chosen)
        saveCurrency(chosen)
        setStep("ledger")
      }
    },
    [],
  )

  useEffect(() => {
    let active = true
    ;(async () => {
      configureGoogleSignIn(WEB_CLIENT_ID)
      await createTables()
      const silent = await GoogleSignin.signInSilently()
      const gUser = silent.data?.user
      if (active && gUser?.email) {
        const tokens = await GoogleSignin.getTokens().catch(() => null)
        await finishAuth(
          gUser.name || gUser.email.split("@")[0],
          gUser.email,
          tokens?.idToken,
          true,
        )
      }
    })().catch(() => {})
    return () => {
      active = false
    }
  }, [finishAuth])

  const handleGoogleSignIn = async () => {
    setStatus("")
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
      const res = await GoogleSignin.signIn()
      const gUser = res.data?.user
      if (!gUser?.email) throw new Error("No Google email returned")

      const restored = await restoreFromDrive().unwrap()
      const tokens = await GoogleSignin.getTokens().catch(() => null)
      await finishAuth(
        gUser.name || gUser.email.split("@")[0],
        gUser.email,
        tokens?.idToken,
        restored,
      )
    } catch (e: any) {
      setStatus(e?.message || "Google Sign-In failed")
    }
  }

  const handleCurrencyChosen = async (option: CurrencyOption) => {
    setCurrency(option)
    saveCurrency(option)
    if (user) {
      await setCurrencyMutation({ userId: user.id, code: option.code, symbol: option.symbol })
      setUser({ ...user, currency_code: option.code, currency_symbol: option.symbol, is_dirty: 1 })
    }
    setStep("ledger")
  }

  const handleBackupNow = async () => {
    if (!user) return
    const res = await backupToDrive({ user, force: true }).unwrap()
    if (res.status === "uploaded") {
      setUser({
        ...user,
        drive_file_id: res.fileId ?? user.drive_file_id,
        last_backup_at: Date.now(),
        is_dirty: 0,
      })
      setStatus("Backup uploaded to Google Drive")
      await refetchQuota()
    }
  }

  const handleAddDualEntry = async () => {
    if (!user || !activeAccountId) return
    const credit = parseFloat(creditText) || 0
    const debit = parseFloat(debitText) || 0
    if (credit <= 0 && debit <= 0) {
      setStatus("Enter credit, debit, or both")
      return
    }
    await createDualEntry({ userId: user.id, accountId: activeAccountId, credit, debit, description })
    setCreditText("")
    setDebitText("")
    setDescription("")
    const dirtyUser = { ...user, is_dirty: 1 }
    setUser(dirtyUser)
    await backupToDrive({ user: dirtyUser, force: false })
  }

  if (step === "signin" || !user) {
    return (
      <Screen preset="scroll">
        <View style={styles.centerBox}>
          <Text text="Lean Ledger" preset="heading" />
          <Text text="Sign in with Google to restore or start fresh." size="sm" />
          {status ? <Text text={status} size="xs" /> : null}
          <Pressable onPress={handleGoogleSignIn} disabled={isRestoring} style={styles.primaryBtn}>
            <Text text={isRestoring ? "Checking Drive..." : "Continue with Google"} preset="bold" />
          </Pressable>
        </View>
      </Screen>
    )
  }

  if (step === "currency") {
    return (
      <Screen preset="scroll">
        <CurrencyPickerView selectedCode={currency.code} onSelect={handleCurrencyChosen} />
      </Screen>
    )
  }

  if (step === "backup") {
    return (
      <Screen preset="scroll">
        <BackupDetailsView
          email={user.email}
          driveFileId={user.drive_file_id}
          lastBackupAt={user.last_backup_at}
          isDirty={Boolean(user.is_dirty)}
          isBusy={isBackingUp}
          quota={quota}
          status={status}
          onBack={() => {
            setStatus("")
            setStep("ledger")
          }}
          onBackupNow={handleBackupNow}
          onCleanupDb={async () => {
            await cleanupDatabase()
            setStatus("SQLite cleaned up")
          }}
        />
      </Screen>
    )
  }

  return (
    <Screen preset="scroll">
      <ScrollView contentContainerStyle={styles.ledgerWrap}>
        <View style={styles.topRow}>
          <View>
            <Text text="Balance" size="xs" />
            <Text
              text={formatMoney(summary?.active_balance_cents ?? 0, currency.symbol)}
              preset="heading"
            />
            <Text text={`${user.name} • ${currency.code}`} size="xxs" />
          </View>
          <View style={styles.rowGap}>
            <Pressable
              onPress={() => {
                setStatus("")
                setStep("backup")
              }}
              style={styles.chip}
            >
              <Text text="Google Backup" preset="bold" size="xs" />
            </Pressable>
            <Pressable
              onPress={async () => {
                await GoogleSignin.signOut().catch(() => {})
                clearSession()
                setUser(null)
                setStep("signin")
              }}
              style={styles.chip}
            >
              <Text text="Logout" size="xs" />
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.rowGap}>
            <Pressable onPress={() => setSummaryMode("single")}>
              <Text text="Single" preset={summaryMode === "single" ? "bold" : "default"} />
            </Pressable>
            <Pressable onPress={() => setSummaryMode("multiple")}>
              <Text text="Multiple" preset={summaryMode === "multiple" ? "bold" : "default"} />
            </Pressable>
          </View>
          <Text
            text={`Credit ${formatMoney(summary?.total_credit_cents ?? 0, currency.symbol)}  •  Debit ${formatMoney(summary?.total_debit_cents ?? 0, currency.symbol)}`}
            size="xs"
          />
        </View>

        <View style={styles.rowWrap}>
          {accounts.map((acc) => (
            <Pressable
              key={acc.id}
              onPress={() => setSelectedAccountId(acc.id)}
              style={[styles.chip, acc.id === activeAccountId && styles.chipActive]}
            >
              <Text text={acc.name} size="xs" />
            </Pressable>
          ))}
        </View>

        <View style={styles.rowGap}>
          <TextInput
            value={newAccountName}
            onChangeText={setNewAccountName}
            placeholder="New account"
            style={styles.inputFlex}
          />
          <Pressable
            onPress={async () => {
              if (!newAccountName.trim()) return
              const id = await createAccount({ userId: user.id, name: newAccountName }).unwrap()
              setNewAccountName("")
              if (id) setSelectedAccountId(id)
              const dirtyUser = { ...user, is_dirty: 1 }
              setUser(dirtyUser)
              await backupToDrive({ user: dirtyUser, force: false })
            }}
            style={styles.chip}
          >
            <Text text="Add" preset="bold" size="xs" />
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text text="New Entry (Credit & Debit)" preset="bold" size="sm" />
          <View style={styles.rowGap}>
            <TextInput
              value={creditText}
              onChangeText={setCreditText}
              placeholder="Credit (+)"
              keyboardType="decimal-pad"
              style={styles.inputFlex}
            />
            <TextInput
              value={debitText}
              onChangeText={setDebitText}
              placeholder="Debit (-)"
              keyboardType="decimal-pad"
              style={styles.inputFlex}
            />
          </View>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Description"
            style={styles.input}
          />
          <Pressable onPress={handleAddDualEntry} style={styles.primaryBtn}>
            <Text text="Save Entry" preset="bold" />
          </Pressable>
        </View>

        {status ? <Text text={status} size="xs" /> : null}

        <View style={styles.card}>
          {entries.map((item) => (
            <View key={item.id} style={styles.entryRow}>
              <Text text={item.description || "Entry"} size="xs" />
              <Text
                text={`CR ${formatMoney(item.credit_cents, currency.symbol)} · DR ${formatMoney(item.debit_cents, currency.symbol)}`}
                size="xs"
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  centerBox: { flex: 1, justifyContent: "center", padding: 24, gap: 14 },
  ledgerWrap: { padding: 18, gap: 14 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  rowGap: { flexDirection: "row", gap: 8, alignItems: "center" },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", gap: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#CBD5E1" },
  chipActive: { backgroundColor: "#DBEAFE", borderColor: "#2563EB" },
  input: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 8, padding: 10 },
  inputFlex: { flex: 1, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 8, padding: 10 },
  primaryBtn: { padding: 14, borderRadius: 10, backgroundColor: "#DBEAFE", alignItems: "center" },
  entryRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
})