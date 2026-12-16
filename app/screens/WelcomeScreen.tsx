import { FC, useEffect, useMemo, useState } from "react"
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
  addUser,
  EntryRecord,
  getAccountsByUser,
  getEntriesByAccount,
  getMultipleAccountsSummary,
  getSingleAccountSummary,
} from "database/queries"

const EMPTY_SUMMARY: AccountSummary = {
  total_debit: 0,
  total_credit: 0,
  active_balance: 0,
}

export const WelcomeScreen: FC = function WelcomeScreen() {
  const { themed, theme } = useAppTheme()
  const $bottomInsets = useSafeAreaInsetsStyle(["bottom"])

  // User state
  const [name, setName] = useState("Alex")
  const [email, setEmail] = useState("alex@example.com")
  const [userId, setUserId] = useState<number | undefined>(undefined)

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

  const refreshData = (
    targetUserId: number | undefined,
    preferredAccountId?: number,
    mode: "single" | "multiple" = summaryMode,
  ) => {
    if (!targetUserId) {
      setAccounts([])
      setSelectedAccountId(undefined)
      setEntries([])
      setSummary(EMPTY_SUMMARY)
      return
    }

    const userAccounts = getAccountsByUser(targetUserId)
    setAccounts(userAccounts)

    const activeAccId =
      preferredAccountId && userAccounts.some((a) => a.id === preferredAccountId)
        ? preferredAccountId
        : selectedAccountId && userAccounts.some((a) => a.id === selectedAccountId)
          ? selectedAccountId
          : userAccounts[0]?.id

    setSelectedAccountId(activeAccId)

    if (activeAccId) {
      setEntries(getEntriesByAccount(activeAccId))
    } else {
      setEntries([])
    }

    if (mode === "single") {
      setSummary(activeAccId ? getSingleAccountSummary(activeAccId) : EMPTY_SUMMARY)
    } else {
      const ids = userAccounts.map((a) => a.id)
      setSummary(getMultipleAccountsSummary(ids))
    }
  }

  useEffect(() => {
    try {
      createTables()
      const id = addUser(name, email)
      setUserId(id)
      refreshData(id)
    } catch (err) {
      console.log("Init error:", err)
      setStatusMessage("Failed to initialize database")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    refreshData(userId, selectedAccountId, summaryMode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAccountId, summaryMode])

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId),
    [accounts, selectedAccountId],
  )

  const handleSaveUser = () => {
    try {
      const id = addUser(name, email)
      if (!id) {
        setStatusMessage("Enter both name and email")
        return
      }
      setUserId(id)
      refreshData(id)
      setStatusMessage(`Saved user #${id}`)
    } catch (err) {
      console.log("Save user error:", err)
      setStatusMessage("Could not save user (check duplicate email)")
    }
  }

  const handleCreateAccount = () => {
    if (!userId) {
      setStatusMessage("Save a user first")
      return
    }
    try {
      const accId = addAccount(userId, newAccountName)
      if (!accId) {
        setStatusMessage("Enter an account name")
        return
      }
      setNewAccountName("")
      refreshData(userId, accId)
      setStatusMessage(`Created account "${newAccountName.trim()}"`)
    } catch (err) {
      console.log("Create account error:", err)
      setStatusMessage("Could not create account")
    }
  }

  const handleAddEntry = () => {
    if (!selectedAccountId) {
      setStatusMessage("Select or create an account first")
      return
    }
    const parsedAmount = parseFloat(amountText)
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setStatusMessage("Enter a valid positive amount")
      return
    }

    try {
      const debitValue = entryType === "debit" ? parsedAmount : 0
      const creditValue = entryType === "credit" ? parsedAmount : 0
      addEntry(selectedAccountId, debitValue, creditValue, description || entryType.toUpperCase())
      setAmountText("")
      setDescription("")
      refreshData(userId, selectedAccountId)
      setStatusMessage(`Added ${entryType} of ${parsedAmount.toFixed(2)}`)
    } catch (err) {
      console.log("Add entry error:", err)
      setStatusMessage("Could not add entry")
    }
  }

  return (
    <Screen preset="fixed" contentContainerStyle={$styles.flex1}>
      <ScrollView
        contentContainerStyle={[themed($scrollContent), $bottomInsets]}
        keyboardShouldPersistTaps="handled"
      >
        <Text text="Account Ledger" preset="heading" style={themed($title)} />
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

        {/* 2. USER FORM */}
        <View style={themed($card)}>
          <Text
            text={userId ? `User (ID #${userId})` : "User"}
            preset="bold"
            size="sm"
            style={themed($sectionLabel)}
          />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="User name"
            placeholderTextColor={theme.colors.textDim}
            style={themed($input)}
          />
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="User email"
            placeholderTextColor={theme.colors.textDim}
            autoCapitalize="none"
            keyboardType="email-address"
            style={themed($input)}
          />
          <Pressable onPress={handleSaveUser} style={themed($primaryButton)}>
            <Text text="Save User" size="sm" style={themed($primaryButtonText)} />
          </Pressable>
        </View>

        {/* 3. ACCOUNTS LIST & CREATE */}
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

        {/* 4. ADD ENTRY FORM */}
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

        {/* 5. ENTRIES FOR SELECTED ACCOUNT */}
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
            entries.map((item) => (
              <View key={item.id} style={themed($entryRow)}>
                <View style={$flexInput}>
                  <Text text={item.description || "Entry"} preset="bold" size="sm" />
                  <Text text={item.created_at} size="xxs" style={themed($mutedText)} />
                </View>
                <Text
                  text={
                    item.credit > 0
                      ? `+${item.credit.toFixed(2)} CR`
                      : `-${item.debit.toFixed(2)} DR`
                  }
                  preset="bold"
                  size="sm"
                />
              </View>
            ))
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

const $entryRow: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  paddingVertical: spacing.xs,
  borderBottomWidth: 1,
  borderBottomColor: colors.separator,
  gap: 8,
})