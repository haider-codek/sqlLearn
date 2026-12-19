import { FC } from "react"
import { Pressable, View, ViewStyle } from "react-native"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { setIsLoggedIn } from "@/redux/user/userSlice"
import { useDispatch } from "react-redux"
// import { useNavigation } from "@react-navigation/native"

interface LoginScreenProps extends AppStackScreenProps<"Login"> {}

export const LoginScreen: FC<LoginScreenProps> = () => {
  // Pull in navigation via hook
  // const navigation = useNavigation()
  const dispatch = useDispatch()
  const googleLogin = () => {
    dispatch(setIsLoggedIn(true))
  }

  return (
    <Screen
      style={$root}
      preset="scroll"
      safeAreaEdges={["top"]}
      contentContainerStyle={{ flexGrow: 1, gap: 20 }}
    >
      <Text weight="bold" size="xl" text="Login" />
      <Text weight="bold" size="xl" text="Welcome to the Ledger" />
      <Pressable
        style={{
          padding: 10,
          borderRadius: 20,
          backgroundColor: "#ffffff",
          height: 48,
          alignItems: "center",
          justifyContent: "center",
        }}
        onPress={() => googleLogin()}
      >
        <Text weight="medium" size="md">
          Continue with Google
        </Text>
      </Pressable>
    </Screen>
  )
}

const $root: ViewStyle = {
  flex: 1,
  paddingHorizontal: 15,
}
