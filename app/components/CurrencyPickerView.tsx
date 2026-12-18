import { FC } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Text } from "@/components/Text"
import { CURRENCY_OPTIONS, CurrencyOption } from "@/utils/ledgerHelpers"

interface Props {
  selectedCode: string
  onSelect: (currency: CurrencyOption) => void
}

export const CurrencyPickerView: FC<Props> = ({ selectedCode, onSelect }) => {
  return (
    <View style={styles.wrap}>
      <Text text="Choose Your Currency" preset="heading" />
      <Text
        text="No previous Drive backup was found. Pick a symbol for your ledger."
        size="sm"
      />
      <View style={styles.grid}>
        {CURRENCY_OPTIONS.map((opt) => {
          const active = opt.code === selectedCode
          return (
            <Pressable
              key={opt.code}
              onPress={() => onSelect(opt)}
              style={[styles.tile, active && styles.tileActive]}
            >
              <Text text={opt.symbol} preset="subheading" />
              <Text text={opt.code} preset="bold" size="xs" />
              <Text text={opt.label} size="xxs" numberOfLines={1} />
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    width: "47%",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 2,
  },
  tileActive: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
})