import { FC, useCallback, useEffect, useMemo, useState } from "react"
import { Pressable, ScrollView, TextInput, TextStyle, View, ViewStyle } from "react-native"

import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { useAppTheme } from "@/theme/context"
import { $styles } from "@/theme/styles"
import type { ThemedStyle } from "@/theme/types"
import { useSafeAreaInsetsStyle } from "@/utils/useSafeAreaInsetsStyle"
import { createTables } from "database/schema"
import {
  AccountRecord,
  AccountSummary,
  addAccount,
  addEntry,
  EntryRecord,
  fromCents,
  getAccountsByUser,
  getEntriesByAccount,
  getMultipleAccountsSummary,
  getSingleAccountSummary,
  upsertUser,
} from "database/queries"

const EMPTY_SUMMARY: AccountSummary = {
  total_debit_cents: 0,
  total_credit_cents: 0,
  active_balance_cents: 0,
  total_debit: 0,
  total_credit: 0,
  active_balance: 0,
}

export const WelcomeScreen: FC = function WelcomeScreen() {
  const { themed, theme } = useAppTheme()
  const $bottomInsets = useSafeAreaInsetsStyle(["bottom"])

  // Auth / active user state (starts logged out)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [userId, setUserId] = useState<number | undefined>(undefined)
  const [activeUserLabel, setActiveUserLabel] = useState("")

  // Accounts & selected account state
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState<number | undefined>(undefined)
  const [newAccountName, setNewAccountName] = useState("")

  // Entry form state
  const [entryType, setEntryType] = useState<"credit" | "debit">("credit")
  const [amountText, setAmountText] = useState("")
  const [description, setDescription] = useState("")

  // Entries & summary mode ("single" or "multiple")
  const [entries, setEntries] = useState<EntryRecord[]>([])
  const [summaryMode, setSummaryMode] = useState<"single" | "multiple">("single")
  const [summary, setSummary] = useState<AccountSummary>(EMPTY_SUMMARY)
  const [statusMessage, setStatusMessage] = useState("")

  const loadLedgerForUser = useCallback(
    async (
      targetUserId: number,
      preferredAccountId?: number,
      mode: "single" | "multiple" = summaryMode,
    ) => {
      const userAccounts = await getAccountsByUser(targetUserId)
      setAccounts(userAccounts)

      const activeAccId =
        preferredAccountId && userAccounts.some((a) => a.id === preferredAccountId)
          ? preferredAccountId
          : selectedAccountId && userAccounts.some((a) => a.id === selectedAccountId)
            ? selectedAccountId
            : userAccounts[0]?.id

      setSelectedAccountId(activeAccId)

      if (activeAccId) {
        const accountEntries = await getEntriesByAccount(activeAccId)
        setEntries(accountEntries)
      } else {
        setEntries([])
      }

      if (mode === "single") {
        const singleSummary = activeAccId
          ? await getSingleAccountSummary(activeAccId)
          : EMPTY_SUMMARY
        setSummary(singleSummary)
      } else {
        const ids = userAccounts.map((a) => a.id)
        const multiSummary = await getMultipleAccountsSummary(ids, targetUserId)
        setSummary(multiSummary)
      }
    },
    [selectedAccountId, summaryMode],
  )

  useEffect(() => {
    let mounted = true
    const init = async () => {
      try {
        await createTables()
      } catch (err) {
        console.log("DB init error:", err)
        if (mounted) {
          setStatusMessage("Failed to initialize database")
        }
      }
    }
    init()
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!userId) return
    loadLedgerForUser(userId, selectedAccountId, summaryMode).catch((err) => {
      console.log("Refresh error:", err)
    })
  }, [userId, selectedAccountId, summaryMode, loadLedgerForUser])

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId),
    [accounts, selectedAccountId],
  )

  const handleLogin = async () => {
    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()

    if (!cleanName || !cleanEmail) {
      setStatusMessage("Enter both name and email to sign in")
      return
    }

    try {
      const id = await upsertUser(cleanName, cleanEmail)
      if (!id) {
        setStatusMessage("Could not sign in")
        return
      }
      setUserId(id)
      setActiveUserLabel(`${cleanName} (${cleanEmail})`)
      setStatusMessage(`Signed in as ${cleanEmail}`)
      await loadLedgerForUser(id, undefined, summaryMode)
    } catch (err) {
      console.log("Login error:", err)
      setStatusMessage("Sign in failed")
    }
  }

  const handleLogout = () => {
    setUserId(undefined)
    setActiveUserLabel("")
    setName("")
    setEmail("")
    setAccounts([])
    setSelectedAccountId(undefined)
    setNewAccountName("")
    setEntries([])
    setAmountText("")
    setDescription("")
    setSummary(EMPTY_SUMMARY)
    setStatusMessage("Logged out. Enter credentials for an account.")
  }

  const handleCreateAccount = async () => {
    if (!userId) {
      setStatusMessage("Sign in first")
      return
    }

    const cleanAccountName = newAccountName.trim()
    if (!cleanAccountName) {
      setStatusMessage("Enter an account name")
      return
    }

    try {
      const accId = await addAccount(userId, cleanAccountName)
      if (!accId) {
        setStatusMessage("Could not create account")
        return
      }
      setNewAccountName("")
      await loadLedgerForUser(userId, accId, summaryMode)
      setStatusMessage(`Created account "${cleanAccountName}"`)
    } catch (err) {
      console.log("Create account error:", err)
      setStatusMessage("Could not create account")
    }
  }

  const handleAddEntry = async () => {
    if (!userId || !selectedAccountId) {
      setStatusMessage("Select or create an account first")
      return
    }

    const parsedAmount = parseFloat(amountText)
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setStatusMessage("Enter a valid positive amount")
      return
    }

    try {
      const debitAmount = entryType === "debit" ? parsedAmount : 0
      const creditAmount = entryType === "credit" ? parsedAmount : 0
      await addEntry(
        selectedAccountId,
        debitAmount,
        creditAmount,
        description || entryType.toUpperCase(),
      )
      setAmountText("")
      setDescription("")
      await loadLedgerForUser(userId, selectedAccountId, summaryMode)
      setStatusMessage(`Saved ${entryType} of ${parsedAmount.toFixed(2)}`)
    } catch (err) {
      console.log("Add entry error:", err)
      setStatusMessage("Could not save entry")
    }
  }

  // LOGIN SCREEN WHEN LOGGED OUT
  if (!userId) {
    return (
      <Screen preset="fixed" contentContainerStyle={$styles.flex1}>
        <ScrollView
          contentContainerStyle={[themed($scrollContent), $bottomInsets]}
          keyboardShouldPersistTaps="handled"
        >
          <Text text="Sign In" preset="heading" style={themed($title)} />
          <Text
            text="Enter your name and email to open your accounts."
            size="sm"
            style={themed($mutedText)}
          />

          {statusMessage ? (
            <Text text={statusMessage} size="xs" style={themed($statusText)} />
          ) : null}

          <View style={themed($card)}>
            <Text text="Account Details" preset="bold" size="sm" style={themed($sectionLabel)} />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Full name"
              placeholderTextColor={theme.colors.textDim}
              style={themed($input)}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              placeholderTextColor={theme.colors.textDim}
              autoCapitalize="none"
              keyboardType="email-address"
              style={themed($input)}
            />
            <Pressable onPress={handleLogin} style={themed($primaryButton)}>
              <Text text="Continue" size="sm" style={themed($primaryButtonText)} />
            </Pressable>
          </View>
        </ScrollView>
      </Screen>
    )
  }

  // ACCOUNT LEDGER SCREEN WHEN LOGGED IN
  return (
    <Screen preset="fixed" contentContainerStyle={$styles.flex1}>
      <ScrollView
        contentContainerStyle={[themed($scrollContent), $bottomInsets]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={$rowBetween}>
          <View style={$flexInput}>
            <Text text="Account Ledger" preset="heading" style={themed($title)} />
            <Text text={activeUserLabel} size="xs" style={themed($mutedText)} />
          </View>
          <Pressable onPress={handleLogout} style={themed($logoutButton)}>
            <Text text="Logout" size="xs" style={themed($logoutButtonText)} />
          </Pressable>
        </View>

        {statusMessage ? (
          <Text text={statusMessage} size="xs" style={themed($statusText)} />
        ) : null}

        {/* 1. SUMMARY CARD */}
        <View style={themed($card)}>
          <View style={$rowBetween}>
            <Text
              text={
                summaryMode === "single"
                  ? `Single Account${selectedAccount ? `: ${selectedAccount.name}` : ""}`
                  : `All Accounts (${accounts.length})`
              }
              preset="bold"
              size="sm"
            />
            <View style={$segmentedRow}>
              <Pressable
                onPress={() => setSummaryMode("single")}
                style={themed(summaryMode === "single" ? $pillActive : $pillInactive)}
              >
                <Text
                  text="Single"
                  size="xs"
                  style={themed(summaryMode === "single" ? $pillTextActive : $pillTextInactive)}
                />
              </Pressable>
              <Pressable
                onPress={() => setSummaryMode("multiple")}
                style={themed(summaryMode === "multiple" ? $pillActive : $pillInactive)}
              >
                <Text
                  text="Multiple"
                  size="xs"
                  style={themed(summaryMode === "multiple" ? $pillTextActive : $pillTextInactive)}
                />
              </Pressable>
            </View>
          </View>

          <View style={$metricsRow}>
            <View style={themed($metricBox)}>
              <Text text="Active Balance" size="xs" style={themed($mutedText)} />
              <Text text={summary.active_balance.toFixed(2)} preset="bold" size="lg" />
            </View>
            <View style={themed($metricBox)}>
              <Text text="Total Credit" size="xs" style={themed($mutedText)} />
              <Text text={summary.total_credit.toFixed(2)} preset="bold" size="md" />
            </View>
            <View style={themed($metricBox)}>
              <Text text="Total Debit" size="xs" style={themed($mutedText)} />
              <Text text={summary.total_debit.toFixed(2)} preset="bold" size="md" />
            </View>
          </View>
        </View>

        {/* 2. ACCOUNTS LIST & CREATE */}
        <View style={themed($card)}>
          <Text text="Accounts" preset="bold" size="sm" style={themed($sectionLabel)} />
          <View style={$chipsWrap}>
            {accounts.map((acc) => {
              const isSelected = acc.id === selectedAccountId
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => setSelectedAccountId(acc.id)}
                  style={themed(isSelected ? $chipSelected : $chipDefault)}
                >
                  <Text
                    text={`${acc.name} (#${acc.id})`}
                    size="xs"
                    style={themed(isSelected ? $pillTextActive : $pillTextInactive)}
                  />
                </Pressable>
              )
            })}
          </View>

          <View style={$inlineFormRow}>
            <TextInput
              value={newAccountName}
              onChangeText={setNewAccountName}
              placeholder="New account name (e.g. Wallet)"
              placeholderTextColor={theme.colors.textDim}
              style={[themed($input), $flexInput]}
            />
            <Pressable onPress={handleCreateAccount} style={themed($secondaryButton)}>
              <Text text="Add" size="sm" style={themed($secondaryButtonText)} />
            </Pressable>
          </View>
        </View>

        {/* 3. ADD ENTRY FORM */}
        <View style={themed($card)}>
          <Text
            text={
              selectedAccount
                ? `Add Entry to ${selectedAccount.name}`
                : "Add Entry (Select an account)"
            }
            preset="bold"
            size="sm"
            style={themed($sectionLabel)}
          />

          <View style={$segmentedRow}>
            <Pressable
              onPress={() => setEntryType("credit")}
              style={themed(entryType === "credit" ? $pillActive : $pillInactive)}
            >
              <Text
                text="Credit (+)"
                size="xs"
                style={themed(entryType === "credit" ? $pillTextActive : $pillTextInactive)}
              />
            </Pressable>
            <Pressable
              onPress={() => setEntryType("debit")}
              style={themed(entryType === "debit" ? $pillActive : $pillInactive)}
            >
              <Text
                text="Debit (-)"
                size="xs"
                style={themed(entryType === "debit" ? $pillTextActive : $pillTextInactive)}
              />
            </Pressable>
          </View>

          <TextInput
            value={amountText}
            onChangeText={setAmountText}
            placeholder="Amount (e.g. 250)"
            placeholderTextColor={theme.colors.textDim}
            keyboardType="decimal-pad"
            style={[themed($input), $mtSm]}
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Description (e.g. Salary or Groceries)"
            placeholderTextColor={theme.colors.textDim}
            style={themed($input)}
          />
          <Pressable onPress={handleAddEntry} style={themed($primaryButton)}>
            <Text text="Save Entry" size="sm" style={themed($primaryButtonText)} />
          </Pressable>
        </View>

        {/* 4. ENTRIES FOR SELECTED ACCOUNT */}
        <View style={themed($card)}>
          <Text
            text={`Entries (${entries.length})`}
            preset="bold"
            size="sm"
            style={themed($sectionLabel)}
          />
          {entries.length === 0 ? (
            <Text text="No entries for this account yet." size="xs" style={themed($mutedText)} />
          ) : (
            entries.map((item) => {
              const creditVal = fromCents(item.credit_cents)
              const debitVal = fromCents(item.debit_cents)
              return (
                <View key={item.id} style={themed($entryRow)}>
                  <View style={$flexInput}>
                    <Text text={item.description || "Entry"} preset="bold" size="sm" />
                    <Text text={item.created_at} size="xxs" style={themed($mutedText)} />
                  </View>
                  <Text
                    text={
                      creditVal > 0
                        ? `+${creditVal.toFixed(2)} CR`
                        : `-${debitVal.toFixed(2)} DR`
                    }
                    preset="bold"
                    size="sm"
                  />
                </View>
              )
            })
          )}
        </View>
      </ScrollView>
    </Screen>
  )
}

const $scrollContent: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  padding: spacing.md,
  gap: spacing.md,
})

const $title: ThemedStyle<TextStyle> = ({ spacing }) => ({
  marginBottom: spacing.xxs,
})

const $statusText: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.tint,
})

const $mutedText: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.textDim,
})

const $sectionLabel: ThemedStyle<TextStyle> = ({ spacing }) => ({
  marginBottom: spacing.xs,
})

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.palette.neutral100,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: 12,
  padding: spacing.md,
  gap: spacing.xs,
})

const $rowBetween: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
}

const $segmentedRow: ViewStyle = {
  flexDirection: "row",
  gap: 8,
}

const $pillActive: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.tint,
  paddingHorizontal: 12,
  paddingVertical: 6,
  borderRadius: 8,
})

const $pillInactive: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.palette.neutral200,
  paddingHorizontal: 12,
  paddingVertical: 6,
  borderRadius: 8,
})

const $pillTextActive: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.palette.neutral100,
  fontWeight: "600",
})

const $pillTextInactive: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.text,
})

const $metricsRow: ViewStyle = {
  flexDirection: "row",
  gap: 8,
  marginTop: 4,
}

const $metricBox: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flex: 1,
  backgroundColor: colors.background,
  borderRadius: 8,
  padding: spacing.xs,
  gap: 2,
})

const $input: ThemedStyle<TextStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.background,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: 8,
  paddingHorizontal: spacing.sm,
  paddingVertical: spacing.xs,
  color: colors.text,
})

const $flexInput: ViewStyle = {
  flex: 1,
}

const $mtSm: ViewStyle = {
  marginTop: 4,
}

const $inlineFormRow: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  marginTop: 4,
}

const $chipsWrap: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
}

const $chipSelected: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.tint,
  paddingHorizontal: 10,
  paddingVertical: 6,
  borderRadius: 16,
})

const $chipDefault: ThemedStyle<ViewStyle> = ({ colors }) => ({
  backgroundColor: colors.palette.neutral200,
  paddingHorizontal: 10,
  paddingVertical: 6,
  borderRadius: 16,
})

const $primaryButton: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.tint,
  paddingVertical: spacing.xs + 2,
  paddingHorizontal: spacing.md,
  borderRadius: 8,
  alignItems: "center",
  marginTop: 4,
})

const $primaryButtonText: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.palette.neutral100,
  fontWeight: "600",
})

const $secondaryButton: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.palette.neutral800,
  paddingVertical: spacing.xs + 2,
  paddingHorizontal: spacing.md,
  borderRadius: 8,
  alignItems: "center",
})

const $secondaryButtonText: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.palette.neutral100,
  fontWeight: "600",
})

const $logoutButton: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.palette.neutral200,
  paddingVertical: spacing.xxs + 2,
  paddingHorizontal: spacing.sm,
  borderRadius: 8,
})

const $logoutButtonText: ThemedStyle<TextStyle> = ({ colors }) => ({
  color: colors.text,
  fontWeight: "600",
})

const $entryRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingVertical: spacing.xs,
  borderBottomWidth: 1,
  borderBottomColor: colors.separator,
  gap: 8,
})