import { FC, useEffect } from "react"
import { Pressable, StyleSheet, ViewStyle } from "react-native"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { useDispatch } from "react-redux"
import { GoogleSignin } from "@react-native-google-signin/google-signin"
import { WEB_CLIENT_ID } from "@/utils/constants"
import { saveString } from "@/utils/storage"
import { useRestoreGoogleBackupMutation } from "@/redux/googleBackup/backupApi"
import { upsertUser } from "database/userQueries"
// import { useNavigation } from "@react-navigation/native"
import {WebView} from 'react-native-webview';
import { mapHtml } from "@assets/mapHtml"
interface LoginScreenProps extends AppStackScreenProps<"Login"> {}

interface USERTYPE {
  name: string | null
  email: string
  driveBackup: boolean
}
export const LoginScreen: FC<LoginScreenProps> = () => {
  // Pull in navigation via hook
  // const navigation = useNavigation()
  const dispatch = useDispatch()
  const [RestoreBackup] = useRestoreGoogleBackupMutation()

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: WEB_CLIENT_ID,
      scopes: ["https://www.googleapis.com/auth/drive.appdata"], // It gives your application permission to access a special hidden folder in the user's Google Drive called App Data.
      offlineAccess: true,
    })
  }, [])

  const handleUser = async ({ name, email, driveBackup }: USERTYPE) => {
    console.log(name, email, driveBackup)
    const {user, isNew} = await upsertUser(name, email)
    console.log(user,isNew)
  }

  const googleLogin = async () => {
    try {
      await GoogleSignin.hasPlayServices()

      await GoogleSignin.signOut() // clear previous session

      const response = await GoogleSignin.signIn()

      if (response.type !== "success") return

      const idToken = response.data.idToken

      if (!idToken) {
        throw new Error("Google ID token is missing")
      }

      // restore user backup if exist
      const result = await RestoreBackup().unwrap()

      // after restoring user calling handleUser
      await handleUser({
        name: response?.data?.user?.name,
        email: response?.data?.user?.email,
        driveBackup: result,
      })
    } catch (error) {
    }
  }

  return (
    <WebView
      style={styles.map}
      originWhitelist={['*']}
      source={{html: mapHtml, baseUrl: 'https://localhost'}}
      javaScriptEnabled
      scrollEnabled={false}
      onMessage={e => {
        const place = JSON.parse(e.nativeEvent.data); // {name, type, x, z}
        console.log('Selected:', place.name);
      }}
    />
  )
}

const $root: ViewStyle = {
  flex: 1,
  paddingHorizontal: 15,
}

const styles = StyleSheet.create({map: {flex: 1}});